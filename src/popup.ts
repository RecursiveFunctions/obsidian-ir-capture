import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  inboxFilename,
  normalizeCaptureUrl,
  spreadTabBatchPriorities,
  type IrInboxEnvelopeV1,
  type TabBatchCandidate,
} from "./protocol";

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
}

let inboxDirHandle: FileSystemDirectoryHandle | null = null;

async function deliverEnvelope(
  env: IrInboxEnvelopeV1,
  vaultName: string,
  statusEl: HTMLElement,
  summaryLabel: string,
): Promise<void> {
  if (inboxDirHandle) {
    try {
      const fh = await inboxDirHandle.getFileHandle(inboxFilename(env), { create: true });
      const writable = await fh.createWritable();
      await writable.write(JSON.stringify(env, null, 2));
      await writable.close();
      statusEl.textContent = `Wrote ${summaryLabel} to ${inboxDirHandle.name}/${inboxFilename(env)}.`;
      return;
    } catch {
      // Directory handle permission expired or folder moved: degrade gracefully
      // to the obsidian://ir-capture URI fallback instead of failing.
      inboxDirHandle = null;
    }
  }
  const uri = buildObsidianCaptureUri(vaultName, env);
  if (!uri) {
    statusEl.textContent = "Payload is larger than 30 KB; pick your .ir/inbox folder first.";
    return;
  }
  try {
    await chrome.tabs.create({ url: uri });
    statusEl.textContent = `Sent ${summaryLabel} via obsidian://ir-capture.`;
  } catch {
    statusEl.textContent = "Could not launch obsidian://ir-capture link.";
  }
}

async function inspectActiveTab(): Promise<{
  url: string;
  title: string;
  selection: string;
  currentSec: number | null;
} | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return null;
  const cleanUrl = normalizeCaptureUrl(tab.url);
  if (!cleanUrl) return null;
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const selection = window.getSelection()?.toString().trim() ?? "";
        const media = document.querySelector<HTMLMediaElement>("video, audio");
        const currentSec =
          media && Number.isFinite(media.currentTime) ? Math.floor(media.currentTime) : null;
        return {
          title: document.title || window.location.href,
          selection,
          currentSec,
        };
      },
    });
    if (!result) return null;
    return {
      url: cleanUrl,
      title: result.title,
      selection: result.selection,
      currentSec: result.currentSec,
    };
  } catch {
    return null;
  }
}

async function renderOpenTabs(): Promise<void> {
  const listEl = document.getElementById("tab-list");
  if (!listEl) return;
  const tabs = await chrome.tabs.query({ currentWindow: true });
  listEl.textContent = "";

  for (const tab of tabs) {
    if (!tab.url || (!tab.url.startsWith("http://") && !tab.url.startsWith("https://"))) {
      continue;
    }
    const row = document.createElement("label");
    row.className = "tab-row";
    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = Boolean(tab.active);
    chk.dataset.url = tab.url;
    chk.dataset.title = tab.title || tab.url;
    if (tab.id !== undefined) chk.dataset.tabId = String(tab.id);
    const span = document.createElement("span");
    span.textContent = tab.title || tab.url;
    row.append(chk, span);
    listEl.appendChild(row);
  }
}

async function collectSelectedCandidates(): Promise<TabBatchCandidate[]> {
  const checks = Array.from(
    document.querySelectorAll<HTMLInputElement>("#tab-list input[type='checkbox']:checked"),
  );
  return checks.map((c) => ({
    url: c.dataset.url ?? "",
    title: c.dataset.title ?? "",
  }));
}

async function initPopup(): Promise<void> {
  await renderOpenTabs();

  const statusEl = document.getElementById("status")!;
  const minIn = document.getElementById("prio-min") as HTMLInputElement;
  const maxIn = document.getElementById("prio-max") as HTMLInputElement;
  const conceptIn = document.getElementById("concept") as HTMLInputElement;
  const vaultIn = document.getElementById("vault-name") as HTMLInputElement;

  const saved = await chrome.storage.local.get(["vaultName", "concept"]);
  if (typeof saved.vaultName === "string") vaultIn.value = saved.vaultName;
  if (typeof saved.concept === "string") conceptIn.value = saved.concept;

  document.getElementById("select-all")?.addEventListener("click", () => {
    for (const c of document.querySelectorAll<HTMLInputElement>("#tab-list input[type='checkbox']")) {
      c.checked = true;
    }
  });

  document.getElementById("pick-folder")?.addEventListener("click", async () => {
    const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
    if (!picker) {
      statusEl.textContent = "This browser does not expose directory access; using URI fallback.";
      return;
    }
    try {
      inboxDirHandle = await picker({ mode: "readwrite" });
      statusEl.textContent = `Connected drop folder: ${inboxDirHandle.name}`;
    } catch {
      statusEl.textContent = "Folder selection cancelled.";
    }
  });

  const handleSelectionCapture = async (kind: "extract" | "cloze") => {
    const snap = await inspectActiveTab();
    if (!snap || !snap.selection) {
      statusEl.textContent = "Highlight text on the active page first.";
      return;
    }
    const env = buildInboxEnvelope([
      {
        kind,
        parentUrl: snap.url,
        parentTitle: snap.title,
        selectionMarkdown: snap.selection,
        priority: Number(minIn.value) || 20,
        ...(conceptIn.value.trim() ? { concept: conceptIn.value.trim() } : {}),
        reference: { title: snap.title, link: snap.url },
      },
    ]);
    await deliverEnvelope(env, vaultIn.value, statusEl, `1 ${kind}`);
  };

  document.getElementById("capture-extract")?.addEventListener("click", () => {
    void handleSelectionCapture("extract");
  });

  document.getElementById("capture-cloze")?.addEventListener("click", () => {
    void handleSelectionCapture("cloze");
  });

  document.getElementById("capture-media")?.addEventListener("click", async () => {
    const snap = await inspectActiveTab();
    if (!snap || snap.currentSec === null) {
      statusEl.textContent = "No active video or audio element found on this tab.";
      return;
    }
    const startSec = Math.max(0, snap.currentSec - 15);
    const stopSec = snap.currentSec + 15;
    const env = buildInboxEnvelope([
      {
        kind: "media-clip",
        url: snap.url,
        title: snap.title,
        startSec,
        stopSec,
        ...(snap.selection ? { transcript: snap.selection } : {}),
        priority: Number(minIn.value) || 20,
        ...(conceptIn.value.trim() ? { concept: conceptIn.value.trim() } : {}),
        reference: { title: snap.title, link: snap.url },
      },
    ]);
    await deliverEnvelope(env, vaultIn.value, statusEl, "media clip");
  });

  document.getElementById("send-batch")?.addEventListener("click", async () => {
    await chrome.storage.local.set({
      vaultName: vaultIn.value.trim(),
      concept: conceptIn.value.trim(),
    });
    const candidates = await collectSelectedCandidates();
    const items = spreadTabBatchPriorities(candidates, {
      minPriority: Number(minIn.value) || 15,
      maxPriority: Number(maxIn.value) || 60,
      concept: conceptIn.value.trim() || undefined,
    });
    if (items.length === 0) {
      statusEl.textContent = "Pick at least one http/https tab.";
      return;
    }
    const env = buildInboxEnvelope(items);
    await deliverEnvelope(env, vaultIn.value, statusEl, `${items.length} tab(s)`);
  });
}

void initPopup();
