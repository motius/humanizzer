import { runHumanizerPipeline, UNICODE_CATEGORIES, AI_SIGN_CATEGORIES, buildAuditTrail, auditToMarkdown, diffText, diffToHtml, diffToUnified, buildDocx } from "./engine/humanizer.js";
import { analyzeUnicode } from "./engine/unicode-cleaner.js";
import { analyzeAISigns } from "./engine/ai-signs.js";
import { parseAnyFile, buildDownloadFilename } from "./engine/file-parser.js";
import { TypewriterController, formatDuration } from "./engine/typewriter.js";
import { fleschLabel } from "./engine/readability.js";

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
  themeToggle: $("theme-toggle"),
  metricsBox: $("metricsBox"),
  likenessBefore: $("likenessBefore"),
  likenessAfter: $("likenessAfter"),
  likenessBar: $("likenessBar"),
  readabilityBox: $("readabilityBox"),
  outputViewToggle: $("outputViewToggle"),
  auditDownloadBtn: $("auditDownloadBtn"),
  diffDownloadBtn: $("diffDownloadBtn"),
  downloadFormatSelect: $("downloadFormatSelect")
};

let loadedFilename = "";
let lastHumanizedText = "";
let lastPipelineResult = null;
let lastRawInput = "";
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

function renderCombinedInspector(rawText) {
  const uAnalysis = analyzeUnicode(rawText);
  const aiAnalysis = analyzeAISigns(rawText);
  const MARK_CAP = showAllMarks ? Infinity : 8000;
  const uMarks = uAnalysis.findings.slice(0, MARK_CAP).map((f) => ({ kind: "unicode", index: f.index, length: f.length, data: f }));
  const aiMarks = aiAnalysis.findings.slice(0, MARK_CAP).map((f) => ({ kind: "ai", index: f.index, length: f.length, data: f }));
  const merged = [];
  for (const um of uMarks) merged.push(um);
  for (const am of aiMarks) {
    const amEnd = am.index + am.length;
    const collides = uMarks.some((um) => { const umEnd = um.index + um.length; return am.index < umEnd && amEnd > um.index; });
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
    showAllBtn.addEventListener("click", () => { showAllMarks = true; renderCombinedInspector(rawText); });
  }
}

function syncTypingUi(rendered, snap) {
  el.typedText.textContent = rendered;
  const isTyping = snap.state === "typing";
  el.typingCaret.classList.toggle("is-hidden", !isTyping);
  el.pauseResumeBtn.textContent = isTyping ? "Pause" : "Resume";
  el.pauseResumeBtn.disabled = snap.state === "done" || snap.totalWords === 0;
  el.skipBtn.disabled = snap.state === "done" || snap.totalWords === 0;
  const capNote = snap.autoCapped ? " · Auto-capped < 1 hr" : "";
  el.typingProgressText.textContent = `Words: ${snap.wordsTyped.toLocaleString()} / ${snap.totalWords.toLocaleString()} (${snap.percent}%) · ~${snap.effectiveWpm} WPM${capNote}`;
  el.typingEtaText.textContent = snap.state === "done" ? `Completed in ${formatDuration(snap.elapsedMs)}` : `Remaining: ${formatDuration(snap.remainingMs)}`;
  el.typingProgressBar.style.width = `${snap.percent}%`;
  if (el.autoScrollCheck.checked && isTyping) { el.typedOutput.scrollTop = el.typedOutput.scrollHeight; }
}

const typewriter = new TypewriterController({
  onUpdate: syncTypingUi,
  onComplete: (finalText, snap) => { syncTypingUi(finalText, snap); setStatus(`Done! Typed ${snap.totalWords.toLocaleString()} words in ${formatDuration(snap.elapsedMs)}.`); }
});

