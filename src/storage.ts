import { inboxFilename, type IrInboxEnvelopeV1 } from "./protocol";

export interface WritableFileStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileHandleLike {
  createWritable(): Promise<WritableFileStreamLike>;
}

export interface DirectoryHandleLike {
  readonly name: string;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<DirectoryHandleLike>;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<FileHandleLike>;
  queryPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
}

const IDB_NAME = "obsidian-ir-capture-db";
const IDB_VERSION = 1;
const IDB_STORE = "handles";
const VAULT_DIR_KEY = "vaultDir";

function openHandlesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

export async function saveVaultDirectoryHandle(handle: DirectoryHandleLike): Promise<void> {
  const db = await openHandlesDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(handle, VAULT_DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
    });
  } finally {
    db.close();
  }
}

export async function loadVaultDirectoryHandle(): Promise<DirectoryHandleLike | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openHandlesDb();
  try {
    return await new Promise<DirectoryHandleLike | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(VAULT_DIR_KEY);
      req.onsuccess = () => resolve((req.result as DirectoryHandleLike | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}

export async function ensureReadWritePermission(
  handle: DirectoryHandleLike,
  allowPrompt: boolean,
): Promise<boolean> {
  if (typeof handle.queryPermission === "function") {
    const current = await handle.queryPermission({ mode: "readwrite" });
    if (current === "granted") return true;
    if (!allowPrompt || typeof handle.requestPermission !== "function") {
      return false;
    }
    const requested = await handle.requestPermission({ mode: "readwrite" });
    return requested === "granted";
  }
  return true;
}

/**
 * Resolves `<vault>/.ir/inbox` whether the user selected their top-level vault
 * folder (recommended, since Chromium hides `.ir` dot-directories in OS file
 * pickers), `.ir`, or `inbox` directly.
 */
export async function resolveInboxDirectoryHandle(
  pickedDir: DirectoryHandleLike,
): Promise<{ inboxDir: DirectoryHandleLike; inferredVaultName?: string }> {
  if (pickedDir.name === "inbox") {
    return { inboxDir: pickedDir };
  }
  if (pickedDir.name === ".ir") {
    const inboxDir = await pickedDir.getDirectoryHandle("inbox", { create: true });
    return { inboxDir };
  }
  const irDir = await pickedDir.getDirectoryHandle(".ir", { create: true });
  const inboxDir = await irDir.getDirectoryHandle("inbox", { create: true });
  return {
    inboxDir,
    inferredVaultName: pickedDir.name,
  };
}

export async function writeEnvelopeToVaultHandle(
  vaultOrInboxHandle: DirectoryHandleLike,
  envelope: IrInboxEnvelopeV1,
): Promise<{ filename: string; inferredVaultName?: string }> {
  const { inboxDir, inferredVaultName } = await resolveInboxDirectoryHandle(vaultOrInboxHandle);
  const filename = inboxFilename(envelope);
  const fh = await inboxDir.getFileHandle(filename, { create: true });
  const writable = await fh.createWritable();
  await writable.write(JSON.stringify(envelope, null, 2));
  await writable.close();
  return { filename, inferredVaultName };
}

/**
 * Triggers an `obsidian://ir-capture?...` protocol link via a temporary hidden
 * anchor inside the active page so the current tab is neither navigated away
 * nor left with an orphaned blank tab; falls back to `chrome.tabs.create`.
 */
export async function launchObsidianUri(uri: string, activeTabId?: number): Promise<void> {
  if (activeTabId !== undefined) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        args: [uri],
        func: (targetUri: string) => {
          const a = document.createElement("a");
          a.href = targetUri;
          a.style.display = "none";
          (document.body ?? document.documentElement).appendChild(a);
          a.click();
          a.remove();
        },
      });
      return;
    } catch {
      // Restricted page (e.g. PDF viewer); fall through to tabs.create.
    }
  }
  await chrome.tabs.create({ url: uri });
}
