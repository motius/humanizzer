/**
 * Humanizzer — Word-by-Word Legible Typewriter Engine
 *
 * Types cleaned, humanized prose word by word at a comfortable, legible pace
 * while strictly guaranteeing that ANY file finishes in less than 1 hour
 * (< 55 minutes hard cap = 3,300,000 ms).
 *
 * Pure ES module, zero dependencies; works in any browser and Node.js.
 */

export const MAX_TYPING_DURATION_MS = 55 * 60 * 1000; // 55 min (strictly < 1 hour)

export const SPEED_PRESETS = {
  legible: { label: "Legible (160 WPM)", wpm: 160 },
  brisk: { label: "Brisk (300 WPM)", wpm: 300 },
  fast: { label: "Fast (600 WPM)", wpm: 600 },
  timed: { label: "Custom duration (< 1 hr)", wpm: 180 }
};

/**
 * Split text into word tokens while preserving exact whitespace & newlines so
 * joining all tokens reconstructs the original text byte-for-byte.
 */
export function tokenizeForTyping(text) {
  if (typeof text !== "string" || !text.length) return [];
  const matches = text.match(/^\s+|\S+\s*/g);
  return matches ? matches : [text];
}

/**
 * Compute per-step delays so typing runs word by word, reads naturally, and is
 * guaranteed to finish in strictly < 1 hour regardless of document size.
 */