function renderMetrics(result) {
  if (!el.metricsBox) return;
  const lb = result.humanLikenessBefore;
  const la = result.humanLikenessAfter;
  if (el.likenessBefore) el.likenessBefore.textContent = `${lb.score}/100`;
  if (el.likenessAfter) el.likenessAfter.textContent = `${la.score}/100 (${la.band})`;
  if (el.likenessBar) {
    const delta = la.score - lb.score;
    el.likenessBar.style.width = `${Math.max(0, Math.min(100, la.score))}%`;
    el.likenessBar.dataset.delta = delta >= 0 ? `+${delta}` : String(delta);
  }
  if (el.readabilityBox) {
    const rb = result.readabilityBefore;
    const ra = result.readabilityAfter;
    el.readabilityBox.innerHTML = [
      metricRow("Flesch Reading Ease", rb.fleschReadingEase, ra.fleschReadingEase, fleschLabel(ra.fleschReadingEase)),
      metricRow("Flesch-Kincaid Grade", rb.fleschKincaidGrade, ra.fleschKincaidGrade),
      metricRow("Gunning Fog", rb.gunningFog, ra.gunningFog),
      metricRow("Burstiness", rb.burstiness, ra.burstiness, "sentence-length variation"),
      metricRow("Type-token ratio", rb.typeTokenRatio, ra.typeTokenRatio, "lexical diversity"),
      metricRow("Avg words/sentence", rb.avgWordsPerSentence, ra.avgWordsPerSentence)
    ].join("");
  }
  el.metricsBox.hidden = false;
}

function metricRow(label, before, after, sub) {
  const delta = Number(after) - Number(before);
  const arrow = delta > 0 ? "▲" : delta < 0 ? "▼" : "·";
  const cls = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  return `<div class="metric-row"><span class="metric-label">${esc(label)}${sub ? ` <em>${esc(sub)}</em>` : ""}</span>` +
    `<span class="metric-values"><span class="metric-before">${before}</span> → ` +
    `<span class="metric-after">${after}</span> <span class="metric-delta ${cls}">${arrow}</span></span></div>`;
}

function renderDiffView(before, after) {
  if (!el.typedText) return;
  const segs = diffText(before, after);
  el.typedText.innerHTML = diffToHtml(segs) || esc(after);
  if (el.typingCaret) el.typingCaret.classList.add("is-hidden");
}

function renderAuditView(result) {
  if (!el.typedText) return;
  const trail = buildAuditTrail(result);
  if (!trail.length) { el.typedText.textContent = "No auditable changes were applied."; return; }
  const rows = trail.slice(0, 1000).map((e) => {
    const before = esc(String(e.before).slice(0, 60)) || "—";
    const after = esc(String(e.after).slice(0, 60)) || "(removed)";
    return `<tr><td>L${e.line}</td><td>${esc(e.ref)}</td><td>${esc(e.label)}</td><td>${before}</td><td>${after}</td></tr>`;
  });
  const more = trail.length > 1000 ? `<p class="audit-more">…and ${trail.length - 1000} more (download the full audit).</p>` : "";
  el.typedText.innerHTML = `<div class="audit-table-wrap"><table class="audit-table"><thead><tr><th>Line</th><th>Reference</th><th>Category</th><th>Before</th><th>After</th></tr></thead><tbody>${rows.join("")}</tbody></table>${more}</div>`;
  if (el.typingCaret) el.typingCaret.classList.add("is-hidden");
}

function setOutputView(view, result, before, after) {
  if (!el.typedText) return;
  if (view === "diff") renderDiffView(before, after);
  else if (view === "audit") renderAuditView(result);
  else { el.typedText.textContent = after; if (el.typingCaret) el.typingCaret.classList.remove("is-hidden"); }
}

