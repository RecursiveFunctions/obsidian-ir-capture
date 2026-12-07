import { describe, it } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import esbuild from "esbuild";

import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  normalizeCaptureUrl,
  spreadTabBatchPriorities,
} from "../src/protocol";
import { collectPageSnapshot, htmlFragmentToMarkdown } from "../src/content";
import {
  ensureReadWritePermission,
  resolveInboxDirectoryHandle,
  writeEnvelopeToVaultHandle,
  type DirectoryHandleLike,
} from "../src/storage";

describe("IR Capture protocol & tab priority spreading", () => {
  it("strips tracking query parameters and non-http protocols when normalizing URLs", () => {
    assert.equal(
      normalizeCaptureUrl("https://arxiv.org/abs/2401.00001?utm_source=twitter&fbclid=123#sec2"),
      "https://arxiv.org/abs/2401.00001",
    );
    assert.equal(normalizeCaptureUrl("chrome://extensions"), "");
    assert.equal(normalizeCaptureUrl("javascript:alert(1)"), "");
  });

  it("spreads priorities evenly across a multi-tab research batch", () => {
    const items = spreadTabBatchPriorities(
      [
        { url: "https://example.com/a", title: "Paper A" },
        { url: "https://example.com/b", title: "Paper B" },
        { url: "https://example.com/c", title: "Paper C" },
        { url: "chrome://newtab", title: "Ignored internal tab" },
      ],
      { minPriority: 10, maxPriority: 40, concept: "Systems" },
    );

    assert.equal(items.length, 3);
    assert.deepEqual(
      items.map((i) => i.priority),
      [10, 25, 40],
    );
    assert.equal(items[0]?.concept, "Systems");
    assert.equal(items[1]?.reference.link, "https://example.com/b");
  });

  it("encodes compact envelopes into obsidian://ir-capture URIs and rejects oversized payloads", () => {
    const small = buildInboxEnvelope(
      [
        {
          kind: "extract",
          parentUrl: "https://example.com/post",
          parentTitle: "Post",
          selectionMarkdown: "Short passage worth keeping.",
          reference: { title: "Post", link: "https://example.com/post" },
        },
      ],
      1_795_000_000_000,
    );
    const uri = buildObsidianCaptureUri("ResearchVault", small);
    assert.ok(uri && uri.startsWith("obsidian://ir-capture?vault=ResearchVault&payload="));

    const huge = buildInboxEnvelope([
      {
        kind: "topic",
        url: "https://example.com/book",
        title: "Book",
        markdown: "x".repeat(40_000),
        priority: 20,
        reference: { title: "Book", link: "https://example.com/book" },
      },
    ]);
    assert.equal(buildObsidianCaptureUri("ResearchVault", huge), null);
  });

  it("converts HTML article fragments into clean Markdown and strips remote image beacons and scripts", () => {
    const md = htmlFragmentToMarkdown(
      `<h1>Section Title</h1>
       <script>alert(1)</script>
       <p>Read <strong>this</strong> and <a href="/paper.pdf">the PDF</a>.</p>
       <pre><code>const x = 1;</code></pre>
       <img src="https://tracker.example/fig1.png" alt="Figure 1" />`,
      "https://example.com/articles/intro",
    );
    assert.ok(md.includes("# Section Title"));
    assert.ok(!md.includes("alert(1)"));
    assert.ok(md.includes("**this**"));
    assert.ok(md.includes("[the PDF](https://example.com/paper.pdf)"));
    assert.ok(md.includes("```\nconst x = 1;\n```"));
    assert.ok(md.includes("Figure 1"));
    assert.ok(!md.includes("tracker.example"));
  });

  it("content-inject.js IIFE bundle executes in a clean isolated VM (MV3 executeScript files) and extracts article + rich selection Markdown", async () => {
    const mockRange = {
      cloneContents() {
        return {
          __html: 'Selected <strong>key claim</strong> with <a href="/ref">source link</a> and <code>O(1)</code>.',
        };
      },
    };
    const mockDoc = {
      title: "Memory Consolidation Paper",
      body: {
        textContent: "Fallback body",
        innerHTML: "<p>Fallback body</p>",
      },
      createElement() {
        return {
          innerHTML: "",
          appendChild(frag: { __html?: string }) {
            this.innerHTML = frag.__html ?? "";
          },
        };
      },
      querySelector(sel: string) {
        if (sel === 'meta[name="author"]') return { content: "Piotr Wozniak" };
        if (sel === 'meta[property="article:published_time"]') return { content: "2026-11-18T10:00:00Z" };
        if (sel.startsWith("article")) {
          return {
            textContent: "Intro heading Full paragraph",
            innerHTML:
              '<nav>Ignore nav</nav><h2>Intro heading</h2><p>Full <em>article</em> paragraph with <a href="/cite">citation</a>.</p>',
          };
        }
        return null;
      },
      querySelectorAll(sel: string) {
        if (sel === "video, audio") {
          return [
            { paused: true, currentTime: 10, duration: 600 },
            { paused: false, currentTime: 142.8, duration: 600 },
          ];
        }
        return [];
      },
    };
    const mockWin = {
      location: { href: "https://example.org/papers/memory" },
      getSelection() {
        return {
          isCollapsed: false,
          rangeCount: 1,
          toString: () => "Selected key claim with source link and O(1).",
          getRangeAt: () => mockRange,
        };
      },
    };

    // Bundle src/content-inject.ts exactly as scripts/build.mjs does and run it in a clean VM
    const bundled = await esbuild.build({
      entryPoints: ["src/content-inject.ts"],
      bundle: true,
      write: false,
      format: "iife",
      globalName: "__irCaptureOut",
      footer: { js: "__irCaptureOut.default;" },
      target: "es2022",
    });
    const iifeCode = bundled.outputFiles[0]!.text;
    const snap = vm.runInNewContext(iifeCode, {
      window: mockWin,
      document: mockDoc,
      URL,
    }) as ReturnType<typeof collectPageSnapshot>;
    assert.equal(snap.title, "Memory Consolidation Paper");
    assert.equal(snap.author, "Piotr Wozniak");
    assert.equal(snap.published, "2026-11-18");
    assert.equal(snap.mediaCurrentSec, 142);
    assert.equal(snap.mediaDurationSec, 600);
    assert.ok(!snap.markdown.includes("Ignore nav"));
    assert.ok(snap.markdown.includes("## Intro heading"));
    assert.ok(snap.markdown.includes("[citation](https://example.org/cite)"));
    assert.equal(
      snap.selectionMarkdown,
      "Selected **key claim** with [source link](https://example.org/ref) and `O(1)`.",
    );
  });

  it("traverses vaultRoot -> .ir -> inbox automatically and handles readwrite permission states", async () => {
    const writtenFiles = new Map<string, string>();
    const makeDir = (name: string, pathPrefix: string): DirectoryHandleLike => ({
      name,
      async getDirectoryHandle(childName: string) {
        return makeDir(childName, `${pathPrefix}/${childName}`);
      },
      async getFileHandle(fileName: string) {
        return {
          async createWritable() {
            let buf = "";
            return {
              async write(data: string) {
                buf += data;
              },
              async close() {
                writtenFiles.set(`${pathPrefix}/${fileName}`, buf);
              },
            };
          },
        };
      },
    });

    const vaultRoot = makeDir("ResearchVault", "ResearchVault");
    const resolved = await resolveInboxDirectoryHandle(vaultRoot);
    assert.equal(resolved.inferredVaultName, "ResearchVault");
    assert.equal(resolved.inboxDir.name, "inbox");

    const items = spreadTabBatchPriorities(
      [{ url: "https://example.com/a", title: "Article A", markdown: "# Full Body\n\nReal content." }],
      { minPriority: 20, maxPriority: 20 },
    );
    const env = buildInboxEnvelope(items, 1_765_000_000_000);
    const { filename } = await writeEnvelopeToVaultHandle(vaultRoot, env);
    const fullPath = `ResearchVault/.ir/inbox/${filename}`;
    assert.ok(writtenFiles.has(fullPath));
    const parsed = JSON.parse(writtenFiles.get(fullPath)!);
    assert.equal(parsed.items[0].markdown, "# Full Body\n\nReal content.");

    // Permission prompt gating: background hotkey (allowPrompt=false) vs popup click (allowPrompt=true)
    let prompted = false;
    const promptHandle: DirectoryHandleLike = {
      ...vaultRoot,
      async queryPermission() {
        return "prompt";
      },
      async requestPermission() {
        prompted = true;
        return "granted";
      },
    };
    assert.equal(await ensureReadWritePermission(promptHandle, false), false);
    assert.equal(prompted, false);
    assert.equal(await ensureReadWritePermission(promptHandle, true), true);
    assert.equal(prompted, true);
  });
});
