/**
 * Humanizzer — Unified Pipeline
 * Combines Unicode & paste sanitization with Wikipedia WP:AISIGNS humanization.
 */

import { analyzeUnicode, cleanUnicode, DEFAULT_UNICODE_OPTIONS, UNICODE_CATEGORIES } from "./unicode-cleaner.js";
import { analyzeAISigns, humanizeProse, DEFAULT_HUMANIZE_OPTIONS, AI_SIGN_CATEGORIES } from "./ai-signs.js";

export { UNICODE_CATEGORIES, AI_SIGN_CATEGORIES, DEFAULT_UNICODE_OPTIONS, DEFAULT_HUMANIZE_OPTIONS };

export const DEFAULT_PIPELINE_OPTIONS = {
  unicode: { ...DEFAULT_UNICODE_OPTIONS },
  humanize: { ...DEFAULT_HUMANIZE_OPTIONS }
};

/**
 * Run complete inspection + cleaning + WP:AISIGNS humanization.
 */
export function runHumanizerPipeline(rawText, options = {}) {
  const unicodeOpts = { ...DEFAULT_UNICODE_OPTIONS, ...(options.unicode || {}) };
  const humanizeOpts = { ...DEFAULT_HUMANIZE_OPTIONS, ...(options.humanize || {}) };

  const unicodeAnalysis = analyzeUnicode(rawText);
  const unicodeCleaned = cleanUnicode(rawText, unicodeOpts, unicodeAnalysis);
  const proseResult = humanizeProse(unicodeCleaned.text, humanizeOpts);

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
    proseChanges: proseResult.changes
  };
}