function downloadText(filename, text, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBytes(filename, bytes, mime) {
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function runHumanize({ instant = false } = {}) {
  const raw = el.inputText.value;
  if (!raw.trim()) { setStatus("Paste text or upload a file first.", true); return; }
  const opts = getOptions();
  const result = runHumanizerPipeline(raw, opts);
  lastHumanizedText = result.humanizedText;
  lastPipelineResult = result;
  lastRawInput = raw;
  el.resultsSection.hidden = false;
  el.scoreBefore.textContent = String(result.aiSignsBefore.score);
  el.scoreAfter.textContent = String(result.aiSignsAfter.score);
  const reductionPct = result.aiSignsBefore.score > 0 ? Math.max(8, Math.round(((result.aiSignsBefore.score - result.aiSignsAfter.score) / result.aiSignsBefore.score) * 100)) : 100;
  el.scoreBar.style.width = `${reductionPct}%`;
  renderStatsChips(result.unicodeAnalysis, result.unicodeStats, result.aiSignsBefore, result.proseChanges);
  const notices = [];
  if (result.unicodeAnalysis.hiddenMessages.length) {
    notices.push(`<div class="alert" role="alert"><strong>Hidden Unicode tag payload decoded:</strong> <code>${esc(result.unicodeAnalysis.hiddenMessages.join(" · "))}</code> — stripped from output.</div>`);
  }
  el.alertsBox.innerHTML = notices.join("");
  renderCombinedInspector(raw);
  renderMetrics(result);
  if (el.outputViewToggle) el.outputViewToggle.value = "typed";
  if (instant) { typewriter.load(lastHumanizedText, opts.typing); typewriter.skipToEnd(); }
  else { typewriter.start(lastHumanizedText, opts.typing); setStatus("Humanized! Typing words one by one..."); }
  el.resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderFileQueue() {
  if (batchFiles.length <= 1) { el.fileQueue.hidden = true; el.fileQueue.innerHTML = ""; return; }
  el.fileQueue.hidden = false;
  el.fileQueue.innerHTML = batchFiles.map((item, idx) => `<button type="button" class="queue-pill${idx === activeBatchIndex ? " is-active" : ""}" data-idx="${idx}">${esc(item.name)}</button>`).join("");
  for (const btn of el.fileQueue.querySelectorAll(".queue-pill")) {
    btn.addEventListener("click", () => { const idx = Number(btn.dataset.idx); selectBatchFile(idx); });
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

async function handleFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  try {
    setStatus(`Reading ${files.length} file${files.length > 1 ? "s" : ""}...`);
    const parsedAll = [];
    for (const f of files) { parsedAll.push(await parseAnyFile(f)); }
    batchFiles = parsedAll;
    selectBatchFile(0);
    if (files.length > 1) { setStatus(`Loaded ${files.length} files locally with zero limits. Switch tabs above to inspect or download each.`); }
  } catch (err) { setStatus(err?.message || "Could not read that file.", true); }
}

el.fileInput.addEventListener("change", (e) => { if (e.target.files?.length) handleFiles(e.target.files); el.fileInput.value = ""; });
["dragenter", "dragover"].forEach((evt) => { el.dropZone.addEventListener(evt, (e) => { e.preventDefault(); el.dropZone.classList.add("is-dragover"); }); });
["dragleave", "drop"].forEach((evt) => { el.dropZone.addEventListener(evt, (e) => { e.preventDefault(); el.dropZone.classList.remove("is-dragover"); }); });
el.dropZone.addEventListener("drop", (e) => { if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files); });

el.pasteBtn.addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) { loadedFilename = ""; el.fileBadge.hidden = true; el.inputText.value = text; updateInputMeta(); setStatus("Clipboard pasted. Tap Humanize to begin."); return; }
    setStatus("Clipboard is empty.");
  } catch {
    el.inputText.focus();
    const isTouch = matchMedia("(pointer: coarse)").matches;
    setStatus(isTouch ? "Long-press the text box and tap Paste." : "Press Ctrl+V (or Cmd+V) in the box to paste.");
  }
});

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
  el.inputText.value = ""; loadedFilename = ""; lastHumanizedText = ""; batchFiles = []; activeBatchIndex = -1; showAllMarks = false;
  renderFileQueue(); el.fileBadge.hidden = true; el.resultsSection.hidden = true; updateInputMeta(); setStatus("Cleared."); el.inputText.focus();
});

el.inputText.addEventListener("input", updateInputMeta);
el.humanizeBtn.addEventListener("click", () => runHumanize());

el.speedSelect.addEventListener("change", () => {
  const isTimed = el.speedSelect.value === "timed";
  el.customMinutesBox.hidden = !isTimed;
  if (lastHumanizedText) { typewriter.updateSpeed(getOptions().typing); }
});

el.customMinutes.addEventListener("input", () => {
  el.customMinutesLabel.textContent = `${el.customMinutes.value} min`;
  if (lastHumanizedText && el.speedSelect.value === "timed") { typewriter.updateSpeed(getOptions().typing); }
});

el.pauseResumeBtn.addEventListener("click", () => {
  const snap = typewriter.getSnapshot();
  if (snap.state === "typing") typewriter.pause();
  else if (snap.state === "paused") typewriter.resume();
});

el.skipBtn.addEventListener("click", () => typewriter.skipToEnd());

el.retypeBtn.addEventListener("click", () => {
  if (!lastHumanizedText) return;
  if (el.outputViewToggle) el.outputViewToggle.value = "typed";
  typewriter.start(lastHumanizedText, getOptions().typing);
  setStatus("Replaying word-by-word typing...");
});

