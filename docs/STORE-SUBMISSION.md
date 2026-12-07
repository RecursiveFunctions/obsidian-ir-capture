# Store Submission Guide (Chrome Web Store, Firefox AMO, Microsoft Edge)

Run `npm run test:ci` to build, verify, and package all three submission archives inside `release/`:

| Target Store | Upload File | Developer Console | Registration Cost |
| :--- | :--- | :--- | :--- |
| **Chrome Web Store** (also serves Brave, Arc, Vivaldi) | `release/ir-capture-chromium-v0.1.0.zip` | `https://chrome.google.com/webstore/devconsole` | `$5` one-time |
| **Microsoft Edge Add-ons** | `release/ir-capture-chromium-v0.1.0.zip` | `https://partner.microsoft.com/dashboard/microsoftedge/overview` | Free (`$0`) |
| **Firefox Add-ons (AMO)** | `release/ir-capture-firefox-v0.1.0.zip` + `release/ir-capture-source-v0.1.0.zip` | `https://addons.mozilla.org/developers/addon/submit/distribution` | Free (`$0`) |

---

## Promotional Images

All required store graphics are pre-rendered in `store-assets/` and `icons/` (screenshots and promo tiles are 24-bit RGB PNGs without alpha channels, matching Chrome Web Store's strict image check):

| Asset Slot | Dimensions | File Path |
| :--- | :--- | :--- |
| Screenshot 1 (Batch tabs & priority spread) | `1280 x 800` (24-bit RGB PNG) | `store-assets/screenshot-1-batch-tabs-1280x800.png` |
| Screenshot 2 (Extracts & lecture timestamps) | `1280 x 800` (24-bit RGB PNG) | `store-assets/screenshot-2-extracts-media-1280x800.png` |
| Small Promo Tile | `440 x 280` (24-bit RGB PNG) | `store-assets/promo-tile-440x280.png` |
| Store Icon | `128 x 128` (RGBA PNG) | `icons/icon-128.png` |

---

## Listing Fields & URLs

| Field | Value to Paste |
| :--- | :--- |
| **Extension Name** | `IR Capture for Obsidian` |
| **Short Summary (<= 132 chars)** | `Batch open tabs with spread priorities, clip web extracts or clozes, and save media timestamps for Obsidian Incremental Reading.` |
| **Category** | `Productivity` / `Workflow & Planning` |
| **Homepage & Support URL** | `https://github.com/RecursiveFunctions/obsidian-ir-capture` |
| **Privacy Policy URL** | `https://github.com/RecursiveFunctions/obsidian-ir-capture/blob/main/PRIVACY.md` |

### Full Store Description

```text
Turn browser tab overload, web articles, and long video lectures into a structured Incremental Reading queue in Obsidian.

Built as the companion clipper for Incremental Reading for Obsidian, IR Capture is designed for researchers, students, and lifelong learners who read across dozens of papers, essays, and recorded talks at once:

- Triage 30 open tabs in one pass: Check the tabs worth reading, pick a priority spread (such as 15% for urgent papers down to 55% for weekend essays), assign a Concept Group, and stagger full article Markdown across your queue so a batch import never buries today's flashcards.
- Extract and cloze while you read (Alt+Shift+X): Highlight the paragraph or claim that matters to attach a formatted Markdown extract or cloze deletion directly under that article's parent topic in Obsidian, automatically inheriting author, publication date, and source URL.
- Incrementally review lectures and podcasts (Alt+Shift+M): Bookmark playable start/stop timestamp segments from long talks (along with any highlighted transcript lines) that open at that exact moment when they come due in Review.
- Capture without breaking flow: Connect your vault folder once to queue tabs, extracts, and timestamps quietly in the background even when Obsidian is closed, with automatic import as soon as you switch back.

Note: Captures are saved directly to your local Obsidian vault on your device (with an obsidian:// URI fallback); no accounts or external servers are used.
```

---

## Permission Justifications (Chrome Web Store & Edge Privacy Tab)

| Prompt | Justification to Paste |
| :--- | :--- |
| **Single purpose** | `Clips user-selected browser tabs, highlighted passages, and media playback timestamps into the user's local Obsidian Incremental Reading queue.` |
| **`activeTab`** | `Reads the highlighted selection, article body, or current video timestamp from the active tab when the user clicks Extract, Cloze, Timestamp, or presses Alt+Shift+X / Alt+Shift+M.` |
| **`tabs`** | `Lists open http/https tabs inside the popup when opened by the user so they can check which research tabs to batch-import with spread priorities.` |
| **`scripting`** | `Runs the bundled local HTML-to-Markdown extractor (content-inject.js) on user action to convert selected passages or checked tabs into clean Markdown.` |
| **`storage`** | `Stores the user's optional default Obsidian vault name and Concept Group locally in chrome.storage.local.` |
| **Host permissions (`optional_host_permissions`)** | `Requested at runtime only when the user checks multiple background tabs in the popup so article Markdown can be extracted across non-active tabs in one batch.` |
| **Remote code** | Select **No, I am not using Remote code.** |
| **Data collection** | Leave **all** data collection boxes unchecked (zero user data leaves the device) and check the policy compliance certifications. |

---

## Firefox AMO Source Code Upload

> [!NOTE]
> **Why AMO asks for a source archive**
> Mozilla requires readable TypeScript sources whenever an add-on bundles `.ts` files with `esbuild`.

When AMO asks *"Do you need to provide source code?"*, choose **Yes**, upload `release/ir-capture-source-v0.1.0.zip`, and paste:

```text
TypeScript sources bundled with esbuild (unminified).
Environment: Linux / macOS / Windows, Node.js 22 LTS, npm 10+, zip CLI.
Exact build command from source root:
  npm ci && npm run test:ci
Output: release/ir-capture-firefox-v0.1.0.zip (matches uploaded add-on). See BUILD.md.
```
