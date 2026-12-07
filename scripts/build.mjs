import esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";

const outDir = path.resolve("dist");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
  entryPoints: ["src/background.ts", "src/popup.ts", "src/content.ts"],
  bundle: true,
  outdir: outDir,
  format: "esm",
  target: "es2022",
  sourcemap: false,
});

await esbuild.build({
  entryPoints: ["src/content-inject.ts"],
  bundle: true,
  outfile: path.join(outDir, "content-inject.js"),
  format: "iife",
  globalName: "__irCaptureOut",
  footer: { js: "__irCaptureOut.default;" },
  target: "es2022",
  sourcemap: false,
});

for (const asset of ["manifest.json", "popup.html"]) {
  fs.copyFileSync(asset, path.join(outDir, asset));
}

console.log("Built extension into dist/");