if (el.outputViewToggle) {
  el.outputViewToggle.addEventListener("change", () => {
    if (!lastPipelineResult) return;
    const view = el.outputViewToggle.value;
    if (view === "typed") {
      typewriter.stop();
      setOutputView("typed", lastPipelineResult, lastRawInput, lastHumanizedText);
      typewriter.load(lastHumanizedText, getOptions().typing);
      typewriter.skipToEnd();
    } else {
      typewriter.stop();
      setOutputView(view, lastPipelineResult, lastRawInput, lastHumanizedText);
      setStatus(view === "diff" ? "Showing before → after diff." : "Showing auditable change trail.");
    }
  });
}

if (el.auditDownloadBtn) {
  el.auditDownloadBtn.addEventListener("click", () => {
    if (!lastPipelineResult) { setStatus("Humanize text first.", true); return; }
    const md = auditToMarkdown(buildAuditTrail(lastPipelineResult));
    const base = (loadedFilename || "humanized").replace(/\.[^.]+$/, "");
    downloadText(`${base}-audit.md`, md, "text/markdown;charset=utf-8");
    setStatus("Downloaded audit trail.");
  });
}

if (el.diffDownloadBtn) {
  el.diffDownloadBtn.addEventListener("click", () => {
    if (!lastPipelineResult) { setStatus("Humanize text first.", true); return; }
    const base = (loadedFilename || "humanized").replace(/\.[^.]+$/, "");
    const u = diffToUnified(lastRawInput, lastHumanizedText, { beforeHeader: "Original", afterHeader: "Humanized" });
    downloadText(`${base}.diff`, u || "(no differences)\n", "text/plain;charset=utf-8");
    setStatus("Downloaded diff.");
  });
}

el.copyOutputBtn.addEventListener("click", async () => {
  const out = lastHumanizedText || el.typedText.textContent;
  if (!out) return;
  try {
    await navigator.clipboard.writeText(out);
    setStatus("Copied humanized text to clipboard.");
  } catch {
    const tmp = document.createElement("textarea");
    tmp.value = out; tmp.style.cssText = "position:fixed;left:-9999px;";
    document.body.appendChild(tmp); tmp.select();
    const ok = document.execCommand("copy"); tmp.remove();
    setStatus(ok ? "Copied humanized text to clipboard." : "Copy blocked by browser; select text manually.", !ok);
  }
});

el.downloadBtn.addEventListener("click", () => {
  const out = lastHumanizedText || el.typedText.textContent;
  if (!out) return;
  const format = (el.downloadFormatSelect && el.downloadFormatSelect.value) || "txt";
  const base = (loadedFilename || "humanized-text.txt").replace(/\.[^.]+$/, "");
  const ext = format === "docx" ? "docx" : format === "md" ? "md" : "txt";
  const filename = `${base}-humanized.${ext}`;
  if (window.AndroidBridge && typeof window.AndroidBridge.saveTextFile === "function" && format !== "docx") {
    window.AndroidBridge.saveTextFile(filename, out); setStatus(`Saving "${filename}"...`); return;
  }
  if (format === "docx") {
    const bytes = buildDocx(out);
    downloadBytes(filename, bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    setStatus(`Downloaded "${filename}".`); return;
  }
  const mime = format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8";
  downloadText(filename, out, mime);
  setStatus(`Downloaded "${filename}".`);
});

if (typeof navigator.share === "function") {
  el.shareBtn.hidden = false;
  el.shareBtn.addEventListener("click", async () => {
    const out = lastHumanizedText || el.typedText.textContent;
    if (!out) return;
    try { await navigator.share({ title: loadedFilename ? buildDownloadFilename(loadedFilename) : "Humanized Text", text: out }); }
    catch { /* user cancelled share sheet */ }
  });
}

el.themeToggle.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f5f4ef" : "#0d0f12");
  try { localStorage.setItem("humanizzer-theme", next); } catch {}
});

// ===== OS picker: one-click auto-installer per platform =====
const RAW_BASE = "https://raw.githubusercontent.com/motius/humanizzer/main/installers";
const WEB_APP_URL = "https://motius.github.io/humanizzer/";

