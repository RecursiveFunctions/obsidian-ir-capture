import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const releaseDir = path.join(rootDir, "release");
const stageChromium = path.join(releaseDir, ".stage-chromium");
const stageFirefox = path.join(releaseDir, ".stage-firefox");

if (!fs.existsSync(path.join(distDir, "background.js"))) {
  execFileSync(process.execPath, [path.join(rootDir, "scripts", "build.mjs")], {
    stdio: "inherit",
  });
}

const baseManifest = JSON.parse(
  fs.readFileSync(path.join(rootDir, "manifest.json"), "utf8"),
);
const version = baseManifest.version;

fs.rmSync(releaseDir, { recursive: true, force: true });
fs.mkdirSync(stageChromium, { recursive: true });
fs.mkdirSync(stageFirefox, { recursive: true });

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

copyDirRecursive(distDir, stageChromium);
copyDirRecursive(distDir, stageFirefox);

// 1. Chromium / Edge manifest: pure service_worker, no Firefox-only keys
const chromiumManifest = { ...baseManifest };
delete chromiumManifest.browser_specific_settings;
fs.writeFileSync(
  path.join(stageChromium, "manifest.json"),
  JSON.stringify(chromiumManifest, null, 2) + "\n",
);

// 2. Firefox MV3 manifest: background.scripts + mandatory AMO data_collection_permissions
const firefoxManifest = {
  ...baseManifest,
  background: {
    scripts: ["background.js"],
    type: "module",
  },
  browser_specific_settings: {
    gecko: {
      id: "ir-capture@recursivefunctions.dev",
      strict_min_version: "128.0",
      data_collection_permissions: {
        required: ["none"],
      },
    },
  },
};
delete firefoxManifest.minimum_chrome_version;
fs.writeFileSync(
  path.join(stageFirefox, "manifest.json"),
  JSON.stringify(firefoxManifest, null, 2) + "\n",
);

const chromiumZip = path.join(releaseDir, `ir-capture-chromium-v${version}.zip`);
const firefoxZip = path.join(releaseDir, `ir-capture-firefox-v${version}.zip`);
const sourceZip = path.join(releaseDir, `ir-capture-source-v${version}.zip`);

execFileSync("zip", ["-rq", chromiumZip, "."], { cwd: stageChromium });
execFileSync("zip", ["-rq", firefoxZip, "."], { cwd: stageFirefox });

// 3. Mozilla AMO reproducible source archive (required whenever TypeScript/esbuild is used)
const sourcePaths = [
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "manifest.json",
  "popup.html",
  "README.md",
  "PRIVACY.md",
  "BUILD.md",
  "CONTRIBUTING.md",
  "icons",
  "schemas",
  "scripts",
  "src",
  "test",
  "docs",
].filter((p) => fs.existsSync(path.join(rootDir, p)));

execFileSync("zip", ["-rq", sourceZip, ...sourcePaths], { cwd: rootDir });

fs.rmSync(stageChromium, { recursive: true, force: true });
fs.rmSync(stageFirefox, { recursive: true, force: true });

console.log(`Packaged store archives into release/:`);
console.log(`  - ${path.basename(chromiumZip)} (Chrome Web Store & Microsoft Edge Add-ons)`);
console.log(`  - ${path.basename(firefoxZip)} (Firefox Add-ons / AMO)`);
console.log(`  - ${path.basename(sourceZip)} (Firefox AMO source code upload)`);
