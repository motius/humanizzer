import { runHumanizerPipeline, UNICODE_CATEGORIES, AI_SIGN_CATEGORIES } from "./engine/humanizer.js";
import { analyzeUnicode } from "./engine/unicode-cleaner.js";
import { analyzeAISigns } from "./engine/ai-signs.js";
import { parseAnyFile, buildDownloadFilename } from "./engine/file-parser.js";
import { TypewriterController, formatDuration } from "./engine/typewriter.js";

export const CREATOR_NAME = "Motius";
export const BUY_ME_SODA_URL = "https://buymesoda.com/lllcuDCr25N1a1peiKOCl22Oaf13";

const $ = (id) => document.getElementById(id);

const el = {
  inputText: $("inputText"),
  dropZone: $("dropZone"),
  fileInput: $("fileInput"),
  fileBadge: $("fileBadge"),
  fileQueue: $("fileQueue"),
  installAppBtn: $("installAppBtn"),
  installCardBtn: $("installCardBtn"),
  installHint: $("installHint"),
  pasteBtn: $("pasteBtn"),
  sampleBtn: $("sampleBtn"),
  clearBtn: $("clearBtn"),
  inputMeta: $("inputMeta"),
  toneSelect: $("toneSelect"),
  emDashSelect: $("emDashSelect"),
  speedSelect: $("speedSelect"),
  customMinutesBox: $("customMinutesBox"),
  customMinutes: $("customMinutes"),
  customMinutesLabel: $("customMinutesLabel"),
  humanizeBtn: $("humanizeBtn"),
  statusMsg: $("statusMsg"),
  resultsSection: $("resultsSection"),
  scoreBefore: $("scoreBefore"),
  scoreAfter: $("scoreAfter"),
  scoreBar: $("scoreBar"),
  statsChips: $("statsChips"),
  alertsBox: $("alertsBox"),
  inspectorView: $("inspectorView"),
  autoScrollCheck: $("autoScrollCheck"),
  typingProgressText: $("typingProgressText"),
  typingEtaText: $("typingEtaText"),
  typingProgressBar: $("typingProgressBar"),
  pauseResumeBtn: $("pauseResumeBtn"),
  skipBtn: $("skipBtn"),
  retypeBtn: $("retypeBtn"),
  copyOutputBtn: $("copyOutputBtn"),
  downloadBtn: $("downloadBtn"),
  shareBtn: $("shareBtn"),
  typedOutput: $("typedOutput"),
  typedText: $("typedText"),
  typingCaret: $("typingCaret"),
  themeToggle: $("theme-toggle")
};

let loadedFilename = "";
let lastHumanizedText = "";
let statusTimer = 0;
let batchFiles = [];
let activeBatchIndex = -1;
let showAllMarks = false;
let deferredInstallPrompt = null;

const SHORT_UNICODE = {
  0x200B: "ZWSP", 0x200C: "ZWNJ", 0x200D: "ZWJ", 0x2060: "WJ",
  0xFEFF: "BOM", 0x00AD: "SHY", 0x180E: "MVS",
  0x200E: "LRM", 0x200F: "RLM", 0x061C: "ALM",
  0x00A0: "NBSP", 0x202F: "NNBSP", 0x1680: "OGSP",
  0x205F: "MMSP", 0x3000: "IDSP", 0x2800: "BRAILLE",
  0x3164: "HF", 0xFFA0: "HWHF", 0x115F: "HCF", 0x1160: "HJF"
};

const esc = (s) =>
  s.replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function setStatus(message, isError = false) {
  clearTimeout(statusTimer);
  el.statusMsg.textContent = message;
  el.statusMsg.classList.toggle("is-error", isError);
  if (message) {
    statusTimer = setTimeout(() => {
      el.statusMsg.textContent = "";
      el.statusMsg.classList.remove("is-error");
    }, 4500);
  }
}

function updateInputMeta() {
  const text = el.inputText.value;
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const chars = Array.from(text).length;
  el.inputMeta.textContent = `${words.toLocaleString()} words · ${chars.toLocaleString()} chars`;
  const hasContent = text.length > 0;
  el.clearBtn.disabled = !hasContent;
  el.humanizeBtn.disabled = !hasContent;
}