const OS_INSTALL = {
  windows: {
    label: "Windows",
    buttons: [
      { text: "Run auto-installer (.bat)", href: `${RAW_BASE}/install-windows.bat`, kind: "primary" },
      { text: "Open Web App (PWA)", href: WEB_APP_URL, kind: "ghost" }
    ],
    steps: [
      "Click <strong>Run auto-installer</strong> — your browser downloads <code>install-windows.bat</code>.",
      "Double-click the downloaded <code>.bat</code> file. It downloads Humanizzer, extracts it, and creates Desktop + Start Menu shortcuts automatically.",
      "Requires <strong>Node.js 22+</strong> (free from <a href=\"https://nodejs.org\" target=\"_blank\" rel=\"noopener\">nodejs.org</a>). 100% offline after install."
    ],
    cli: "powershell -c \"irm https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-windows.bat | iex\""
  },
  macos: {
    label: "macOS",
    buttons: [
      { text: "Run auto-installer (.sh)", href: `${RAW_BASE}/install-macos.sh`, kind: "primary" },
      { text: "Open Web App (PWA)", href: WEB_APP_URL, kind: "ghost" }
    ],
    steps: [
      "Click <strong>Run auto-installer</strong> to download <code>install-macos.sh</code>, then run: <code>bash install-macos.sh</code>",
      "Or paste this one-liner into Terminal: <code>curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-macos.sh | bash</code>",
      "Creates a <strong>Humanizzer.app</strong> bundle in ~/Applications and a <code>humanizzer</code> command. Requires Node.js 22+."
    ],
    cli: "curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-macos.sh | bash"
  },
  linux: {
    label: "Linux",
    buttons: [
      { text: "Run auto-installer (.sh)", href: `${RAW_BASE}/install-linux.sh`, kind: "primary" },
      { text: "Open Web App (PWA)", href: WEB_APP_URL, kind: "ghost" }
    ],
    steps: [
      "Click <strong>Run auto-installer</strong> to download <code>install-linux.sh</code>, then run: <code>bash install-linux.sh</code>",
      "Or paste this one-liner into your terminal: <code>curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-linux.sh | bash</code>",
      "Creates a <strong>.desktop entry</strong> (app menu) and a <code>humanizzer</code> command. Requires Node.js 22+."
    ],
    cli: "curl -sL https://raw.githubusercontent.com/motius/humanizzer/main/installers/install-linux.sh | bash"
  },
  android: {
    label: "Android",
    buttons: [
      { text: "Install PWA (Chrome)", href: WEB_APP_URL, kind: "primary" },
      { text: "View releases", href: "https://github.com/motius/humanizzer/releases/latest", kind: "secondary" }
    ],
    steps: [
      "Open the Web App in <strong>Chrome</strong> and tap <strong>Install App</strong> in the address bar.",
      "Humanizzer installs as a full-screen offline app on your home screen — no Play Store needed.",
      "100% offline after install. No Google account required."
    ],
    cli: null
  },
  ios: {
    label: "iPhone & iPad",
    buttons: [
      { text: "Open Web App in Safari", href: WEB_APP_URL, kind: "primary" }
    ],
    steps: [
      "Open the Web App in <strong>Safari</strong> (not Chrome — iOS only allows Safari to install PWAs).",
      "Tap the <strong>Share</strong> icon, then <strong>Add to Home Screen</strong>.",
      "Launch from your home screen — full-screen, offline-capable."
    ],
    cli: null
  },
  cli: {
    label: "CLI / npm",
    buttons: [
      { text: "View on npm", href: "https://www.npmjs.com/package/humanizzer", kind: "primary" },
      { text: "View on GitHub", href: "https://github.com/motius/humanizzer", kind: "secondary" }
    ],
    steps: [
      "Requires <strong>Node.js 22+</strong>. Install the command globally:",
      "Then run <code>humanizzer essay.docx --write</code> or pipe text: <code>pbpaste | humanizzer - | pbcopy</code>.",
      "Folder batching: <code>humanizzer ./essays -r --write</code>. Audit: <code>--audit</code>. Diff: <code>--diff</code>."
    ],
    cli: "npm install -g humanizzer"
  }
};

function detectOS() {
  const ua = navigator.userAgent || "";
  const platform = (navigator.userAgentData?.platform || navigator.platform || "").toLowerCase();
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  if (/mac/i.test(platform) || /mac os x/i.test(ua)) return "macos";
  if (/win/i.test(platform) || /windows/i.test(ua)) return "windows";
  if (/linux/i.test(platform) || /x11|linux/i.test(ua)) return "linux";
  return null;
}

