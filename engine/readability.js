/**
 * Humanizzer — Readability & Stylistic Metrics Engine
 *
 * Computes classic readability scores (Flesch, Flesch-Kincaid, Gunning Fog)
 * plus stylistic signals used to gauge how "human" prose reads: sentence-length
 * variance (burstiness), type-token ratio, and average word length.
 *
 * Heuristics are tuned for English prose. Pure ES module, zero dependencies;
 * runs in any modern browser and Node.js.
 */

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}''-]*/gu;
const VOWEL_GROUP = /[aeiouy]+/g;

/**
 * Estimate syllables in an English word using a vowel-group heuristic.
 */
export function countSyllables(word) {
  const w = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  let s = (w.match(VOWEL_GROUP) || []).length;
  if (s === 0) return 1;
  // Silent trailing "e"
  if (s > 1 && w.endsWith("e")) s--;
  // Syllabic "-le" after a consonant (apple, table, little)
  if (s > 1 && /[^aeiou]le$/.test(w)) s++;
  return Math.max(1, s);
}

/**
 * Split prose into sentences using terminator + capitalization cues.
 */
export function splitSentences(text) {
  if (typeof text !== "string" || !text.length) return [];
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  const parts = normalized.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/);
  return parts.map((s) => s.trim()).filter(Boolean);
}

function round1(n) { return Math.round(n * 10) / 10; }
function round2(n) { return Math.round(n * 100) / 100; }
function round3(n) { return Math.round(n * 1000) / 1000; }
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

export const EMPTY_READABILITY = Object.freeze({
  words: 0, sentences: 0, syllables: 0, characters: 0,
  complexWords: 0, uniqueWords: 0,
  avgWordsPerSentence: 0, avgSyllablesPerWord: 0, avgWordLength: 0,
  fleschReadingEase: 0, fleschKincaidGrade: 0, gunningFog: 0,
  typeTokenRatio: 0, burstiness: 0, sentenceLengthStdDev: 0
});

/**
 * Compute the full readability + stylistic profile of a text.
 */
export function computeReadability(text) {
  if (typeof text !== "string" || !text.length) return { ...EMPTY_READABILITY };

  const words = text.match(WORD_RE) || [];
  const wordCount = words.length;
  if (wordCount === 0) return { ...EMPTY_READABILITY };

  const sentences = splitSentences(text);
  const sentenceCount = Math.max(1, sentences.length);

  let syllables = 0;
  let complexWords = 0;
  let totalChars = 0;
  const seen = new Set();

  for (const w of words) {
    const syl = countSyllables(w);
    syllables += syl;
    if (syl >= 3) complexWords++;
    totalChars += w.length;
    seen.add(w.toLowerCase());
  }

  const avgWps = wordCount / sentenceCount;
  const avgSps = syllables / wordCount;
  const avgWordLen = totalChars / wordCount;
  const ttr = seen.size / wordCount;

  const fleschReadingEase = 206.835 - 1.015 * avgWps - 84.6 * avgSps;
  const fleschKincaidGrade = 0.39 * avgWps + 11.8 * avgSps - 15.59;
  const gunningFog = 0.4 * (avgWps + 100 * (complexWords / wordCount));

  // Burstiness = standard deviation of per-sentence word counts.
  // Human writing tends to vary sentence length; AI prose is often uniform.
  const sLens = sentences
    .map((s) => (s.match(WORD_RE) || []).length)
    .filter((n) => n > 0);
  let burstiness = 0;
  if (sLens.length > 1) {
    const mean = sLens.reduce((a, b) => a + b, 0) / sLens.length;
    const variance = sLens.reduce((a, b) => a + (b - mean) ** 2, 0) / sLens.length;
    burstiness = Math.sqrt(variance);
  }

  return {
    words: wordCount,
    sentences: sentenceCount,
    syllables,
    characters: text.length,
    complexWords,
    uniqueWords: seen.size,
    avgWordsPerSentence: round1(avgWps),
    avgSyllablesPerWord: round2(avgSps),
    avgWordLength: round2(avgWordLen),
    fleschReadingEase: round1(clamp(fleschReadingEase, 0, 100)),
    fleschKincaidGrade: round1(Math.max(0, fleschKincaidGrade)),
    gunningFog: round1(Math.max(0, gunningFog)),
    typeTokenRatio: round3(ttr),
    burstiness: round1(burstiness),
    sentenceLengthStdDev: round1(burstiness)
  };
}

/**
 * Human-readable label for a Flesch Reading Ease score.
 */
export function fleschLabel(score) {
  if (score >= 90) return "Very easy (5th grade)";
  if (score >= 80) return "Easy (6th grade)";
  if (score >= 70) return "Fairly easy (7th grade)";
  if (score >= 60) return "Standard (8th–9th grade)";
  if (score >= 50) return "Fairly difficult (10th–12th grade)";
  if (score >= 30) return "Difficult (college)";
  return "Very difficult (college graduate)";
}
