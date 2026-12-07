# IR Capture for Obsidian

[![Download Latest Release](https://img.shields.io/github/v/release/RecursiveFunctions/obsidian-ir-capture?label=Download&color=2ea862)](https://github.com/RecursiveFunctions/obsidian-ir-capture/releases/latest)
[![Browsers](https://img.shields.io/badge/Chrome%20%C2%B7%20Brave%20%C2%B7%20Edge%20%C2%B7%20Firefox-MV3-1c5c38)](#how-to-install)
[![Obsidian IR](https://img.shields.io/badge/Obsidian-Incremental%20Reading-2ea862)](https://github.com/RecursiveFunctions/obsidian-incremental-reading)
[![License: MIT](https://img.shields.io/github/license/RecursiveFunctions/obsidian-ir-capture)](LICENSE)

Companion browser clipper for [Incremental Reading for Obsidian](https://github.com/RecursiveFunctions/obsidian-incremental-reading). Clear 30 open research tabs into a staggered reading queue, pull formatted extracts or clozes while reading on the web, and bookmark playable lecture segments for spaced review.

---

## How to Install

While official browser store listings are under review, you can install the prebuilt extension directly from GitHub in under a minute (no coding tools or accounts needed).

### Chrome, Brave, Microsoft Edge, Arc, or Vivaldi

1. Open the [Latest Release](https://github.com/RecursiveFunctions/obsidian-ir-capture/releases/latest) page and download **`ir-capture-chromium-v0.1.0.zip`**.
2. Unzip that file into a permanent folder on your computer (for example `Documents/IR-Capture`, and keep that folder after installing).
3. Open your browser's extensions page by typing `chrome://extensions` (or `brave://extensions` / `edge://extensions`) into the address bar, then turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner and choose the unzipped folder. The extension stays installed across restarts.

### Firefox

1. Open the [Latest Release](https://github.com/RecursiveFunctions/obsidian-ir-capture/releases/latest) page and download **`ir-capture-firefox-v0.1.0.zip`** (no need to unzip it).
2. Type `about:debugging#/runtime/this-firefox` into the Firefox address bar and press `Enter`.
3. Click **Load Temporary Add-on...** and select `ir-capture-firefox-v0.1.0.zip`.

> [!NOTE]
> **Firefox session note**
> Until Mozilla finishes signing the public add-on listing, standard Firefox keeps temporary add-ons active until you quit the browser (Firefox Developer Edition, Nightly, Zen, and Waterfox can keep unsigned add-ons across restarts).

### Quick One-Time Setup (10 Seconds)

1. Click the **IR Capture** icon in your browser toolbar (pin it via your browser's puzzle-piece menu so it stays visible).
2. On Chrome, Brave, or Edge, click **Connect vault** and select your Obsidian vault folder. On Firefox, type your vault's name into the **Vault name** box instead.

---

## Why IR Capture instead of a generic clipper?

> [!TIP]
> **Only saving one article at a time?**
> If you just want to clip single pages into Markdown notes, Obsidian's official Web Clipper already handles that well (you can import [`templates/obsidian-web-clipper-ir-topic.json`](templates/obsidian-web-clipper-ir-topic.json) into it).

**IR Capture** is built for people who actually live inside an incremental reading queue:

| Workflow | Generic web clipper | IR Capture |
| :--- | :--- | :--- |
| **Clear 25 open research tabs at once** | Clips one tab at a time onto the same default priority | Check the tabs worth keeping, pick a priority spread (`15%` to `55%`), set a Concept Group, and stagger the whole batch across your queue so new reading never buries today's cards |
| **Pull an extract or cloze mid-article (`Alt+Shift+X`)** | Saves a disconnected standalone note | Files the highlighted passage (preserving links, emphasis, and code) as a child extract or cloze directly beneath that article's topic, inheriting author, date, and URL |
| **Review a 90-minute lecture (`Alt+Shift+M`)** | Captures page text only | Bookmarks a playable `{ start, stop }` video or audio clip with optional transcript text that opens at that exact timestamp when due in Review |
| **Works even while Obsidian is closed** | Needs Obsidian open in the foreground | Drops captures quietly into your vault folder in the background and imports them automatically the moment you switch back to Obsidian |

---

## Shortcuts & Workflows

```mermaid
flowchart LR
    A[Open tabs, highlighted passage,<br/>or playing lecture] --> B[IR Capture<br/>Popup · Alt+Shift+X · Alt+Shift+M]
    B --> C[Staggered topics, child extracts,<br/>clozes & playable clips]
    C --> D[Obsidian Incremental Reading<br/>Scheduled alongside FSRS & SM-20]
```

| Trigger | What it does |
| :--- | :--- |
| **Toolbar popup** | Connect your vault folder once, check the open tabs worth keeping, choose a priority band (`min%` to `max%`) and optional Concept Group, and queue full article Markdown in one click |
| `Alt+Shift+X` | File the highlighted passage on the current page as a child extract under that article's topic without leaving your tab |
| `Alt+Shift+M` | Bookmark a playable timestamp clip around the current video or audio position (with any highlighted transcript text) |

---

<details>
<summary><strong>Build from source (contributors)</strong></summary>

```bash
git clone https://github.com/RecursiveFunctions/obsidian-ir-capture.git
cd obsidian-ir-capture
npm install
npm run test:ci
```

`npm run test:ci` builds unpacked files into `dist/` and store archives into `release/`. Envelope format details live in [`docs/PROTOCOL.md`](docs/PROTOCOL.md).

</details>

> [!NOTE]
> **Local vault storage**
> Captures write directly to your local Obsidian vault on disk (with an `obsidian://ir-capture` fallback on browsers without folder access); nothing is sent to external servers.

Released under the [MIT License](LICENSE).
