# Inbox capture protocol

`IR Capture` and `obsidian-incremental-reading` (`0.18.0+`) communicate through small JSON files written to `<vault>/.ir/inbox/` (with a fallback to `obsidian://ir-capture?vault=<name>&payload=<json>` on browsers without directory write access).

Formal JSON Schema (Draft 2020-12): [`schemas/ir-inbox-envelope.schema.json`](../schemas/ir-inbox-envelope.schema.json).

---

## Lifecycle

```mermaid
sequenceDiagram
    participant Ext as IR Capture (Browser)
    participant Disk as <vault>/.ir/inbox/
    participant Obs as Obsidian IR Plugin

    Ext->>Disk: Write cap_<ts>_<rand>.json (atomic / complete JSON)
    Obs->>Disk: Scan .ir/inbox/ on startup or command
    Obs->>Obs: Validate schema, scrub HTML/scripts & remote image beacons
    Obs->>Obs: Append topic / extract / cloze / media events to .ir/ ledger
    Obs->>Disk: Delete processed cap_*.json file
```

> [!IMPORTANT]
> **URI fallback confirmation**
> When a clip arrives over `obsidian://ir-capture?payload=...` instead of `.ir/inbox/`, Obsidian shows a confirmation prompt naming the item count and source URL before importing, blocking drive-by web pages from silently injecting notes.

---

## Envelope and item shapes

Every file is named `cap_<timestamp>_<random>.json` and wraps an `items` array so single clips and 30-tab batches share one format:

```json
{
  "schemaVersion": 1,
  "id": "cap_1795000000000_k8x2p9a1",
  "createdAt": 1795000000000,
  "items": []
}
```

| `kind` | What it creates in Obsidian | Key fields |
| :--- | :--- | :--- |
| `"topic"` | New reading topic (or attaches to the existing topic if the normalized URL is already in your vault) | `url`, `title`, `markdown`, `priority`, optional `concept`, `targetFolder`, `reference` |
| `"extract"` | Highlighted child extract under `parentUrl` (creates a stub parent topic first if needed) | `parentUrl`, `parentTitle`, `selectionMarkdown`, `priority`, optional `reference` |
| `"cloze"` | Fill-in-the-blank flashcard under `parentUrl` | `parentUrl`, `selectionMarkdown`, optional `clozeHint`, `priority`, `reference` |
| `"media-clip"` | Timestamped video or audio clip (`startSec` to `stopSec`) under the media topic for `url` | `url`, `title`, `startSec`, `stopSec`, optional `transcript`, `reference` |

<details>
<summary><strong>Example item payloads</strong></summary>

```json
{
  "kind": "topic",
  "url": "https://arxiv.org/abs/2401.00001",
  "title": "Paper title",
  "markdown": "Article body in Markdown...",
  "priority": 22.5,
  "concept": "Systems",
  "targetFolder": "Reading Inbox",
  "reference": {
    "title": "Paper title",
    "author": "Jane Doe",
    "date": "2026-03-14",
    "link": "https://arxiv.org/abs/2401.00001"
  }
}
```

```json
{
  "kind": "media-clip",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "title": "Lecture 4",
  "startSec": 410,
  "stopSec": 445,
  "transcript": "Optional caption text at the playhead."
}
```

</details>

---

## URL normalization and input tolerance

Before writing `url` or `parentUrl`, `normalizeCaptureUrl` strips tracking parameters (`utm_*`, `fbclid`, `gclid`), drops URL fragments, and rejects non-HTTP schemes (`chrome://`, `file://`, `javascript:`) so clipping the same article from two different links matches the same vault topic.

| Field | Producer format | Obsidian consumer tolerance |
| :--- | :--- | :--- |
| `schemaVersion` | Integer `1` | Accepts `1`, `"1"`, `"1.0"`, `"1.0.0"`, and `"0.1.0"` |
| `createdAt` | UTC epoch ms (`number`) | Accepts epoch ms, epoch seconds (`1e9..1e11`), or ISO-8601 strings |
| `priority` | Number in `[0, 100]` (`0` = top, default `33`) | Clamps out-of-range values and accepts numeric strings (`"22.5"`, `"22.5%"`) |
| `startSec`, `stopSec` | Seconds (`number >= 0`, `stopSec > startSec`) | Accepts numbers (`410`) or `"MM:SS"` / `"HH:MM:SS"` strings (`"06:50"`) |
| `reference` / `ir_ref` | `{ title, author, date, source, link }` | Accepts `url` / `published` aliases and Obsidian Web Clipper pipe strings (`"Title \| Author \| Date \| URL"`) |
| `markdown`, `selectionMarkdown`, `transcript` | UTF-8 Markdown (`<= 500,000` chars) | Strips `<script>`, `<iframe>`, `<svg>`, raw HTML, and remote `![](https://...)` tracking images while keeping code blocks intact |
