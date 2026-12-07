# IR Capture for Obsidian

[![Manifest V3](https://img.shields.io/badge/Chrome%20%2F%20Edge%20%2F%20Brave-Manifest%20V3-2563eb)](#install-from-source)
[![Zero localhost server](https://img.shields.io/badge/transport-vault%20files%20%2F%20URI-16a34a)](#how-it-connects-to-obsidian)
[![License: MIT](https://img.shields.io/github/license/RecursiveFunctions/obsidian-ir-capture)](LICENSE)

Companion browser extension for [Incremental Reading for Obsidian](https://github.com/RecursiveFunctions/obsidian-incremental-reading). Send batches of open research tabs, in-page highlights, clozes, and timestamped lecture clips straight into your reading queue without running a localhost server or adding network code to Obsidian.

---

## Web Clipper vs. IR Capture

> [!TIP]
> **Only clipping single articles?**
> If you just want to save one web page at a time as a Markdown topic, Obsidian's official Web Clipper already does a great job. Import [`templates/obsidian-web-clipper-ir-topic.json`](templates/obsidian-web-clipper-ir-topic.json) into Obsidian Web Clipper and you do not need a second extension.

Use **IR Capture** when you want workflows built specifically around an incremental reading queue:

| Workflow | Generic page clipper | IR Capture |
| :--- | :--- | :--- |
| **Triage 25 open research tabs at once** | Saves one tab at a time onto the same default priority | Check the tabs worth keeping, pick a priority band (such as `15%` to `55%`), assign a Concept Group, and send the whole batch staggered across your queue |
| **Extract or cloze a paragraph mid-article (`Alt+Shift+X`)** | Creates a separate unconnected note | Attaches the highlight as a child extract or cloze under the existing vault topic for that URL |
| **Clip a video or podcast timestamp (`Alt+Shift+M`)** | Saves page text only | Sends `{ url, start, stop }` so your review queue opens a playable clip at that exact timestamp |
| **Offline privacy** | Varies by clipper/server | Writes plain JSON files to `<vault>/.ir/inbox/` so the Obsidian plugin stays at zero network requests |

---

## How it connects to Obsidian

```mermaid
flowchart LR
    A[Browser tab, selection, or video<br/>Popup, Alt+Shift+X, Alt+Shift+M] --> B{Folder access available?}
    B -->|Chromium / Brave / Edge| C[Write cap_*.json to<br/>&lt;vault&gt;/.ir/inbox/]
    B -->|Firefox / fallback| D[Open obsidian://ir-capture<br/>Confirmation prompt in Obsidian]
    C --> E[Incremental Reading 0.18+<br/>Sanitizes & imports into .ir/ queue]
    D --> E
```

> [!NOTE]
> **Why files instead of a localhost port or raw `obsidian://` links?**
> Custom `obsidian://` URLs hit length limits around 32 KB and steal window focus on every clip, while localhost HTTP bridges require keeping Obsidian open with an extra server plugin listening on a port. Writing small JSON files into `.ir/inbox/` works quietly in the background even when Obsidian is closed. Full file schema details live in [`docs/PROTOCOL.md`](docs/PROTOCOL.md).

---

## Shortcuts and current status

| Trigger | Action |
| :--- | :--- |
| **Toolbar popup** | Click **Connect vault** once (select your Obsidian vault folder), check open tabs, pick a priority spread (`min%` to `max%`) and optional Concept Group, and queue full article Markdown in one batch |
| `Alt+Shift+X` | Capture the highlighted selection (preserving links, emphasis, and code) as an extract under that page's topic |
| `Alt+Shift+M` | Capture a timestamped video or audio clip from the active player |

**Current status (`0.1.0`):** Multi-tab full-article Markdown extraction with priority spreading, rich HTML selection capture, URL tracking-param cleanup, `Alt+Shift+X` / `Alt+Shift+M` silent background drops (with toolbar badge feedback), persistent IndexedDB vault-folder access (`<vault>/.ir/inbox` auto-traversal), `obsidian://ir-capture` fallback, and automatic focus/background inbox draining inside `obsidian-incremental-reading` all work and pass CI today.

---

## Install from source

```bash
git clone https://github.com/RecursiveFunctions/obsidian-ir-capture.git
cd obsidian-ir-capture
npm install
npm run test:ci   # unit tests + production extension bundle in dist/
```

1. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
2. Enable **Developer mode** in the top right.
3. Click **Load unpacked** and select the generated `dist/` folder.

Released under the [MIT License](LICENSE).