function renderOsInstall(osKey) {
  const panel = document.getElementById("osInstallPanel");
  if (!panel) return;
  let key = osKey;
  if (key === "auto") {
    const detected = detectOS();
    key = detected || "windows";
  }
  const os = OS_INSTALL[key] || OS_INSTALL.windows;
  const btnHtml = os.buttons.map((b) => {
    const cls = b.kind === "primary" ? "btn btn-primary" : b.kind === "secondary" ? "btn btn-secondary" : "btn btn-ghost";
    const ext = b.href.startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : "";
    return `<a class="${cls} os-install-btn" href="${b.href}"${ext}>${b.text}</a>`;
  }).join("");
  const stepsHtml = os.steps.map((s) => `<li>${s}</li>`).join("");
  let cliHtml = "";
  if (os.cli) {
    const id = "osCliCmd";
    cliHtml = `<div class="os-cli-row"><code id="${id}">${esc(os.cli)}</code><button class="btn btn-ghost btn-sm" type="button" data-copy-target="${id}" aria-label="Copy install command">Copy</button></div>`;
  }
  const detectedNote = (osKey === "auto" && detectOS() && OS_INSTALL[detectOS()])
    ? `<p class="os-detected-note">Detected: <strong>${esc(OS_INSTALL[detectOS()].label)}</strong></p>`
    : "";
  panel.innerHTML = `<div class="os-install-head"><h3>${esc(os.label)} &mdash; install in 30 seconds</h3>${detectedNote}</div><div class="os-install-buttons">${btnHtml}</div><ol class="os-install-steps">${stepsHtml}</ol>${cliHtml}`;
  for (const btn of panel.querySelectorAll("[data-copy-target]")) {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      try { await navigator.clipboard.writeText(target.textContent); setStatus("Copied install command to clipboard."); }
      catch { setStatus("Copy blocked by browser; select the command manually.", true); }
    });
  }
}

function initOsPicker() {
  const tabs = document.querySelectorAll(".os-tab");
  if (!tabs.length) return;
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => { t.classList.remove("is-active"); t.setAttribute("aria-selected", "false"); });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");
      renderOsInstall(tab.dataset.os);
    });
  });
  try { renderOsInstall("auto"); }
  catch (err) { renderOsInstall("windows"); }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initOsPicker);
} else {
  initOsPicker();
}

// Install App (PWA beforeinstallprompt + iOS + local launcher fallback)
const isStandalone = () => matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
function syncInstallButtons() {
  if (isStandalone()) { el.installAppBtn.textContent = "App Installed"; el.installCardBtn.textContent = "Running as App"; el.installAppBtn.disabled = true; el.installCardBtn.disabled = true; }
}
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredInstallPrompt = e; el.installAppBtn.hidden = false; el.installCardBtn.textContent = "Install App Now"; });
window.addEventListener("appinstalled", () => { deferredInstallPrompt = null; syncInstallButtons(); setStatus("Humanizzer installed! Launch it anytime from your home screen or desktop."); });
async function triggerInstall() {
  if (deferredInstallPrompt) { deferredInstallPrompt.prompt(); const choice = await deferredInstallPrompt.userChoice; if (choice?.outcome === "accepted") { setStatus("Installing Humanizzer locally..."); } deferredInstallPrompt = null; return; }
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  el.installHint.hidden = false;
  if (isIos) { el.installHint.innerHTML = "<strong>iPhone / iPad:</strong> Tap the Safari <strong>Share</strong> button, then tap <strong>Add to Home Screen</strong> to install Humanizzer with offline support."; }
  else { el.installHint.innerHTML = "<strong>Install locally:</strong> Click your browser's <strong>Install app</strong> icon in the address bar (on HTTPS or <code>localhost</code>), or run <code>npm start</code> / <code>start-humanizzer.bat</code> to open Humanizzer in its own standalone window."; }
  el.installHint.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
el.installAppBtn.addEventListener("click", triggerInstall);
el.installCardBtn.addEventListener("click", triggerInstall);
syncInstallButtons();
if ("serviceWorker" in navigator) { window.addEventListener("load", () => { navigator.serviceWorker.register("./sw.js").catch(() => {}); }); }
updateInputMeta();
