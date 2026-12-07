import type { PageSnapshot } from "./content";
import {
  buildInboxEnvelope,
  buildObsidianCaptureUri,
  normalizeCaptureUrl,
  spreadTabBatchPriorities,
  type IrInboxEnvelopeV1,
  type TabBatchCandidate,
} from "./protocol";
import {
  ensureReadWritePermission,
  launchObsidianUri,
  loadVaultDirectoryHandle,
  resolveInboxDirectoryHandle,
  saveVaultDirectoryHandle,
  writeEnvelopeToVaultHandle,
  type DirectoryHandleLike,
} from "./storage";

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: "read" | "readwrite" }) => Promise<DirectoryHandleLike>;
}

let vaultDirHandle: DirectoryHandleLike | null = null;

async function deliverEnvelope(
  env: IrInboxEnvelopeV1,
  vaultName: string,
  statusEl: HTMLElement,
  summaryLabel: string,
  activeTabId?: number,
): Promise<void> {
  if (!vaultDirHandle) {
    vaultDirHandle = await loadVaultDirectoryHandle().catch(() => null);
  }
  if (vaultDirHandle) {
    try {
      const granted = await ensureReadWritePermission(vaultDirHandle, true);
      if (granted) {
        const { filename } = await writeEnvelopeToVaultHandle(vaultDirHandle, env);
        statusEl.textContent = `Wrote ${summaryLabel} to .ir/inbox/${filename}.`;
        return;
      }
    } catch {
      // Directory moved or permission revoked; fall through to obsidian:// URI.
      vaultDirHandle = null;
    }
  }
  const uri = buildObsidianCaptureUri(vaultName, env);
  if (!uri) {
    statusEl.textContent =
      "Payload exceeds 30 KB URI limit; click Connect vault once to write full articles to .ir/inbox.";
    return;
  }
  try {
    await launchObsidianUri(uri, activeTabId);
    statusEl.textContent = `Sent ${summaryLabel} via obsidian://ir-capture.`;
  } catch {
    statusEl.textContent = "Could not launch obsidian://ir-capture link.";
  }
}

async function inspectTabSnapshot(
  tabId: number,
  rawUrl: string,
): Promise<(PageSnapshot & { cleanUrl: string }) | null> {
  const cleanUrl = normalizeCaptureUrl(rawUrl);
  if (!cleanUrl) return null;
  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId },
      files: ["content-inject.js"],
    });
    const result = injected[0]?.result as PageSnapshot | undefined;
    if (!result) return null;
    return {
      ...result,
      cleanUrl,
    };
  } catch {
    return null;
  }
}