function getOptions() {
  const checks = {};
  for (const box of document.querySelectorAll("[data-opt]")) {
    checks[box.dataset.opt] = box.checked;
  }
  return {
    unicode: {
      invisible: checks.unicode,
      bidi: checks.unicode,
      tags: checks.unicode,
      variation: checks.unicode,
      confusables: checks.unicode,
      spaces: checks.typography,
      typography: checks.typography,
      emDash: el.emDashSelect.value
    },
    humanize: {
      tone: el.toneSelect.value,
      stripChatbotFraming: checks.chatbot,
      cleanMarkupAndUrls: checks.markup,
      simplifyVocabulary: checks.vocabulary,
      fixCopulaAvoidance: checks.copula,
      toneDownPuffery: checks.puffery,
      trimSuperficialClauses: checks.superficial,
      flattenParallelisms: checks.parallelism,
      cleanHedgingAndSummaries: checks.hedging,
      softenWeaselPhrases: true
    },
    typing: {
      mode: el.speedSelect.value,
      targetMinutes: Number(el.customMinutes.value) || 10
    }
  };
}

function renderStatsChips(unicodeAnalysis, unicodeStats, aiSignsBefore, proseChanges) {
  const chips = [];
  for (const [key, meta] of Object.entries(UNICODE_CATEGORIES)) {
    const active = unicodeAnalysis.counts[key].found - unicodeAnalysis.counts[key].exempt;
    if (active > 0) {
      chips.push(`<span class="chip ${meta.color}"><strong>${active}</strong> ${meta.label.toLowerCase()}</span>`);
    }
  }
  for (const [key, meta] of Object.entries(AI_SIGN_CATEGORIES)) {
    const count = aiSignsBefore.counts[key] || 0;
    if (count > 0) {
      chips.push(`<span class="chip ${meta.color}"><strong>${count}</strong> ${meta.label.toLowerCase()}</span>`);
    }
  }
  if (!chips.length) {
    chips.push('<span class="chip green"><strong>0</strong> AI tells or hidden characters found</span>');
  } else {
    chips.push(
      `<span class="chip"><strong>${unicodeStats.removed + unicodeStats.replaced}</strong> char fixes · <strong>${proseChanges}</strong> prose edits</span>`
    );
  }
  el.statsChips.innerHTML = chips.join("");
}

function shortUnicodeLabel(f) {
  if (SHORT_UNICODE[f.cp]) return SHORT_UNICODE[f.cp];
  if (f.category === "tags") return "TAG";
  if (f.category === "variation") return "VS";
  if (f.category === "bidi") return "BIDI";
  if (f.category === "spaces") return "SP";
  return f.code;
}

/**
 * Render both Unicode anomalies and WP:AISIGNS prose markers cleanly on the raw input.
 */
function renderCombinedInspector(rawText) {
  const uAnalysis = analyzeUnicode(rawText);
  const aiAnalysis = analyzeAISigns(rawText);

  const MARK_CAP = showAllMarks ? Infinity : 8000;
  const uMarks = uAnalysis.findings.slice(0, MARK_CAP).map((f) => ({
    kind: "unicode",
    index: f.index,
    length: f.length,
    data: f
  }));

  const aiMarks = aiAnalysis.findings.slice(0, MARK_CAP).map((f) => ({
    kind: "ai",
    index: f.index,
    length: f.length,
    data: f
  }));

  // Merge non-overlapping marks (Unicode marks take precedence inside overlapping spans)
  const merged = [];
  for (const um of uMarks) merged.push(um);
  for (const am of aiMarks) {
    const amEnd = am.index + am.length;
    const collides = uMarks.some((um) => {
      const umEnd = um.index + um.length;
      return am.index < umEnd && amEnd > um.index;
    });
    if (!collides) merged.push(am);
  }

  merged.sort((a, b) => a.index - b.index);

  let html = "";
  let cursor = 0;
  for (const m of merged) {
    if (m.index < cursor) continue;
    html += esc(rawText.slice(cursor, m.index));

    if (m.kind === "unicode") {
      const f = m.data;
      const color = UNICODE_CATEGORIES[f.category]?.color || "amber";
      const tip = esc(`${f.code} ${f.name}${f.note ? " · " + f.note : ""}`);
      if (f.category === "typography" || f.category === "confusables") {
        html += `<span class="hl ${color}" title="${tip}" aria-label="${tip}" tabindex="0">${esc(f.char)}</span>`;
      } else {
        html += `<span class="badge ${f.exempt ? "exempt" : color}" title="${tip}" aria-label="${tip}" tabindex="0">${f.exempt ? "\u2713 " : ""}${shortUnicodeLabel(f)}</span>`;
      }
    } else {
      const f = m.data;
      const color = AI_SIGN_CATEGORIES[f.category]?.color || "amber";
      const tip = esc(`[${f.ref}] ${f.note}`);
      html += `<span class="hl ${color}" title="${tip}" aria-label="${tip}" tabindex="0">${esc(rawText.slice(m.index, m.index + m.length))}</span>`;
    }

    cursor = m.index + m.length;
  }
  html += esc(rawText.slice(cursor));
  const totalFound = uAnalysis.findings.length + aiAnalysis.findings.length;
  if (!showAllMarks && (uAnalysis.findings.length > MARK_CAP || aiAnalysis.findings.length > MARK_CAP)) {
    html += `<div style="margin-top:12px"><button id="showAllMarksBtn" class="btn btn-ghost" type="button">Render all ${totalFound.toLocaleString()} inspector marks</button></div>`;
  }
  el.inspectorView.innerHTML = html || '<span style="color:var(--ink-mute)">Nothing to inspect.</span>';
  const showAllBtn = document.getElementById("showAllMarksBtn");
  if (showAllBtn) {
    showAllBtn.addEventListener("click", () => {
      showAllMarks = true;
      renderCombinedInspector(rawText);
    });
  }
}

