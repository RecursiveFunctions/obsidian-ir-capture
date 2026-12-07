import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

function readPngDimensions(filePath: string): { width: number; height: number; colorType: number } {
  const buf = fs.readFileSync(filePath);
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A, followed by IHDR chunk
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${filePath} must be a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf.readUInt8(25), // 2 = RGB (24-bit), 6 = RGBA
  };
}

describe("Browser store submission readiness (CWS, Firefox AMO, Edge)", () => {
  it("validates icons, <=132-char CWS description, Chromium/Firefox split manifests, AMO source zip, and 24-bit store screenshots", () => {
    const root = process.cwd();
    execFileSync(process.execPath, [path.join(root, "scripts", "build.mjs")], { stdio: "pipe" });
    execFileSync(process.execPath, [path.join(root, "scripts", "package-stores.mjs")], { stdio: "pipe" });

    // 1. Verify PNG icon dimensions
    for (const sz of [16, 32, 48, 128]) {
      const dim = readPngDimensions(path.join(root, "icons", `icon-${sz}.png`));
      assert.equal(dim.width, sz);
      assert.equal(dim.height, sz);
    }

    // 2. Verify store promotional screenshots (1280x800 RGB 24-bit) & promo tile (440x280 RGB 24-bit)
    for (const shot of [
      "screenshot-1-batch-tabs-1280x800.png",
      "screenshot-2-extracts-media-1280x800.png",
    ]) {
      const dim = readPngDimensions(path.join(root, "store-assets", shot));
      assert.equal(dim.width, 1280);
      assert.equal(dim.height, 800);
      assert.equal(dim.colorType, 2, `${shot} must be 24-bit RGB without alpha for Chrome Web Store`);
    }
    const promoDim = readPngDimensions(path.join(root, "store-assets", "promo-tile-440x280.png"));
    assert.equal(promoDim.width, 440);
    assert.equal(promoDim.height, 280);
    assert.equal(promoDim.colorType, 2, "promo tile must be 24-bit RGB without alpha");
    const edgeLogoDim = readPngDimensions(path.join(root, "store-assets", "edge-logo-300x300.png"));
    assert.equal(edgeLogoDim.width, 300);
    assert.equal(edgeLogoDim.height, 300);

    // 3. Inspect Chromium zip manifest
    const baseManifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8")) as {
      version: string;
      description: string;
    };
    assert.ok(
      baseManifest.description.length <= 132,
      `CWS description must be <= 132 chars, got ${baseManifest.description.length}`,
    );

    const v = baseManifest.version;
    const chromiumZip = path.join(root, "release", `ir-capture-chromium-v${v}.zip`);
    const firefoxZip = path.join(root, "release", `ir-capture-firefox-v${v}.zip`);
    const sourceZip = path.join(root, "release", `ir-capture-source-v${v}.zip`);

    const chromiumManifest = JSON.parse(
      execFileSync("unzip", ["-p", chromiumZip, "manifest.json"], { encoding: "utf8" }),
    );
    assert.equal(chromiumManifest.background.service_worker, "background.js");
    assert.equal(chromiumManifest.background.scripts, undefined, "Chromium MV3 manifest must omit background.scripts");
    assert.equal(chromiumManifest.browser_specific_settings, undefined, "Chromium manifest must omit gecko settings");
    assert.deepEqual(chromiumManifest.optional_host_permissions, ["http://*/*", "https://*/*"]);
    assert.equal(chromiumManifest.host_permissions, undefined, "Use optional_host_permissions for fast-track review");

    // 4. Inspect Firefox AMO zip manifest
    const firefoxManifest = JSON.parse(
      execFileSync("unzip", ["-p", firefoxZip, "manifest.json"], { encoding: "utf8" }),
    );
    assert.deepEqual(firefoxManifest.background.scripts, ["background.js"]);
    assert.equal(firefoxManifest.background.service_worker, undefined, "Firefox MV3 manifest uses background.scripts");
    assert.equal(firefoxManifest.browser_specific_settings.gecko.id, "ir-capture@recursivefunctions.dev");
    assert.deepEqual(
      firefoxManifest.browser_specific_settings.gecko.data_collection_permissions,
      { required: ["none"] },
    );

    // 5. Inspect AMO source zip contents (must contain sources + BUILD.md, never node_modules/dist/release/.git)
    const sourceListing = execFileSync("unzip", ["-Z1", sourceZip], { encoding: "utf8" }).split("\n");
    assert.ok(sourceListing.includes("BUILD.md"));
    assert.ok(sourceListing.includes("PRIVACY.md"));
    assert.ok(sourceListing.includes("src/popup.ts"));
    assert.ok(!sourceListing.some((p) => p.startsWith("node_modules/") || p.startsWith("dist/") || p.startsWith(".git/")));

    // 6. Verify AMO v5 HS256 JWT signer in scripts/publish-stores.mjs runs cleanly under Node
    const jwt = execFileSync(
      process.execPath,
      [
        "-e",
        'import("./scripts/publish-stores.mjs").then((m) => process.stdout.write(m.createAmoJwt("user:12345:67", "test-secret", 1765000000)))',
      ],
      { cwd: root, encoding: "utf8" },
    );
    const parts = jwt.split(".");
    assert.equal(parts.length, 3);
    const decodedPayload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf8"));
    assert.equal(decodedPayload.iss, "user:12345:67");
    assert.equal(decodedPayload.exp - decodedPayload.iat, 180);
  });
});
