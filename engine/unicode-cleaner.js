/**
 * Humanizzer — Unicode & Paste Cleaner Engine
 * Synthesizes context-aware Unicode inspection/cleaning (invisible chars, bidi
 * controls, hidden tag payloads, stray variation selectors, nonstandard spaces,
 * mixed-script lookalikes, smart typography) with structural paste sanitization
 * (line endings, NFC normalization, control chars, trailing whitespace, blank lines).
 *
 * Pure ES module with zero external dependencies; runs in any modern browser and Node.js.
 */

export const UNICODE_CATEGORIES = {
  invisible: {
    label: "Invisible characters",
    color: "green",
    why: "Zero-width and filler characters survive copy-paste and break search, exact matching, YAML/JSON, and diffs."
  },
  bidi: {
    label: "Direction controls",
    color: "red",
    why: "Bidirectional overrides reorder displayed text (Trojan Source CVE-2021-42574 / filename spoofing)."
  },
  tags: {
    label: "Hidden tag characters",
    color: "red",
    why: "Unicode tag characters (U+E0000..U+E007F) encode invisible ASCII payloads outside valid flag sequences."
  },
  variation: {
    label: "Variation selectors",
    color: "amber",
    why: "Stray or repeated variation selectors serve no visible purpose; valid emoji, CJK, and Mongolian sequences are kept."
  },
  spaces: {
    label: "Nonstandard spaces",
    color: "amber",
    why: "NBSP and narrow/typographic spaces look like spaces but break string equality and CSV/shell parsing."
  },
  typography: {
    label: "AI & rich typography",
    color: "blue",
    why: "Curly quotes, single-glyph ellipses, and excessive em dashes are common copy-paste and LLM formatting tells."
  },
  confusables: {
    label: "Mixed-script lookalikes",
    color: "red",
    why: "Cyrillic or Greek characters mixed inside Latin words disguise exact spelling and break filters."
  }
};

const rule = (cp, name, category, replacement = "") => ({ cp, name, category, replacement });