function syncTypingUi(rendered, snap) {
  el.typedText.textContent = rendered;

  const isTyping = snap.state === "typing";
  const isPaused = snap.state === "paused";
  const isDone = snap.state === "done";

  el.typingCaret.classList.toggle("is-hidden", !isTyping);
  el.pauseResumeBtn.textContent = isTyping ? "Pause" : "Resume";
  el.pauseResumeBtn.disabled = isDone || snap.totalWords === 0;
  el.skipBtn.disabled = isDone || snap.totalWords === 0;

  const capNote = snap.autoCapped ? " · Auto-capped < 1 hr" : "";
  el.typingProgressText.textContent =
    `Words: ${snap.wordsTyped.toLocaleString()} / ${snap.totalWords.toLocaleString()} (${snap.percent}%) · ~${snap.effectiveWpm} WPM${capNote}`;
  el.typingEtaText.textContent = isDone
    ? `Completed in ${formatDuration(snap.elapsedMs)}`
    : `Remaining: ${formatDuration(snap.remainingMs)}`;
  el.typingProgressBar.style.width = `${snap.percent}%`;

  if (el.autoScrollCheck.checked && isTyping) {
    el.typedOutput.scrollTop = el.typedOutput.scrollHeight;
  }
}

const typewriter = new TypewriterController({
  onUpdate: syncTypingUi,
  onComplete: (finalText, snap) => {
    syncTypingUi(finalText, snap);
    setStatus(`Done! Typed ${snap.totalWords.toLocaleString()} words in ${formatDuration(snap.elapsedMs)}.`);
  }
});

function runHumanize({ instant = false } = {}) {
  const raw = el.inputText.value;
  if (!raw.trim()) {
    setStatus("Paste text or upload a file first.", true);
    return;
  }

  const opts = getOptions();
  const result = runHumanizerPipeline(raw, opts);
  lastHumanizedText = result.humanizedText;

  el.resultsSection.hidden = false;
  el.scoreBefore.textContent = String(result.aiSignsBefore.score);
  el.scoreAfter.textContent = String(result.aiSignsAfter.score);
  const reductionPct = result.aiSignsBefore.score > 0
    ? Math.max(8, Math.round(((result.aiSignsBefore.score - result.aiSignsAfter.score) / result.aiSignsBefore.score) * 100))
    : 100;
  el.scoreBar.style.width = `${reductionPct}%`;

  renderStatsChips(
    result.unicodeAnalysis,
    result.unicodeStats,
    result.aiSignsBefore,
    result.proseChanges
  );

  const notices = [];
  if (result.unicodeAnalysis.hiddenMessages.length) {
    notices.push(
      `<div class="alert" role="alert"><strong>Hidden Unicode tag payload decoded:</strong> <code>${esc(result.unicodeAnalysis.hiddenMessages.join(" · "))}</code> — stripped from output.</div>`
    );
  }
  el.alertsBox.innerHTML = notices.join("");

  renderCombinedInspector(raw);

  if (instant) {
    typewriter.load(lastHumanizedText, opts.typing);
    typewriter.skipToEnd();
  } else {
    typewriter.start(lastHumanizedText, opts.typing);
    setStatus("Humanized! Typing words one by one...");
  }

  el.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderFileQueue() {
  if (batchFiles.length <= 1) {
    el.fileQueue.hidden = true;
    el.fileQueue.innerHTML = "";
    return;
  }
  el.fileQueue.hidden = false;
  el.fileQueue.innerHTML = batchFiles
    .map((item, idx) =>
      `<button type="button" class="queue-pill${idx === activeBatchIndex ? " is-active" : ""}" data-idx="${idx}">${esc(item.name)}</button>`
    )
    .join("");
  for (const btn of el.fileQueue.querySelectorAll(".queue-pill")) {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.idx);
      selectBatchFile(idx);
    });
  }
}

