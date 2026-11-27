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

for (const asset of ["manifest.json", "popup.html"]) {
  fs.copyFileSync(asset, path.join(outDir, asset));
}

console.log("Built extension into dist/");
