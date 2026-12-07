import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Creates a short-lived HS256 JWT for the Mozilla Add-ons (AMO) v5 API using
 * Node's built-in `node:crypto` (zero external dependencies).
 */
export function createAmoJwt(
  jwtIssuer: string,
  jwtSecret: string,
  nowSec = Math.floor(Date.now() / 1000),
): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: jwtIssuer,
      jti: crypto.randomUUID(),
      iat: nowSec,
      exp: nowSec + 180,
    }),
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const sig = crypto.createHmac("sha256", jwtSecret).update(signingInput).digest("base64url");
  return `${signingInput}.${sig}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function amoRequest(url, { issuer, secret, method = "GET", headers = {}, body }) {
  const token = createAmoJwt(issuer, secret);
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `JWT ${token}`,
      ...headers,
    },
    body,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, data: json };
}

export async function publishToFirefoxAmo({
  issuer,
  secret,
  firefoxZipPath,
  sourceZipPath,
  privacyMarkdown,
  channel = "listed",
}) {
  const addonGuid = "ir-capture@recursivefunctions.dev";
  const uploadForm = new FormData();
  uploadForm.append("channel", channel);
  uploadForm.append(
    "upload",
    new Blob([fs.readFileSync(firefoxZipPath)], { type: "application/zip" }),
    path.basename(firefoxZipPath),
  );

  console.log(`Uploading ${path.basename(firefoxZipPath)} to Mozilla AMO (${channel})...`);
  const createdUpload = await amoRequest("https://addons.mozilla.org/api/v5/addons/upload/", {
    issuer,
    secret,
    method: "POST",
    body: uploadForm,
  });
  if (!createdUpload.ok) {
    throw new Error(`AMO upload failed (${createdUpload.status}): ${JSON.stringify(createdUpload.data)}`);
  }

  const uploadUuid = createdUpload.data.uuid;
  console.log(`Waiting for AMO automated validation on upload ${uploadUuid}...`);
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await sleep(3000);
    const poll = await amoRequest(`https://addons.mozilla.org/api/v5/addons/upload/${uploadUuid}/`, {
      issuer,
      secret,
    });
    if (!poll.ok) {
      throw new Error(`AMO validation poll failed (${poll.status}): ${JSON.stringify(poll.data)}`);
    }
    if (poll.data.processed) {
      if (!poll.data.valid) {
        throw new Error(`AMO validation rejected package: ${JSON.stringify(poll.data.validation)}`);
      }
      break;
    }
  }

  const approvalNotes = [
    "TypeScript sources bundled with esbuild (unminified).",
    "Environment: Linux / macOS / Windows, Node.js 22 LTS, npm 10+, zip CLI.",
    "Exact build command from source root: npm ci && npm run test:ci",
    "Output: release/ir-capture-firefox-v*.zip (matches uploaded add-on). See BUILD.md.",
  ].join("\n");

  const existing = await amoRequest(
    `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(addonGuid)}/`,
    { issuer, secret },
  );

  let versionId;
  if (existing.status === 404) {
    console.log("Creating initial Firefox AMO listing via v5 API...");
    const createPayload = {
      name: { "en-US": "IR Capture for Obsidian" },
      slug: "ir-capture-for-obsidian",
      summary: {
        "en-US":
          "Batch open tabs with spread priorities, clip web extracts or clozes, and save media timestamps for Obsidian Incremental Reading.",
      },
      description: {
        "en-US": [
          "Turn browser tab overload, web articles, and long video lectures into a structured Incremental Reading queue in Obsidian.",
          "",
          "- Triage 30 open tabs in one pass with priorities staggered evenly from urgent to read-later, routed into your chosen Concept Group.",
          "- Highlight any passage mid-article (Alt+Shift+X) to attach a formatted Markdown extract or cloze deletion directly under that page's topic in Obsidian.",
          "- Bookmark playable start/stop timestamp segments from long talks (Alt+Shift+M) that open at that exact moment when due in Review.",
          "",
          "Note: Captures save locally to your Obsidian vault via obsidian://ir-capture or vault folder access; no external servers are used.",
        ].join("\n"),
      },
      categories: { firefox: ["bookmarks", "tabs"] },
      homepage: { "en-US": "https://github.com/RecursiveFunctions/obsidian-ir-capture" },
      support_url: { "en-US": "https://github.com/RecursiveFunctions/obsidian-ir-capture/issues" },
      version: {
        upload: uploadUuid,
        license: "MIT",
        approval_notes: approvalNotes,
      },
    };
    const createdAddon = await amoRequest("https://addons.mozilla.org/api/v5/addons/addon/", {
      issuer,
      secret,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createPayload),
    });
    if (!createdAddon.ok) {
      throw new Error(`AMO add-on create failed (${createdAddon.status}): ${JSON.stringify(createdAddon.data)}`);
    }
    versionId = createdAddon.data.current_version?.id ?? createdAddon.data.latest_unlisted_version?.id;
    if (privacyMarkdown) {
      await amoRequest(
        `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(addonGuid)}/`,
        {
          issuer,
          secret,
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ privacy_policy: { "en-US": privacyMarkdown } }),
        },
      );
    }
  } else if (existing.ok) {
    console.log("Uploading new version to existing Firefox AMO add-on...");
    const verForm = new FormData();
    verForm.append("upload", uploadUuid);
    verForm.append("approval_notes", approvalNotes);
    if (sourceZipPath && fs.existsSync(sourceZipPath)) {
      verForm.append(
        "source",
        new Blob([fs.readFileSync(sourceZipPath)], { type: "application/zip" }),
        path.basename(sourceZipPath),
      );
    }
    const createdVer = await amoRequest(
      `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(addonGuid)}/versions/`,
      { issuer, secret, method: "POST", body: verForm },
    );
    if (!createdVer.ok) {
      throw new Error(`AMO version create failed (${createdVer.status}): ${JSON.stringify(createdVer.data)}`);
    }
    return createdVer.data;
  } else {
    throw new Error(`AMO lookup failed (${existing.status}): ${JSON.stringify(existing.data)}`);
  }

  // Attach source zip to newly created initial version
  if (versionId && sourceZipPath && fs.existsSync(sourceZipPath)) {
    console.log(`Attaching reviewer source archive ${path.basename(sourceZipPath)}...`);
    const srcForm = new FormData();
    srcForm.append(
      "source",
      new Blob([fs.readFileSync(sourceZipPath)], { type: "application/zip" }),
      path.basename(sourceZipPath),
    );
    const patchedSrc = await amoRequest(
      `https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(addonGuid)}/versions/${versionId}/`,
      { issuer, secret, method: "PATCH", body: srcForm },
    );
    if (!patchedSrc.ok) {
      throw new Error(`AMO source attach failed (${patchedSrc.status}): ${JSON.stringify(patchedSrc.data)}`);
    }
  }
  console.log("Firefox AMO submission complete!");
}

