# Privacy Policy for IR Capture for Obsidian

Last updated: December 6, 2026

## Summary

IR Capture for Obsidian runs completely on your own device. It makes zero network requests to developer servers, analytics providers, or third-party services.

## Data Access and Local Storage

1. **Page content and open tabs (`activeTab`, `tabs`, `scripting`, and optional `http`/`https` access)**
   Page titles, canonical URLs, highlighted text selections, article Markdown, citation metadata (author and publication date), and active media playback timestamps are read locally inside your browser only when you click a button in the extension popup or press an extension keyboard shortcut (`Alt+Shift+X` or `Alt+Shift+M`).

2. **Local settings and vault folder access (`storage` and IndexedDB)**
   Your optional default Concept Group name and Obsidian vault name are saved in `chrome.storage.local` on your device. If you connect a local Obsidian vault directory in Chromium-based browsers, the directory handle is stored locally in your browser's IndexedDB so captures can write plain JSON files into `<vault>/.ir/inbox/`.

3. **Zero remote transmission**
   Captured content is transferred strictly to your local Obsidian vault on the same machine, either by writing a local JSON file into `<vault>/.ir/inbox/` or by opening a local `obsidian://ir-capture` protocol link. No browsing history, page content, identifiers, or telemetry ever leave your device.

## Third-Party Sharing and Sale of Data

We do not collect, transmit, store, share, or sell any user data. We do not use analytics, crash reporters, advertising SDKs, or remote code.

## Contact

Questions or security reports can be opened at:
https://github.com/RecursiveFunctions/obsidian-ir-capture/issues
