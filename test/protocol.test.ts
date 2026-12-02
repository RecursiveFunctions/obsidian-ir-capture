import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  normalizeCaptureUrl,
  spreadTabBatchPriorities,
} from "../src/protocol";
import { htmlFragmentToMarkdown } from "../src/content";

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
});
