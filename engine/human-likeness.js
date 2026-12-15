/**
 * Humanizzer — Human-Likeness Score (0–100)
 *
 * A deterministic, on-device indicator that combines WP:AISIGNS tell density
 * with stylistic signals (burstiness, lexical diversity, word length) to show
 * whether prose "reads more human" before vs. after humanization.
 *
 * This is NOT a detector-bypass claim or a guarantee of authorship. It is a
 * directional score derived from the same signals Humanizzer rewrites.
 */

import { computeReadability } from "./readability.js";

function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
function round1(n) { return Math.round(n * 10) / 10; }

/**
 * @param {object} input
 * @param {number} [input.aiTellScore]  0–100 WP:AISIGNS tell density (higher = more AI).
 * @param {object} [input.readability]  Optional precomputed readability profile.
 */
export function computeHumanLikeness({ aiTellScore = 0, readability } = {}) {
  const r = readability || computeReadability("");
  if (!r || !r.words) {
    return { score: 50, band: likenessBand(50), factors: {} };
  }

  // 1) AI-tell penalty: tell density subtracts up to 50 points.
  const tellPenalty = clamp(aiTellScore, 0, 100);

  // 2) Burstiness bonus: humans vary sentence length (stddev 0..12+ → 0..20).
  const burstBonus = (clamp(r.burstiness, 0, 12) / 12) * 20;

  // 3) Type-token ratio: a natural middle band reads most human.
  let ttrBonus;
  if (r.typeTokenRatio >= 0.55 && r.typeTokenRatio <= 0.75) ttrBonus = 15;
  else if (r.typeTokenRatio >= 0.45 && r.typeTokenRatio < 0.55) ttrBonus = 10;
  else if (r.typeTokenRatio > 0.75 && r.typeTokenRatio <= 0.85) ttrBonus = 10;
  else ttrBonus = 4;

  // 4) Average word length: 4–6 chars is natural English prose.
  const lenBonus = (r.avgWordLength >= 4 && r.avgWordLength <= 6) ? 12
    : (r.avgWordLength > 7 ? 2 : 8);

  let score = 50 - tellPenalty * 0.5 + burstBonus + ttrBonus + lenBonus - 12;
  score = clamp(Math.round(score), 0, 100);

  return {
    score,
    band: likenessBand(score),
    factors: {
      tellPenalty: Math.round(tellPenalty),
      burstBonus: round1(burstBonus),
      ttrBonus,
      lenBonus,
      burstiness: r.burstiness,
      typeTokenRatio: r.typeTokenRatio
    }
  };
}

export function likenessBand(s) {
  if (s >= 80) return "Very human";
  if (s >= 65) return "Mostly human";
  if (s >= 45) return "Mixed";
  if (s >= 25) return "AI-leaning";
  return "Strongly AI";
}
