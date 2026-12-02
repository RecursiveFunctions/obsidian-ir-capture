# Inbox capture format

IR Capture and `obsidian-incremental-reading` talk through small JSON files dropped into `<vault>/.ir/inbox/` (or sent URL-encoded over `obsidian://ir-capture?vault=<name>&payload=<json>` when a browser cannot write to disk directly).

Keeping the boundary as plain files on disk means neither side has to run a local HTTP server, and the Obsidian plugin keeps its zero-network build check intact.

## Envelope shape

Formal JSON Schema (Draft 2020-12): [`schemas/ir-inbox-envelope.schema.json`](../schemas/ir-inbox-envelope.schema.json).

Each capture action writes one `.json` file named `cap_<timestamp>_<random>.json`:

```json
{
  "schemaVersion": 1,
  "id": "cap_1795000000000_k8x2p9a1",
  "createdAt": 1795000000000,
  "items": []
}
```

Once the Obsidian plugin imports an envelope into the `.ir/` event log, it deletes the processed file from `.ir/inbox/`.

## Item types

An envelope can hold one item or a whole batch of open tabs.

### `topic`

Creates a new reading topic (or routes to an existing topic when the normalized URL already exists in the vault).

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

### `extract` and `cloze`

Attaches a highlighted passage or cloze item as a child of the topic matching `parentUrl`. If the vault doesn't have a topic for `parentUrl` yet, the plugin creates a stub parent topic first so the extract still has provenance and source citation metadata.

```json
{
  "kind": "extract",
  "parentUrl": "https://example.com/essay",
  "parentTitle": "Some essay",
  "selectionMarkdown": "The specific paragraph you want to keep.",
  "priority": 18,
  "reference": {
    "title": "Some essay",
    "link": "https://example.com/essay"
  }
}
```

### `media-clip`

Creates a timestamped video or audio extract (`{ start, stop }` in seconds) under the media topic for `url`.

```json
{
  "kind": "media-clip",
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "title": "Lecture 4",
  "startSec": 410,
  "stopSec": 445,
  "transcript": "Optional caption text grabbed at the playhead.",
  "reference": {
    "title": "Lecture 4",
    "link": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
  }
}
```

## URL cleanup

Before writing `url` or `parentUrl`, `normalizeCaptureUrl` drops common ad/social tracking query parameters (`utm_*`, `fbclid`, `gclid`), strips URL hashes, and rejects non-HTTP schemes (`chrome://`, `file://`, `javascript:`). That way clipping the same page from two different links still matches the same topic in your vault.

## Units, semantics, and Postel's Law tolerance

| Field | Canonical producer unit / format | Consumer tolerance (`obsidian-incremental-reading`) |
|---|---|---|
| `schemaVersion` | Integer `1` | Accepts `1`, `"1"`, `"1.0"`, `"1.0.0"`, and `"0.1.0"` |
| `createdAt` | UTC epoch milliseconds (`number`) | Accepts epoch ms, epoch seconds (`1e9..1e11`, multiplied by `1000`), or ISO-8601 strings (`"2026-12-01T15:30:00Z"`) |
| `priority` | Percentile `number` in `[0, 100]` (`0` = highest priority, `100` = lowest; default `33`) | Clamps out-of-range numbers to `[0, 100]` and accepts numeric strings (`"22.5"`, `"22.5%"`) |
| `startSec`, `stopSec` | Seconds (`number >= 0`, `stopSec > startSec`) | Accepts numbers (`410`) or `"MM:SS"` / `"HH:MM:SS"` strings (`"06:50"`, `"1:02:15"`) |
| `reference` / YAML `ir_ref` | Object `{ title, author, date, source, link }` | Accepts aliases (`url` for `link`, `published` for `date`) and Obsidian Web Clipper's flat pipe-delimited string (`"Title \| Author \| Date \| URL"`) |
| `markdown`, `selectionMarkdown`, `transcript` | UTF-8 Markdown (`<= 500,000` chars) | Strips active HTML (`<script>`, `<iframe>`, `<svg>`, etc.) and remote image beacons (`![](https://...)`) while preserving code blocks |