export function computeTypingPlan(tokens, options = {}) {
  const mode = options.mode && SPEED_PRESETS[options.mode] ? options.mode : "legible";
  const targetMinutes = Math.min(55, Math.max(1, Number(options.targetMinutes) || 10));

  const totalTokens = tokens.length;
  if (totalTokens === 0) {
    return {
      batches: [],
      wordCount: 0,
      estimatedTotalMs: 0,
      effectiveWpm: 0,
      autoCapped: false,
      batchSize: 1
    };
  }

  let baseMsPerWord;
  if (mode === "timed") {
    baseMsPerWord = (targetMinutes * 60 * 1000) / totalTokens;
  } else {
    baseMsPerWord = 60000 / SPEED_PRESETS[mode].wpm;
  }

  // Ensure even very large files complete strictly under 55 minutes (< 1 hour).
  let autoCapped = false;
  if (totalTokens * baseMsPerWord > MAX_TYPING_DURATION_MS) {
    baseMsPerWord = MAX_TYPING_DURATION_MS / totalTokens;
    autoCapped = true;
  }

  // Browsers clamp setTimeout around ~4-10ms; if a massive document needs < 12ms/word,
  // group minimal micro-batches of words so wall-clock time never slips past 1 hour.
  const MIN_TIMER_STEP_MS = 14;
  let batchSize = 1;
  if (baseMsPerWord < MIN_TIMER_STEP_MS) {
    batchSize = Math.ceil(MIN_TIMER_STEP_MS / Math.max(baseMsPerWord, 0.01));
  }

  const batches = [];
  for (let i = 0; i < totalTokens; i += batchSize) {
    const chunkTokens = tokens.slice(i, i + batchSize);
    const chunkText = chunkTokens.join("");
    const lastToken = chunkTokens[chunkTokens.length - 1];

    // Natural legibility cadence: pause subtly at commas, sentences, and paragraph breaks.
    let cadence = 1.0;
    if (/\n\s*\n/.test(lastToken)) cadence = 1.45;
    else if (/[.!?]["')\]]*\s*$/.test(lastToken)) cadence = 1.3;
    else if (/[,;:]\s*$/.test(lastToken)) cadence = 1.15;

    // Subtle deterministic variation (±10%) so it feels human without drifting past cap.
    const jitter = 0.9 + ((i * 37) % 21) * 0.01;
    let delayMs = Math.round(baseMsPerWord * chunkTokens.length * cadence * jitter);
    delayMs = Math.max(MIN_TIMER_STEP_MS, delayMs);

    batches.push({
      text: chunkText,
      wordsInBatch: chunkTokens.length,
      delayMs
    });
  }

  // Normalize delays if cadence pushed total estimated time above the < 1 hour cap.
  let estimatedTotalMs = batches.reduce((acc, b) => acc + b.delayMs, 0);
  if (estimatedTotalMs > MAX_TYPING_DURATION_MS) {
    const scale = MAX_TYPING_DURATION_MS / estimatedTotalMs;
    estimatedTotalMs = 0;
    for (const b of batches) {
      b.delayMs = Math.max(4, Math.floor(b.delayMs * scale));
      estimatedTotalMs += b.delayMs;
    }
    autoCapped = true;
  }

  const effectiveWpm = estimatedTotalMs > 0
    ? Math.round((totalTokens / estimatedTotalMs) * 60000)
    : 0;

  return {
    batches,
    wordCount: totalTokens,
    estimatedTotalMs,
    effectiveWpm,
    autoCapped,
    batchSize
  };
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

/**
 * Interactive word-by-word typing controller with pause, resume, skip, and live telemetry.
 */
export class TypewriterController {
  constructor({ onUpdate, onComplete } = {}) {
    this.onUpdate = onUpdate || (() => {});
    this.onComplete = onComplete || (() => {});
    this.timer = null;
    this.reset();
  }

  reset() {
    this.clearTimer();
    this.fullText = "";
    this.tokens = [];
    this.plan = null;
    this.batchIndex = 0;
    this.wordsTyped = 0;
    this.rendered = "";
    this.state = "idle"; // "idle" | "typing" | "paused" | "done"
    this.startedAt = 0;
    this.accumulatedMs = 0;
    this.options = { mode: "legible", targetMinutes: 10 };
  }

  clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  load(text, options = {}) {
    this.clearTimer();
    this.fullText = text || "";
    this.tokens = tokenizeForTyping(this.fullText);
    this.options = { ...this.options, ...options };
    this.plan = computeTypingPlan(this.tokens, this.options);
    this.batchIndex = 0;
    this.wordsTyped = 0;
    this.rendered = "";
    this.accumulatedMs = 0;
    this.startedAt = 0;
    this.state = this.tokens.length ? "paused" : "idle";
    return this.getSnapshot();
  }

  start(text, options = {}) {
    if (typeof text === "string") {
      this.load(text, options);
    }
    if (!this.plan || this.plan.batches.length === 0) {
      this.state = "done";
      this.onComplete("", this.getSnapshot());
      return;
    }
    this.state = "typing";
    this.startedAt = Date.now();
    this.scheduleNext();
  }

  pause() {
    if (this.state !== "typing") return;
    this.clearTimer();
    this.accumulatedMs += Date.now() - this.startedAt;
    this.state = "paused";
    this.onUpdate(this.rendered, this.getSnapshot());
  }

  resume() {
    if (this.state !== "paused" || !this.plan) return;
    if (this.batchIndex >= this.plan.batches.length) {
      this.skipToEnd();
      return;
    }
    this.state = "typing";
    this.startedAt = Date.now();
    this.scheduleNext();
  }

  updateSpeed(options = {}) {
    this.options = { ...this.options, ...options };
    if (!this.tokens.length) return this.getSnapshot();
    const wasTyping = this.state === "typing";
    if (wasTyping) this.clearTimer();

    const remainingTokens = this.tokens.slice(this.wordsTyped);
    const remainingPlan = computeTypingPlan(remainingTokens, this.options);
    this.plan = {
      ...remainingPlan,
      wordCount: this.tokens.length,
      batches: remainingPlan.batches
    };
    this.batchIndex = 0;

    if (wasTyping) this.scheduleNext();
    else this.onUpdate(this.rendered, this.getSnapshot());
    return this.getSnapshot();
  }

  skipToEnd() {
    this.clearTimer();
    if (this.state === "typing") {
      this.accumulatedMs += Date.now() - this.startedAt;
    }
    this.rendered = this.fullText;
    this.wordsTyped = this.tokens.length;
    if (this.plan) this.batchIndex = this.plan.batches.length;
    this.state = "done";
    const snap = this.getSnapshot();
    this.onUpdate(this.rendered, snap);
    this.onComplete(this.rendered, snap);
  }

  stop() {
    this.clearTimer();
    this.state = "idle";
  }

  scheduleNext() {
    if (this.state !== "typing" || !this.plan) return;
    if (this.batchIndex >= this.plan.batches.length) {
      this.skipToEnd();
      return;
    }
    const batch = this.plan.batches[this.batchIndex];
    this.timer = setTimeout(() => {
      this.rendered += batch.text;
      this.wordsTyped += batch.wordsInBatch;
      this.batchIndex++;

      if (this.batchIndex >= this.plan.batches.length) {
        this.rendered = this.fullText;
        this.wordsTyped = this.tokens.length;
        this.accumulatedMs += Date.now() - this.startedAt;
        this.state = "done";
        const snap = this.getSnapshot();
        this.onUpdate(this.rendered, snap);
        this.onComplete(this.rendered, snap);
      } else {
        this.onUpdate(this.rendered, this.getSnapshot());
        this.scheduleNext();
      }
    }, batch.delayMs);
  }

  getSnapshot() {
    const totalWords = this.tokens.length;
    const elapsedMs = this.state === "typing"
      ? this.accumulatedMs + (Date.now() - this.startedAt)
      : this.accumulatedMs;

    let remainingMs = 0;
    if (this.plan && this.batchIndex < this.plan.batches.length) {
      for (let i = this.batchIndex; i < this.plan.batches.length; i++) {
        remainingMs += this.plan.batches[i].delayMs;
      }
    }

    const percent = totalWords > 0 ? Math.min(100, Math.round((this.wordsTyped / totalWords) * 100)) : 0;
    return {
      state: this.state,
      wordsTyped: this.wordsTyped,
      totalWords,
      percent,
      elapsedMs,
      remainingMs,
      effectiveWpm: this.plan?.effectiveWpm || 0,
      autoCapped: Boolean(this.plan?.autoCapped)
    };
  }
}