function selectBatchFile(idx) {
  const item = batchFiles[idx];
  if (!item) return;
  activeBatchIndex = idx;
  loadedFilename = item.name;
  showAllMarks = false;
  el.fileBadge.textContent = `${item.name} (${item.formatLabel})`;
  el.fileBadge.hidden = false;
  el.inputText.value = item.text;
  updateInputMeta();
  renderFileQueue();
  runHumanize();
}

// File loading (any number of files, unlimited size)
async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  try {
    setStatus(`Reading ${files.length} file${files.length > 1 ? "s" : ""}...`);
    const parsedAll = [];
    for (const f of files) {
      parsedAll.push(await parseAnyFile(f));
    }
    batchFiles = parsedAll;
    selectBatchFile(0);
    if (files.length > 1) {
      setStatus(`Loaded ${files.length} files locally with zero limits. Switch tabs above to inspect or download each.`);
    }
  } catch (err) {
    setStatus(err?.message || "Could not read that file.", true);
  }
}

el.fileInput.addEventListener("change", (e) => {
  if (e.target.files?.length) handleFiles(e.target.files);
  el.fileInput.value = "";
});

["dragenter", "dragover"].forEach((evt) => {
  el.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    el.dropZone.classList.add("is-dragover");
  });
});

["dragleave", "drop"].forEach((evt) => {
  el.dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    el.dropZone.classList.remove("is-dragover");
  });
});

el.dropZone.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
});

// Clipboard Paste (cross-browser & mobile friendly)
el.pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      loadedFilename = "";
      el.fileBadge.hidden = true;
      el.inputText.value = text;
      updateInputMeta();
      setStatus("Clipboard pasted. Tap Humanize to begin.");
      return;
    }
    setStatus("Clipboard is empty.");
  } catch {
    el.inputText.focus();
    const isTouch = matchMedia("(pointer: coarse)").matches;
    setStatus(isTouch ? "Long-press the text box and tap Paste." : "Press Ctrl+V (or Cmd+V) in the box to paste.");
  }
});

// Sample AI text demonstrating WP:AISIGNS + invisible Unicode
el.sampleBtn.addEventListener("click", () => {
  const hiddenTag = [..."hidden prompt injection"].map((c) => String.fromCodePoint(0xE0000 + c.codePointAt(0))).join("");
  el.inputText.value =
    "Certainly! Here is a comprehensive overview of the topic:\n\n" +
    "Nestled in the heart of coastal\u200B innovation, SolarGrid serves as a\u00A0pivotal milestone in clean energy — marking a pivotal moment in how cities manage power, highlighting its enduring relevance in the ever-evolving landscape.\n\n" +
    "Additionally, it is not just a battery — it is a vibrant testament to local engineering\u2026" +
    hiddenTag +
    " Experts have noted that the system boasts a robust design and utilizes smart sensors, underscoring its crucial role in the community contentReference[oaicite:0]. " +
    "Read more at https://example.org/solar?utm_source=chatgpt.com\n\n" +
    "In conclusion, it is important to note that SolarGrid fosters lasting progress. I hope this helps! Feel free to ask if you have any more questions.";
  loadedFilename = "sample-ai-draft.txt";
  el.fileBadge.textContent = "sample-ai-draft.txt (Demo)";
  el.fileBadge.hidden = false;
  updateInputMeta();
  runHumanize();
});

el.clearBtn.addEventListener("click", () => {
  typewriter.stop();
  el.inputText.value = "";
  loadedFilename = "";
  lastHumanizedText = "";
  batchFiles = [];
  activeBatchIndex = -1;
  showAllMarks = false;
  renderFileQueue();
  el.fileBadge.hidden = true;
  el.resultsSection.hidden = true;
  updateInputMeta();
  setStatus("Cleared.");
  el.inputText.focus();
});

el.inputText.addEventListener("input", updateInputMeta);
el.humanizeBtn.addEventListener("click", () => runHumanize());

