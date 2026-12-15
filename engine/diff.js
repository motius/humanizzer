/**
 * Humanizzer — Word-level & line-level diff (LCS) for before/after comparison.
 *
 * Produces a structured segment list for inline HTML rendering and a unified
 * diff for the CLI. Pure ES module, zero dependencies.
 */

const WORD_TOKEN_RE = /\s+|\S+/g;

export function tokenizeWords(text) {
  if (typeof text !== "string" || !text.length) return [];
  const m = text.match(WORD_TOKEN_RE);
  return m ? m : [];
}

export function splitLines(text) {
  if (typeof text !== "string" || !text.length) return [];
  // Keep lines without their trailing newline; the diff renderer re-adds it.
  return text.split("\n");
}

/**
 * Generic longest-common-subsequence diff over two equal-comparable arrays.
 * Returns segments: { type: "equal" | "removed" | "added", items: string[] }.
 */
function lcsDiff(a, b) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const segs = [];
  let i = 0, j = 0;
  const push = (type, item) => {
    const last = segs[segs.length - 1];
    if (last && last.type === type) last.items.push(item);
    else segs.push({ type, items: [item] });
  };

  while (i < n && j < m) {
    if (a[i] === b[j]) { push("equal", a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push("removed", a[i]); i++; }
    else { push("added", b[j]); j++; }
  }
  while (i < n) { push("removed", a[i]); i++; }
  while (j < m) { push("added", b[j]); j++; }
  return segs;
}

/**
 * Word-level diff returning segments of contiguous text.
 */
export function diffText(before, after) {
  const segs = lcsDiff(tokenizeWords(before), tokenizeWords(after));
  return segs.map((s) => ({ type: s.type, text: s.items.join("") }));
}

/**
 * Render word-level diff segments as safe HTML with <ins>/<del>.
 */
export function diffToHtml(segments) {
  let html = "";
  for (const s of segments) {
    const esc = s.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (s.type === "equal") html += esc;
    else if (s.type === "added") html += `<ins>${esc}</ins>`;
    else html += `<del>${esc}</del>`;
  }
  return html;
}

/**
 * Produce a unified diff (git-style) between two strings, line based.
 */
export function diffToUnified(before, after, { context = 3, beforeHeader = "Original", afterHeader = "Humanized" } = {}) {
  const a = splitLines(before);
  const b = splitLines(after);
  const segs = lcsDiff(a, b);

  // Expand each line into a typed record, then group into hunks with context.
  const records = [];
  for (const s of segs) {
    for (const line of s.items) records.push({ type: s.type, line });
  }

  const hunks = [];
  let i = 0;
  const total = records.length;
  while (i < total) {
    if (records[i].type === "equal") { i++; continue; }
    // start of a change block
    const changeStart = i;
    // walk back context
    let hunkStart = changeStart;
    let ctxBefore = 0;
    while (hunkStart > 0 && records[hunkStart - 1].type === "equal" && ctxBefore < context) {
      hunkStart--; ctxBefore++;
    }
    // walk forward through changes
    let end = changeStart;
    while (end < total && records[end].type !== "equal") end++;
    // include trailing context
    let ctxAfter = 0;
    while (end < total && records[end].type === "equal" && ctxAfter < context) { end++; ctxAfter++; }

    // Compute line numbers for the hunk header.
    let aLine = 0, bLine = 0;
    for (let k = 0; k < hunkStart; k++) {
      if (records[k].type === "equal" || records[k].type === "removed") aLine++;
      if (records[k].type === "equal" || records[k].type === "added") bLine++;
    }
    const aStart = aLine + 1;
    const bStart = bLine + 1;
    let aCount = 0, bCount = 0;
    const body = [];
    for (let k = hunkStart; k < end; k++) {
      const r = records[k];
      if (r.type === "equal") { body.push(" " + r.line); aCount++; bCount++; }
      else if (r.type === "removed") { body.push("-" + r.line); aCount++; }
      else { body.push("+" + r.line); bCount++; }
    }
    const aRange = aCount === 0 ? `${aStart - 1},0` : `${aStart},${aCount}`;
    const bRange = bCount === 0 ? `${bStart - 1},0` : `${bStart},${bCount}`;
    hunks.push(`@@ -${aRange} +${bRange} @@\n` + body.join("\n") + "\n");

    i = end;
  }

  if (!hunks.length) return "";
  return `--- ${beforeHeader}\n+++ ${afterHeader}\n` + hunks.join("");
}
