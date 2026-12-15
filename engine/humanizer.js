/**
 * Humanizzer — Unified Pipeline
 * Combines Unicode & paste sanitization with Wikipedia WP:AISIGNS humanization,
 * then enriches the result with readability metrics, a human-likeness score,
 * and an auditable change trail.
 */

import { analyzeUnicode, cleanUnicode, DEFAULT_UNICODE_OPTIONS, UNICODE_CATEGORIES } from "./unicode-cleaner.js";
import { analyzeAISigns, humanizeProse, DEFAULT_HUMANIZE_OPTIONS, AI_SIGN_CATEGORIES } from "./ai-signs.js";
import { computeReadability } from "./readability.js";
import { computeHumanLikeness } from "./human-likeness.js";

export { UNICODE_CATEGORIES, AI_SIGN_CATEGORIES, DEFAULT_UNICODE_OPTIONS, DEFAULT_HUMANIZE_OPTIONS };
export { computeReadability } from "./readability.js";
export { computeHumanLikeness } from "./human-likeness.js";
export { buildAuditTrail, auditToMarkdown, auditToText } from "./audit.js";
export { diffText, diffToHtml, diffToUnified } from "./diff.js";
export { buildDocx } from "./docx-writer.js";

export const DEFAULT_PIPELINE_OPTIONS = {
  unicode: { ...DEFAULT_UNICODE_OPTIONS },
  humanize: { ...DEFAULT_HUMANIZE_OPTIONS }
};

/**
 * Run complete inspection + cleaning + WP:AISIGNS humanization, then attach
 * readability metrics, a human-likeness score, and a structured change log.
 */
export function runHumanizerPipeline(rawText, options = {}) {
  const unicodeOpts = { ...DEFAULT_UNICODE_OPTIONS, ...(options.unicode || {}) };
  const humanizeOpts = { ...DEFAULT_HUMANIZE_OPTIONS, ...(options.humanize || {}) };

  const unicodeAnalysis = analyzeUnicode(rawText);
  const unicodeCleaned = cleanUnicode(rawText, unicodeOpts, unicodeAnalysis);
  const proseResult = humanizeProse(unicodeCleaned.text, humanizeOpts);

  const readabilityBefore = computeReadability(rawText);
  const readabilityAfter = computeReadability(proseResult.text);
  const humanLikenessBefore = computeHumanLikeness({
    aiTellScore: proseResult.beforeAnalysis.score,
    readability: readabilityBefore
  });
  const humanLikenessAfter = computeHumanLikeness({
    aiTellScore: proseResult.afterAnalysis.score,
    readability: readabilityAfter
  });

  return {
    originalText: rawText,
    unicodeCleanedText: unicodeCleaned.text,
    humanizedText: proseResult.text,
    unicodeAnalysis,
    unicodeStats: {
      removed: unicodeCleaned.removed,
      replaced: unicodeCleaned.replaced
    },
    aiSignsBefore: proseResult.beforeAnalysis,
    aiSignsAfter: proseResult.afterAnalysis,
    proseChanges: proseResult.changes,
    proseChangeLog: proseResult.changeLog || [],
    readabilityBefore,
    readabilityAfter,
    humanLikenessBefore,
    humanLikenessAfter
  };
}