async function inspectActiveTab(): Promise<{
  tabId: number;
  snap: PageSnapshot & { cleanUrl: string };
} | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return null;
  const snap = await inspectTabSnapshot(tab.id, tab.url);
  if (!snap) return null;
  return { tabId: tab.id, snap };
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
  return Promise.all(
    checks.map(async (c) => {
      const url = c.dataset.url ?? "";
      const fallbackTitle = c.dataset.title ?? url;
      const tabId = c.dataset.tabId !== undefined ? Number(c.dataset.tabId) : NaN;
      if (Number.isInteger(tabId) && tabId >= 0) {
        const snap = await inspectTabSnapshot(tabId, url);
        if (snap) {
          return {
            url: snap.cleanUrl,
            title: snap.title || fallbackTitle,
            markdown: snap.markdown,
            author: snap.author,
            published: snap.published,
          };
        }
      }
      return {
        url,
        title: fallbackTitle,
      };
    }),
  );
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

  vaultDirHandle = await loadVaultDirectoryHandle().catch(() => null);
  if (vaultDirHandle) {
    const ready = await ensureReadWritePermission(vaultDirHandle, false).catch(() => false);
    statusEl.textContent = ready
      ? `Connected vault: ${vaultDirHandle.name} (.ir/inbox ready)`
      : `Saved vault: ${vaultDirHandle.name} (will re-authorize on next capture)`;
  }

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
      const picked = await picker({ mode: "readwrite" });
      const { inferredVaultName } = await resolveInboxDirectoryHandle(picked);
      vaultDirHandle = picked;
      await saveVaultDirectoryHandle(picked);
      if (inferredVaultName && !vaultIn.value.trim()) {
        vaultIn.value = inferredVaultName;
        await chrome.storage.local.set({ vaultName: inferredVaultName });
      }
      statusEl.textContent = `Connected vault: ${picked.name} (.ir/inbox ready)`;
    } catch {
      statusEl.textContent = "Vault folder selection cancelled.";
    }
  });

  const handleSelectionCapture = async (kind: "extract" | "cloze") => {
    const active = await inspectActiveTab();
    const selMd = active?.snap.selectionMarkdown || active?.snap.selection || "";
    if (!active || !selMd) {
      statusEl.textContent = "Highlight text on the active page first.";
      return;
    }
    const { snap, tabId } = active;
    const env = buildInboxEnvelope([
      {
        kind,
        parentUrl: snap.cleanUrl,
        parentTitle: snap.title,
        selectionMarkdown: selMd,
        priority: Number(minIn.value) || 20,
        ...(conceptIn.value.trim() ? { concept: conceptIn.value.trim() } : {}),
        reference: {
          title: snap.title,
          ...(snap.author ? { author: snap.author } : {}),
          ...(snap.published ? { date: snap.published } : {}),
          link: snap.cleanUrl,
        },
      },
    ]);
    await deliverEnvelope(env, vaultIn.value, statusEl, `1 ${kind}`, tabId);
  };

  document.getElementById("capture-extract")?.addEventListener("click", () => {
    void handleSelectionCapture("extract");
  });

  document.getElementById("capture-cloze")?.addEventListener("click", () => {
    void handleSelectionCapture("cloze");
  });

  document.getElementById("capture-media")?.addEventListener("click", async () => {
    const active = await inspectActiveTab();
    if (!active || active.snap.mediaCurrentSec === undefined) {
      statusEl.textContent = "No active video or audio element found on this tab.";
      return;
    }
    const { snap, tabId } = active;
    const startSec = Math.max(0, snap.mediaCurrentSec! - 15);
    const stopSec = snap.mediaCurrentSec! + 15;
    const transcript = snap.selectionMarkdown || snap.selection;
    const env = buildInboxEnvelope([
      {
        kind: "media-clip",
        url: snap.cleanUrl,
        title: snap.title,
        startSec,
        stopSec,
        ...(transcript ? { transcript } : {}),
        priority: Number(minIn.value) || 20,
        ...(conceptIn.value.trim() ? { concept: conceptIn.value.trim() } : {}),
        reference: {
          title: snap.title,
          ...(snap.author ? { author: snap.author } : {}),
          ...(snap.published ? { date: snap.published } : {}),
          link: snap.cleanUrl,
        },
      },
    ]);
    await deliverEnvelope(env, vaultIn.value, statusEl, "media clip", tabId);
  });

  document.getElementById("send-batch")?.addEventListener("click", async () => {
    await chrome.storage.local.set({
      vaultName: vaultIn.value.trim(),
      concept: conceptIn.value.trim(),
    });
    const checkedBoxes = Array.from(
      document.querySelectorAll<HTMLInputElement>("#tab-list input[type='checkbox']:checked"),
    );
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const hasBackgroundTabs = checkedBoxes.some(
      (c) => c.dataset.tabId !== undefined && Number(c.dataset.tabId) !== activeTab?.id,
    );
    if (hasBackgroundTabs && typeof chrome.permissions?.contains === "function") {
      try {
        const origins = ["http://*/*", "https://*/*"];
        const hasAllSites = await chrome.permissions.contains({ origins });
        if (!hasAllSites && typeof chrome.permissions.request === "function") {
          await chrome.permissions.request({ origins });
        }
      } catch {
        // If declined or unsupported, background tabs still queue cleanly as URL + title topics.
      }
    }
    statusEl.textContent = "Extracting selected tabs...";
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
    await deliverEnvelope(env, vaultIn.value, statusEl, `${items.length} tab(s)`, activeTab?.id);
  });
}

void initPopup();
