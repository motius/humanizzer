/**
 * Humanizzer — Auditable Change Trail
 *
 * Turns the humanization pipeline into a fully auditable edit log: every
 * WP:AISIGNS prose rewrite and every Unicode fix is listed with its location,
 * Wikipedia reference, rule id, the original text, the replacement, and a note.
 *
 * Because Humanizzer is deterministic and rule-based, this trail is complete
 * and reproducible — something LLM-based humanizers cannot offer.
 */

import { AI_SIGN_CATEGORIES } from "./ai-signs.js";

function buildLineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function lineOf(lineStarts, idx) {
  let lo = 0, hi = lineStarts.length - 1, res = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= idx) { res = mid + 1; lo = mid + 1; }
    else hi = mid - 1;
  }
  return res;
}

/**
 * Build a structured audit trail from a runHumanizerPipeline() result.
 */
export function buildAuditTrail(pipelineResult) {
  const entries = [];
  const raw = pipelineResult?.originalText || "";
  const lineStarts = buildLineIndex(raw);

  const push = (e) => entries.push(e);

  // Prose rewrites (WP:AISIGNS). changeLog entries carry before/after text.
  for (const c of pipelineResult?.proseChangeLog || []) {
    let line = 1;
    if (c.before && raw.indexOf(c.before) !== -1) line = lineOf(lineStarts, raw.indexOf(c.before));
    push({
      kind: "prose",
      line,
      ref: c.ref || "",
      ruleId: c.ruleId || "",
      category: c.category || "",
      label: AI_SIGN_CATEGORIES[c.category]?.label || c.category || "",
      before: c.before || "",
      after: c.after ?? "",
      note: c.note || ""
    });
  }

  // Unicode fixes (non-exempt findings that were removed/replaced).
  for (const f of pipelineResult?.unicodeAnalysis?.findings || []) {
    if (f.exempt) continue;
    push({
      kind: "unicode",
      line: lineOf(lineStarts, f.index),
      ref: "Unicode",
      ruleId: f.code || "",
      category: f.category || "",
      label: f.name || "",
      before: f.char || "",
      after: f.replacement || "(removed)",
      note: f.note || ""
    });
  }

  entries.sort((a, b) => a.line - b.line || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
  return entries;
}

function mdCell(s) {
  return String(s ?? "")
    .replace(/\|/g, "\\|")
    .replace(/\n+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

/**
 * Render an audit trail as a Markdown table.
 */
export function auditToMarkdown(trail, { title = "Humanizzer Audit Trail" } = {}) {
  if (!Array.isArray(trail) || !trail.length) {
    return `# ${title}\n\n_No auditable changes were applied._\n`;
  }
  const lines = [
    `# ${title}`,
    "",
    "| Line | Reference | Rule | Category | Before | After | Note |",
    "|---|---|---|---|---|---|---|"
  ];
  for (const e of trail) {
    lines.push(
      `| ${e.line} | ${mdCell(e.ref)} | ${mdCell(e.ruleId)} | ${mdCell(e.label)} | ${mdCell(e.before)} | ${mdCell(e.after)} | ${mdCell(e.note)} |`
    );
  }
  return lines.join("\n") + "\n";
}

/**
 * Render an audit trail as plain text (for the CLI / quick scan).
 */
export function auditToText(trail) {
  if (!Array.isArray(trail) || !trail.length) return "No auditable changes were applied.\n";
  const lines = [];
  for (const e of trail) {
    const tag = e.kind === "unicode" ? "[unicode]" : `[${e.ref || e.ruleId}]`;
    const before = JSON.stringify(e.before).slice(0, 60);
    const after = e.after === "(removed)" ? "(removed)" : JSON.stringify(e.after).slice(0, 60);
    lines.push(`L${e.line}\t${tag}\t${e.ruleId}\t${before} -> ${after}\t${e.note}`);
  }
  return lines.join("\n") + "\n";
}