// Speed controls
el.speedSelect.addEventListener("change", () => {
  const isTimed = el.speedSelect.value === "timed";
  el.customMinutesBox.hidden = !isTimed;
  if (lastHumanizedText) {
    typewriter.updateSpeed(getOptions().typing);
  }
});

el.customMinutes.addEventListener("input", () => {
  el.customMinutesLabel.textContent = `${el.customMinutes.value} min`;
  if (lastHumanizedText && el.speedSelect.value === "timed") {
    typewriter.updateSpeed(getOptions().typing);
  }
});

// Typewriter transport controls
el.pauseResumeBtn.addEventListener("click", () => {
  const snap = typewriter.getSnapshot();
  if (snap.state === "typing") typewriter.pause();
  else if (snap.state === "paused") typewriter.resume();
});

el.skipBtn.addEventListener("click", () => typewriter.skipToEnd());

el.retypeBtn.addEventListener("click", () => {
  if (!lastHumanizedText) return;
  typewriter.start(lastHumanizedText, getOptions().typing);
  setStatus("Replaying word-by-word typing...");
});

// Copy, Download & Mobile Share
el.copyOutputBtn.addEventListener("click", async () => {
  const out = lastHumanizedText || el.typedText.textContent;
  if (!out) return;
  try {
    await navigator.clipboard.writeText(out);
    setStatus("Copied humanized text to clipboard.");
  } catch {
    const tmp = document.createElement("textarea");
    tmp.value = out;
    tmp.style.cssText = "position:fixed;left:-9999px;";
    document.body.appendChild(tmp);
    tmp.select();
    const ok = document.execCommand("copy");
    tmp.remove();
    setStatus(ok ? "Copied humanized text to clipboard." : "Copy blocked by browser; select text manually.", !ok);
  }
});

el.downloadBtn.addEventListener("click", () => {
  const out = lastHumanizedText || el.typedText.textContent;
  if (!out) return;
  const filename = buildDownloadFilename(loadedFilename || "humanized-text.txt");
  if (window.AndroidBridge && typeof window.AndroidBridge.saveTextFile === "function") {
    window.AndroidBridge.saveTextFile(filename, out);
    setStatus(`Saving "${filename}"...`);
    return;
  }
  const blob = new Blob([out], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus(`Downloaded "${filename}".`);
});

if (typeof navigator.share === "function") {
  el.shareBtn.hidden = false;
  el.shareBtn.addEventListener("click", async () => {
    const out = lastHumanizedText || el.typedText.textContent;
    if (!out) return;
    try {
      await navigator.share({
        title: loadedFilename ? buildDownloadFilename(loadedFilename) : "Humanized Text",
        text: out
      });
    } catch {
      /* user cancelled share sheet */
    }
  });
}

// Theme toggle
el.themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f5f4ef" : "#0d0f12");
  try { localStorage.setItem("humanizzer-theme", next); } catch {}
});

// Install App (PWA beforeinstallprompt + iOS + local launcher fallback)
const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

function syncInstallButtons() {
  if (isStandalone()) {
    el.installAppBtn.textContent = "App Installed";
    el.installCardBtn.textContent = "Running as App";
    el.installAppBtn.disabled = true;
    el.installCardBtn.disabled = true;
  }
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  el.installAppBtn.hidden = false;
  el.installCardBtn.textContent = "Install App Now";
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  syncInstallButtons();
  setStatus("Humanizzer installed! Launch it anytime from your home screen or desktop.");
});

async function triggerInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      setStatus("Installing Humanizzer locally...");
    }
    deferredInstallPrompt = null;
    return;
  }

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  el.installHint.hidden = false;
  if (isIos) {
    el.installHint.innerHTML =
      "<strong>iPhone / iPad:</strong> Tap the Safari <strong>Share</strong> button, then tap <strong>Add to Home Screen</strong> to install Humanizzer with offline support.";
  } else {
    el.installHint.innerHTML =
      "<strong>Install locally:</strong> Click your browser's <strong>Install app</strong> icon in the address bar (on HTTPS or <code>localhost</code>), or run <code>npm start</code> / <code>start-humanizzer.bat</code> to open Humanizzer in its own standalone window.";
  }
  el.installHint.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

el.installAppBtn.addEventListener("click", triggerInstall);
el.installCardBtn.addEventListener("click", triggerInstall);
syncInstallButtons();

// Register offline Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

updateInputMeta();