export async function publishToEdgeStore({ productId, clientId, apiKey, chromiumZipPath }) {
  const baseUrl = `https://api.addons.microsoftedge.microsoft.com/v1/products/${encodeURIComponent(productId)}`;
  const authHeaders = {
    Authorization: `ApiKey ${apiKey}`,
    "X-ClientID": clientId,
  };

  console.log(`Uploading ${path.basename(chromiumZipPath)} to Microsoft Edge Add-ons...`);
  const upRes = await fetch(`${baseUrl}/submissions/draft/package`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/zip" },
    body: fs.readFileSync(chromiumZipPath),
  });
  if (!upRes.ok) {
    throw new Error(`Edge package upload failed (${upRes.status}): ${await upRes.text()}`);
  }
  const opLocation = upRes.headers.get("Location");
  if (opLocation) {
    for (let i = 0; i < 40; i += 1) {
      await sleep(3000);
      const poll = await fetch(
        opLocation.startsWith("http")
          ? opLocation
          : `https://api.addons.microsoftedge.microsoft.com${opLocation}`,
        { headers: authHeaders },
      );
      const data = await poll.json();
      if (data.status === "Succeeded") break;
      if (data.status === "Failed") {
        throw new Error(`Edge package validation failed: ${JSON.stringify(data)}`);
      }
    }
  }

  console.log("Publishing Microsoft Edge draft submission for certification...");
  const pubRes = await fetch(`${baseUrl}/submissions`, {
    method: "POST",
    headers: { ...authHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({
      notes: "Companion clipper for Obsidian Incremental Reading (local vault .ir/inbox and obsidian://ir-capture).",
    }),
  });
  if (!pubRes.ok) {
    throw new Error(`Edge publish failed (${pubRes.status}): ${await pubRes.text()}`);
  }
  console.log("Microsoft Edge submission queued for certification!");
}

async function main() {
  const target = process.argv[2] ?? "all";
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  const v = manifest.version;
  const chromiumZipPath = path.join(root, "release", `ir-capture-chromium-v${v}.zip`);
  const firefoxZipPath = path.join(root, "release", `ir-capture-firefox-v${v}.zip`);
  const sourceZipPath = path.join(root, "release", `ir-capture-source-v${v}.zip`);
  const privacyMarkdown = fs.readFileSync(path.join(root, "PRIVACY.md"), "utf8");

  if (target === "amo" || target === "firefox" || target === "all") {
    const issuer = process.env.AMO_JWT_ISSUER;
    const secret = process.env.AMO_JWT_SECRET;
    if (!issuer || !secret) {
      if (target !== "all") {
        throw new Error("Missing AMO_JWT_ISSUER or AMO_JWT_SECRET environment variables.");
      }
      console.log("Skipping Firefox AMO: AMO_JWT_ISSUER / AMO_JWT_SECRET not set.");
    } else {
      await publishToFirefoxAmo({
        issuer,
        secret,
        firefoxZipPath,
        sourceZipPath,
        privacyMarkdown,
        channel: process.env.AMO_CHANNEL || "listed",
      });
    }
  }

  if (target === "edge" || target === "all") {
    const productId = process.env.EDGE_PRODUCT_ID;
    const clientId = process.env.EDGE_CLIENT_ID;
    const apiKey = process.env.EDGE_API_KEY;
    if (!productId || !clientId || !apiKey) {
      if (target !== "all") {
        throw new Error("Missing EDGE_PRODUCT_ID, EDGE_CLIENT_ID, or EDGE_API_KEY environment variables.");
      }
      console.log("Skipping Microsoft Edge: EDGE_PRODUCT_ID / EDGE_CLIENT_ID / EDGE_API_KEY not set.");
    } else {
      await publishToEdgeStore({ productId, clientId, apiKey, chromiumZipPath });
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
