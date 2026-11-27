import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  inboxFilename,
  spreadTabBatchPriorities,
  type TabBatchCandidate,
} from "./protocol";

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
}

let inboxDirHandle: FileSystemDirectoryHandle | null = null;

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
    if (inboxDirHandle) {
      const fh = await inboxDirHandle.getFileHandle(inboxFilename(env), { create: true });
      const writable = await fh.createWritable();
      await writable.write(JSON.stringify(env, null, 2));
      await writable.close();
      statusEl.textContent = `Wrote ${items.length} tab(s) to ${inboxDirHandle.name}/${inboxFilename(env)}.`;
      return;
    }
    const uri = buildObsidianCaptureUri(vaultIn.value, env);
    if (!uri) {
      statusEl.textContent = "Batch is larger than 30 KB; pick your .ir/inbox folder first.";
      return;
    }
    await chrome.tabs.create({ url: uri });
    statusEl.textContent = `Sent ${items.length} tab(s) via obsidian://ir-capture.`;
  });
}

void initPopup();