const CHAR_RULES = new Map([
  // Invisible formatting & zero-width noise
  [0x200B, rule(0x200B, "ZERO WIDTH SPACE", "invisible")],
  [0x2060, rule(0x2060, "WORD JOINER", "invisible")],
  [0xFEFF, rule(0xFEFF, "ZERO WIDTH NO-BREAK SPACE (BOM)", "invisible")],
  [0x00AD, rule(0x00AD, "SOFT HYPHEN", "invisible")],
  [0x180E, rule(0x180E, "MONGOLIAN VOWEL SEPARATOR", "invisible")],
  [0x180F, rule(0x180F, "MONGOLIAN FREE VARIATION SELECTOR FOUR", "variation")],
  [0x2061, rule(0x2061, "FUNCTION APPLICATION", "invisible")],
  [0x2062, rule(0x2062, "INVISIBLE TIMES", "invisible")],
  [0x2063, rule(0x2063, "INVISIBLE SEPARATOR", "invisible")],
  [0x2064, rule(0x2064, "INVISIBLE PLUS", "invisible")],
  [0x3164, rule(0x3164, "HANGUL FILLER", "invisible")],
  [0xFFA0, rule(0xFFA0, "HALFWIDTH HANGUL FILLER", "invisible")],
  [0x115F, rule(0x115F, "HANGUL CHOSEONG FILLER", "invisible")],
  [0x1160, rule(0x1160, "HANGUL JUNGSEONG FILLER", "invisible")],
  [0x034F, rule(0x034F, "COMBINING GRAPHEME JOINER", "invisible")],
  [0xFFFC, rule(0xFFFC, "OBJECT REPLACEMENT CHARACTER", "invisible")],
  // Unicode line/paragraph separators
  [0x0085, rule(0x0085, "NEXT LINE (NEL)", "invisible", "\n")],
  [0x2028, rule(0x2028, "LINE SEPARATOR", "invisible", "\n")],
  [0x2029, rule(0x2029, "PARAGRAPH SEPARATOR", "invisible", "\n\n")],
  // Context-sensitive joiners
  [0x200C, rule(0x200C, "ZERO WIDTH NON-JOINER", "invisible")],
  [0x200D, rule(0x200D, "ZERO WIDTH JOINER", "invisible")],
  // Bidi marks
  [0x200E, rule(0x200E, "LEFT-TO-RIGHT MARK", "bidi")],
  [0x200F, rule(0x200F, "RIGHT-TO-LEFT MARK", "bidi")],
  [0x061C, rule(0x061C, "ARABIC LETTER MARK", "bidi")],
  // Nonstandard spaces
  [0x00A0, rule(0x00A0, "NO-BREAK SPACE", "spaces", " ")],
  [0x202F, rule(0x202F, "NARROW NO-BREAK SPACE", "spaces", " ")],
  [0x1680, rule(0x1680, "OGHAM SPACE MARK", "spaces", " ")],
  [0x205F, rule(0x205F, "MEDIUM MATHEMATICAL SPACE", "spaces", " ")],
  [0x3000, rule(0x3000, "IDEOGRAPHIC SPACE", "spaces", " ")],
  [0x2800, rule(0x2800, "BRAILLE PATTERN BLANK", "spaces", " ")],
  // Smart typography
  [0x2018, rule(0x2018, "LEFT SINGLE QUOTATION MARK", "typography", "'")],
  [0x2019, rule(0x2019, "RIGHT SINGLE QUOTATION MARK", "typography", "'")],
  [0x201C, rule(0x201C, "LEFT DOUBLE QUOTATION MARK", "typography", '"')],
  [0x201D, rule(0x201D, "RIGHT DOUBLE QUOTATION MARK", "typography", '"')],
  [0x2032, rule(0x2032, "PRIME", "typography", "'")],
  [0x2033, rule(0x2033, "DOUBLE PRIME", "typography", '"')],
  [0x2026, rule(0x2026, "HORIZONTAL ELLIPSIS", "typography", "...")],
  [0x2011, rule(0x2011, "NON-BREAKING HYPHEN", "typography", "-")],
  [0x2212, rule(0x2212, "MINUS SIGN", "typography", "-")],
  [0x2013, rule(0x2013, "EN DASH", "typography", "-")],
  [0x2014, rule(0x2014, "EM DASH", "typography", ", ")]
]);

const RANGE_RULES = [
  { from: 0x202A, to: 0x202E, name: "BIDI EMBEDDING/OVERRIDE CONTROL", category: "bidi" },
  { from: 0x2066, to: 0x2069, name: "BIDI ISOLATE CONTROL", category: "bidi" },
  { from: 0x2000, to: 0x200A, name: "TYPOGRAPHIC SPACE", category: "spaces", replacement: " " },
  { from: 0xFE00, to: 0xFE0F, name: "VARIATION SELECTOR", category: "variation" },
  { from: 0x180B, to: 0x180D, name: "MONGOLIAN FREE VARIATION SELECTOR", category: "variation" },
  { from: 0xE0100, to: 0xE01EF, name: "VARIATION SELECTOR SUPPLEMENT", category: "variation" },
  { from: 0xE0000, to: 0xE007F, name: "TAG CHARACTER", category: "tags" }
];

export const CONFUSABLES = new Map(Object.entries({
  "а": "a", "е": "e", "о": "o", "р": "p", "с": "c",
  "у": "y", "х": "x", "ѕ": "s", "і": "i", "ј": "j",
  "һ": "h", "ԛ": "q", "ԝ": "w",
  "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M",
  "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T",
  "У": "Y", "Х": "X", "Ѕ": "S", "І": "I", "Ј": "J",
  "ο": "o", "ν": "v",
  "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H",
  "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O",
  "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X"
}));

