# IR Capture for Obsidian

Companion browser extension for [Obsidian Incremental Reading](https://github.com/RecursiveFunctions/obsidian-incremental-reading).

## Do you actually need this?

If you just want to save a single article as a Markdown note and read it later in your queue, Obsidian's official Web Clipper already handles that well. Import [`templates/obsidian-web-clipper-ir-topic.json`](templates/obsidian-web-clipper-ir-topic.json) into Obsidian Web Clipper and you are done.

This extension is for the stuff a generic page clipper doesn't know how to do because it has no idea how an incremental reading queue or extract tree works:

1. Clearing out 20 or 30 open research tabs at once without dumping all of them onto the same priority number. You check the tabs worth keeping, pick a priority band (say 15% to 55%), optionally tag a Concept Group, and send the batch in one click so they enter your queue staggered.
2. Pulling extracts or clozes while reading in the browser (`Alt+Shift+X`). If that URL is already in your vault, new selections attach as child extracts under the existing topic instead of creating a duplicate note.
3. Grabbing timestamped clips (`Alt+Shift+M`) while watching a lecture or listening to audio in the browser so `{ url, start, stop }` lands in your `.ir/` queue as a playable media extract.
4. Saving page figures locally into your vault from the browser cache, since the Obsidian plugin itself ships with zero network code and never fetches remote URLs.

## How it talks to Obsidian

Most Obsidian browser tools either fire `obsidian://` links or talk to a localhost HTTP server plugin. Both have annoying failure modes: custom `obsidian://` URLs choke around 32 KB and yank window focus away from your browser on every clip, and running a local REST server means opening a port and installing a second plugin.

IR Capture writes JSON bundles straight into your vault's `.ir/inbox/` folder through the browser's File System Access API. You pick that folder once, and clips land quietly on disk even if Obsidian isn't open yet. For browsers that don't expose directory access (like Firefox), small clips fall back to `obsidian://ir-capture`.

The payload format is documented in [`docs/PROTOCOL.md`](docs/PROTOCOL.md).

## Status

Early `0.1.0` scaffold. The Manifest V3 popup, tab batching with priority spread, URL cleanup, keyboard shortcuts (`Alt+Shift+X` and `Alt+Shift+M`), `.ir/inbox/` writer, and `obsidian://ir-capture` fallback build and pass tests today. Full HTML-to-Markdown article extraction, local figure bundling, and the matching `.ir/inbox/` watcher inside `obsidian-incremental-reading` are next up.

## Building from source

```bash
npm install
npm test
npm run build
```

That writes an unpacked Manifest V3 extension into `dist/`. In Chrome or Brave, open `chrome://extensions`, turn on Developer mode, click Load unpacked, and point it at `dist/`.

## License

[MIT](LICENSE).