const EMOJI_BASE = /\p{Emoji}/u;
const EMOJI_CORE = /\p{Extended_Pictographic}/u;
const HAN = /\p{Script=Han}/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const MONGOLIAN = /\p{Script=Mongolian}/u;
const ZWNJ_SCRIPTS = new RegExp(
  "[" +
  "\\p{Script=Arabic}\\p{Script=Syriac}\\p{Script=Nko}\\p{Script=Mongolian}" +
  "\\p{Script=Devanagari}\\p{Script=Bengali}\\p{Script=Gurmukhi}\\p{Script=Gujarati}" +
  "\\p{Script=Oriya}\\p{Script=Tamil}\\p{Script=Telugu}\\p{Script=Kannada}" +
  "\\p{Script=Malayalam}\\p{Script=Sinhala}\\p{Script=Myanmar}\\p{Script=Khmer}" +
  "\\p{Script=Lao}\\p{Script=Thai}\\p{Script=Tibetan}" +
  "]",
  "u"
);
const LATIN = /\p{Script=Latin}/u;
const CYR_GREEK = /[\p{Script=Cyrillic}\p{Script=Greek}]/u;
const WORD = /[\p{L}\p{M}][\p{L}\p{M}'’-]*/gu;
const BLACK_FLAG = 0x1F3F4;
const CANCEL_TAG = 0xE007F;
const RGI_SUBDIVISION_FLAGS = new Set(["gbeng", "gbsct", "gbwls"]);
const SPACE_LIKE = /[ \t\u00A0\u202F\u2000-\u200A\u1680\u205F\u3000]/;
const isSpaceLike = (c) => c !== "" && SPACE_LIKE.test(c);

const RE_LINE_ENDING = /\r\n|\r/g;
const RE_CONTROL = /[\u0000-\u0008\u000b-\u000c\u000e-\u001f\u007f-\u009f]/g;
const RE_TRAILING_WS = /[ \t]+$/gm;

function ruleFor(cp) {
  const single = CHAR_RULES.get(cp);
  if (single) return single;
  for (const r of RANGE_RULES) {
    if (cp >= r.from && cp <= r.to) {
      return rule(cp, r.name, r.category, r.replacement ?? "");
    }
  }
  return null;
}

function hex(cp) {
  return "U+" + cp.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Analyze a string for Unicode anomalies and context-preserved sequences.
 */
export function analyzeUnicode(text) {
  if (typeof text !== "string" || !text.length) {
    const emptyCounts = {};
    for (const key of Object.keys(UNICODE_CATEGORIES)) {
      emptyCounts[key] = { found: 0, exempt: 0 };
    }
    return { findings: [], hiddenMessages: [], counts: emptyCounts };
  }

  const cps = Array.from(text);
  const findings = [];
  const hiddenMessages = [];

  const starts = new Array(cps.length);
  let pos = 0;
  for (let i = 0; i < cps.length; i++) {
    starts[i] = pos;
    pos += cps[i].length;
  }

  const isJoinModifier = (c) =>
    (c >= 0xFE00 && c <= 0xFE0F) || c === 0x200D || (c >= 0x1F3FB && c <= 0x1F3FF);
  const isEmojiNeighborModifier = (c) =>
    (c >= 0xFE00 && c <= 0xFE0F) || (c >= 0x1F3FB && c <= 0x1F3FF);
  const MAX_MODIFIER_SCAN = 16;

  const prevOf = (i) => {
    for (let j = i - 1, skipped = 0; j >= 0 && skipped <= MAX_MODIFIER_SCAN; j--) {
      const c = cps[j].codePointAt(0);
      if (isJoinModifier(c)) { skipped++; continue; }
      return cps[j];
    }
    return "";
  };
  const nextOf = (i) => {
    for (let j = i + 1, skipped = 0; j < cps.length && skipped <= MAX_MODIFIER_SCAN; j++) {
      const c = cps[j].codePointAt(0);
      if (isJoinModifier(c)) { skipped++; continue; }
      return cps[j];
    }
    return "";
  };
  const prevEmojiNeighborOf = (i) => {
    for (let j = i - 1, skipped = 0; j >= 0 && skipped <= MAX_MODIFIER_SCAN; j--) {
      const c = cps[j].codePointAt(0);
      if (isEmojiNeighborModifier(c)) { skipped++; continue; }
      return cps[j];
    }
    return "";
  };
  const nextEmojiNeighborOf = (i) => {
    for (let j = i + 1, skipped = 0; j < cps.length && skipped <= MAX_MODIFIER_SCAN; j++) {
      const c = cps[j].codePointAt(0);
      if (isEmojiNeighborModifier(c)) { skipped++; continue; }
      return cps[j];
    }
    return "";
  };

  let tagRunEnd = -1;
  let tagRunExempt = false;

  for (let i = 0; i < cps.length; i++) {
    const ch = cps[i];
    const cp = ch.codePointAt(0);
    const r = ruleFor(cp);
    if (!r) continue;

    let exempt = false;
    let note = "";

    if (cp === 0x200D) {
      const prev = prevEmojiNeighborOf(i);
      const next = nextEmojiNeighborOf(i);
      if (EMOJI_CORE.test(prev) && EMOJI_CORE.test(next)) {
        exempt = true;
        note = "Part of an emoji ZWJ sequence. Preserved.";
      } else {
        const p = i > 0 ? cps[i - 1] : "";
        const n = i + 1 < cps.length ? cps[i + 1] : "";
        if (ZWNJ_SCRIPTS.test(p) && ZWNJ_SCRIPTS.test(n)) {
          exempt = true;
          note = "Required for joining script orthography. Preserved.";
        }
      }
    } else if (cp === 0x200C) {
      const around = prevOf(i) + nextOf(i);
      if (ZWNJ_SCRIPTS.test(around)) {
        exempt = true;
        note = "Required for script shaping (Persian, Hindi, Arabic, etc.). Preserved.";
      }
    } else if (cp === 0xFE0E || cp === 0xFE0F) {
      const prev = i > 0 ? cps[i - 1] : "";
      if (EMOJI_BASE.test(prev)) {
        exempt = true;
        note = "Selects emoji or text presentation for the preceding symbol. Preserved.";
      }
    } else if ((cp >= 0x180B && cp <= 0x180D) || cp === 0x180F) {
      const prev = i > 0 ? cps[i - 1] : "";
      if (MONGOLIAN.test(prev)) {
        exempt = true;
        note = "Standardized Mongolian glyph variation selector. Preserved.";
      }
    } else if (r.category === "variation") {
      const prev = i > 0 ? cps[i - 1] : "";
      if (HAN.test(prev)) {
        exempt = true;
        note = "CJK ideographic variation sequence. Preserved.";
      }
    } else if (r.category === "tags") {
      if (i > tagRunEnd) {
        let j = i;
        let msg = "";
        while (j < cps.length) {
          const c = cps[j].codePointAt(0);
          if (ruleFor(c)?.category !== "tags") break;
          if (c >= 0xE0020 && c <= 0xE007E) msg += String.fromCodePoint(c - 0xE0000);
          j++;
        }
        tagRunEnd = j - 1;
        const before = i > 0 ? cps[i - 1].codePointAt(0) : 0;
        const run = cps.slice(i, j).map((c) => c.codePointAt(0));
        const endsWithCancel = run[run.length - 1] === CANCEL_TAG;
        const body = endsWithCancel ? run.slice(0, -1) : run;
        const bodyText = body.map((c) => String.fromCodePoint(c - 0xE0000)).join("");
        tagRunExempt = before === BLACK_FLAG && endsWithCancel && RGI_SUBDIVISION_FLAGS.has(bodyText);
        if (!tagRunExempt && msg.trim()) hiddenMessages.push(msg);
      }
      if (tagRunExempt) {
        exempt = true;
        note = "Part of a valid subdivision flag emoji. Preserved.";
      }
    } else if (cp === 0x3000) {
      const prev = i > 0 ? cps[i - 1] : "";
      const next = i + 1 < cps.length ? cps[i + 1] : "";
      if (CJK.test(prev) || CJK.test(next)) {
        exempt = true;
        note = "Standard CJK ideographic space. Preserved.";
      }
    } else if (cp === 0x00A0 || cp === 0x202F) {
      const prev = i > 0 ? cps[i - 1] : "";
      const next = i + 1 < cps.length ? cps[i + 1] : "";
      if (/[«‹]/.test(prev) || /[»›!?;:]/.test(next)) {
        exempt = true;
        note = "Standard French punctuation spacing. Preserved.";
      }
    } else if (cp === 0x2014) {
      const prev = i > 0 ? cps[i - 1] : "";
      const next = i + 1 < cps.length ? cps[i + 1] : "";
      if (/\d/.test(prev) && /\d/.test(next)) {
        exempt = true;
        note = "Em dash between digits reads as a range. Preserved.";
      } else {
        let k = i - 1;
        while (k >= 0 && isSpaceLike(cps[k])) k--;
        if (k < 0 || cps[k] === "\n" || cps[k] === "\r") {
          exempt = true;
          note = "Em dash opening a line (list or dialogue marker). Preserved.";
        }
      }
    }

    findings.push({
      index: starts[i],
      length: ch.length,
      cp,
      char: ch,
      code: hex(cp),
      name: r.name,
      category: r.category,
      replacement: r.replacement,
      exempt,
      note
    });
  }

  for (const m of text.matchAll(WORD)) {
    const word = m[0];
    if (!(LATIN.test(word) && CYR_GREEK.test(word))) continue;
    const wcps = Array.from(word);
    const foreign = wcps.filter((c) => CYR_GREEK.test(c));
    if (!foreign.every((c) => CONFUSABLES.has(c))) continue;
    let off = 0;
    for (const wch of wcps) {
      if (CONFUSABLES.has(wch)) {
        const cp = wch.codePointAt(0);
        findings.push({
          index: m.index + off,
          length: wch.length,
          cp,
          char: wch,
          code: hex(cp),
          name: "LOOKALIKE LETTER IN LATIN WORD",
          category: "confusables",
          replacement: CONFUSABLES.get(wch),
          exempt: false,
          note: `Looks like "${CONFUSABLES.get(wch)}" but is ${hex(cp)}.`
        });
      }
      off += wch.length;
    }
  }

  findings.sort((a, b) => a.index - b.index);

  const counts = {};
  for (const key of Object.keys(UNICODE_CATEGORIES)) counts[key] = { found: 0, exempt: 0 };
  for (const f of findings) {
    counts[f.category].found++;
    if (f.exempt) counts[f.category].exempt++;
  }

  return { findings, hiddenMessages, counts };
}

export const DEFAULT_UNICODE_OPTIONS = {
  invisible: true,
  bidi: true,
  tags: true,
  variation: true,
  spaces: true,
  typography: true,
  confusables: true,
  emDash: "comma", // "comma" | "hyphen" | "keep"
  normalizeLineEndings: true,
  normalizeUnicodeNfc: true,
  removeControlChars: true,
  expandTabs: false,
  tabSize: 4,
  trimLineEnds: true,
  maxBlankLines: 2,
  trimDocument: true
};

function cleanOnce(text, opts, analysis) {
  const { findings } = analysis ?? analyzeUnicode(text);
  const parts = [];
  let cursor = 0;
  let removed = 0;
  let replaced = 0;

  const exemptSpaceAt = new Set();
  for (const f of findings) {
    if (f.exempt && (f.cp === 0x00A0 || f.cp === 0x202F)) exemptSpaceAt.add(f.index);
  }
  const canAbsorb = (idx) => {
    const c = text[idx];
    if (c === " " || c === "\t") return true;
    if ((c === "\u00A0" || c === "\u202F") && !exemptSpaceAt.has(idx)) return true;
    return false;
  };
  const trimTrailingPlainSpace = () => {
    while (parts.length) {
      const last = parts[parts.length - 1];
      let end = last.length;
      while (end > 0 && (last[end - 1] === " " || last[end - 1] === "\t")) end--;
      if (end === 0) { parts.pop(); continue; }
      if (end < last.length) parts[parts.length - 1] = last.slice(0, end);
      return;
    }
  };
  const dropTrailingSpaceOnce = () => {
    const last = parts.length - 1;
    if (last >= 0 && parts[last].endsWith(" ")) parts[last] = parts[last].slice(0, -1);
  };

  let lastDashEnd = -1;

  for (const f of findings) {
    if (f.index < cursor) continue;
    if (f.exempt) continue;
    if (!opts[f.category]) continue;

    if (f.cp === 0x2014) {
      if (opts.emDash === "keep") continue;

      let after = f.index + f.length;
      while (after < text.length && canAbsorb(after)) after++;
      const atBreak = after >= text.length || text[after] === "\n" || text[after] === "\r";

      let collapsible = lastDashEnd === cursor;
      for (let p = cursor; collapsible && p < f.index; p++) collapsible = canAbsorb(p);
      if (collapsible) {
        removed++;
        cursor = after;
        lastDashEnd = after;
        if (atBreak) dropTrailingSpaceOnce();
        continue;
      }

      parts.push(text.slice(cursor, f.index));
      trimTrailingPlainSpace();
      const core = opts.emDash === "hyphen" ? " -" : ",";
      parts.push(atBreak ? core : core + " ");
      replaced++;
      cursor = after;
      lastDashEnd = after;
      continue;
    }

    parts.push(text.slice(cursor, f.index));
    if (f.replacement) replaced++;
    else removed++;
    parts.push(f.replacement);
    cursor = f.index + f.length;
  }
  parts.push(text.slice(cursor));

  const out = parts.join("");
  return { text: out, removed, replaced, changed: out !== text };
}

function applyPasteSanitization(text, opts) {
  let out = text;

  if (opts.normalizeLineEndings) {
    out = out.replace(RE_LINE_ENDING, "\n");
  }
  if (opts.normalizeUnicodeNfc && typeof out.normalize === "function") {
    try {
      out = out.normalize("NFC");
    } catch {
      /* ignore */
    }
  }
  if (opts.removeControlChars) {
    out = out.replace(RE_CONTROL, "");
  }
  if (opts.expandTabs && out.indexOf("\t") !== -1) {
    const spaces = " ".repeat(Math.max(0, opts.tabSize | 0));
    out = out.split("\t").join(spaces);
  }
  if (opts.trimLineEnds) {
    out = out.replace(RE_TRAILING_WS, "");
  }
  if (Number.isFinite(opts.maxBlankLines) && opts.maxBlankLines >= 0) {
    const max = Math.max(0, opts.maxBlankLines | 0);
    const keep = "\n".repeat(max + 1);
    const re = new RegExp(`\\n{${max + 2},}`, "g");
    out = out.replace(re, keep);
  }
  if (opts.trimDocument) {
    out = out.replace(/^(?:[ \t]*\n)+/, "").replace(/\s+$/, "");
  }

  return out;
}

/**
 * Clean Unicode artifacts and paste formatting in one idempotent pass.
 */
export function cleanUnicode(text, options = {}, analysis = null) {
  if (typeof text !== "string" || text.length === 0) {
    return { text: "", removed: 0, replaced: 0 };
  }

  const opts = { ...DEFAULT_UNICODE_OPTIONS, ...options };
  let current = cleanOnce(text, opts, analysis);
  let removed = current.removed;
  let replaced = current.replaced;
  let guard = 0;

  while (current.changed && guard++ < 4) {
    const next = cleanOnce(current.text, opts, null);
    if (!next.changed) break;
    removed += next.removed;
    replaced += next.replaced;
    current = next;
  }

  const sanitized = applyPasteSanitization(current.text, opts);
  return { text: sanitized, removed, replaced };
}
