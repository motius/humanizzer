/**
 * Humanizzer — Wikipedia "Signs of AI writing" (WP:AISIGNS) Detection & Humanizer Engine
 *
 * Document reference: https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing
 *
 * Inspects and rewrites prose patterns cataloged by WikiProject AI Cleanup:
 *   - WP:COLLABCOMM / WP:AICUTOFF : Chatbot preambles, outros, refusals, draft notes
 *   - WP:MARKDOWN / WP:OAICITE / WP:UTMSOURCE / WP:AIPLACEHOLDER : Markup & link leaks
 *   - WP:AIVOCAB / WP:AISYNTAX : Overused AI vocabulary & stiff synonyms
 *   - WP:AINOCOPULA : Copula avoidance ("serves as a", "stands as a", "boasts a")
 *   - WP:AILEGACY / WP:AIPUFFERY : Inflated legacy claims & brochure puffery
 *   - WP:SUPERFICIAL : Superficial "-ing" participle tack-ons
 *   - WP:AIPARALLEL : Negative parallelisms ("It's not just X, it's Y", "not only... but also...")
 *   - WP:DIDACTIC / WP:AIDISCLAIMER / WP:CONCLUSION / WP:FACESCHALLENGES : Hedging & canned summaries
 *   - WP:AIWEASEL / WP:RO3 : Vague attributions, false ranges & rule-of-three triads
 *
 * Pure ES module, deterministic, zero network calls, zero external dependencies.
 */

export const AI_SIGN_CATEGORIES = {
  chatbot: {
    label: "Chatbot framing",
    ref: "WP:COLLABCOMM",
    color: "red",
    why: "Conversational preambles, closing offers ('I hope this helps!'), knowledge cutoffs, and draft comments left behind by AI chats."
  },
  markup: {
    label: "Markup & citation leaks",
    ref: "WP:OAICITE / WP:UTMSOURCE",
    color: "red",
    why: "Internal citation tokens (contentReference), UTM tracking tags (?utm_source=chatgpt.com), return arrows, or unfilled placeholders."
  },
  vocabulary: {
    label: "AI vocabulary",
    ref: "WP:AIVOCAB",
    color: "amber",
    why: "Statistically overrepresented LLM words (delve, tapestry, pivotal, underscore, showcase, vibrant, intricate, leverage) and stiff synonyms."
  },
  copula: {
    label: "Copula avoidance",
    ref: "WP:AINOCOPULA",
    color: "blue",
    why: "Replacing plain 'is / are / has' with flowery substitutes like 'serves as a', 'stands as a', 'boasts', or 'features'."
  },
  puffery: {
    label: "Puffery & legacy claims",
    ref: "WP:AILEGACY / WP:AIPUFFERY",
    color: "amber",
    why: "Inflated significance statements ('marking a pivotal moment', 'serves as a testament to', 'nestled in the heart of')."
  },
  superficial: {
    label: "Superficial -ing clauses",
    ref: "WP:SUPERFICIAL",
    color: "blue",
    why: "Tacked-on participle phrases at sentence ends (', highlighting its importance...', ', underscoring its role...')."
  },
  parallelism: {
    label: "Negative parallelisms",
    ref: "WP:AIPARALLEL",
    color: "amber",
    why: "Rhetorical 'It is not just X, it is Y' or 'not only X, but also Y' reframes."
  },
  hedging: {
    label: "Hedging & canned summaries",
    ref: "WP:DIDACTIC / WP:CONCLUSION",
    color: "blue",
    why: "Didactic notes ('It is important to note'), formulaic summaries ('In conclusion,'), and 'Despite these challenges' templates."
  },
  weasel: {
    label: "Weasel & rule of three",
    ref: "WP:AIWEASEL / WP:RO3",
    color: "green",
    why: "Vague attributions ('Experts argue', 'Observers have noted') and repetitive three-item adjective/noun triads."
  }
};

export const DEFAULT_HUMANIZE_OPTIONS = {
  tone: "balanced", // "balanced" | "conversational" | "encyclopedic"
  stripChatbotFraming: true,
  cleanMarkupAndUrls: true,
  simplifyVocabulary: true,
  fixCopulaAvoidance: true,
  toneDownPuffery: true,
  trimSuperficialClauses: true,
  flattenParallelisms: true,
  cleanHedgingAndSummaries: true,
  softenWeaselPhrases: true,
  naturalContractions: false // auto-enabled in "conversational" tone
};

/**
 * Preserve original casing style when substituting a phrase.
 */
function matchCase(source, replacement) {
  if (!source || !replacement) return replacement;
  if (source === source.toUpperCase() && /[A-Z]/.test(source)) {
    return replacement.toUpperCase();
  }
  if (/^[A-Z]/.test(source)) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

/**
 * Split text into protected spans (fenced code blocks, inline code, URLs) and
 * editable prose segments so code and links aren't rewritten accidentally.
 */
function splitProtectedSegments(text) {
  const tokenRe = /(```[\s\S]*?```|`[^`\n]+`|https?:\/\/[^\s<>"')\]]+)/g;
  const segments = [];
  let last = 0;
  for (const m of text.matchAll(tokenRe)) {
    if (m.index > last) {
      segments.push({ type: "prose", text: text.slice(last, m.index), start: last });
    }
    const kind = m[0].startsWith("http") ? "url" : "code";
    segments.push({ type: kind, text: m[0], start: m.index });
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    segments.push({ type: "prose", text: text.slice(last), start: last });
  }
  return segments;
}

/**
 * Clean AI tracking query parameters from URLs (WP:UTMSOURCE).
 */
function cleanTrackingUrl(url) {
  try {
    const u = new URL(url);
    const trackingKeys = ["utm_source", "referrer", "ref"];
    let changed = false;
    for (const k of trackingKeys) {
      const v = u.searchParams.get(k);
      if (v && /^(openai|chatgpt\.com|copilot\.com|grok\.com|perplexity\.ai)$/i.test(v)) {
        u.searchParams.delete(k);
        changed = true;
      }
    }
    return changed ? u.toString() : url;
  } catch {
    return url.replace(/([?&])(utm_source=(?:openai|chatgpt\.com|copilot\.com)|referrer=grok\.com)(&|$)/gi, (_, p1, __, p3) => (p3 ? p1 : ""));
  }
}

/**
 * Rule definitions used for both inspection (detection) and prose rewriting.
 * Order matters: longer multi-word patterns run before single-word vocabulary swaps.
 */
const DETECTION_AND_REWRITE_RULES = [
  // ---- 1. Chatbot communication & cutoff disclaimers (WP:COLLABCOMM / WP:AICUTOFF) ----
  {
    id: "collab-preamble",
    category: "chatbot",
    ref: "WP:COLLABCOMM",
    note: "Chatbot conversational preamble.",
    pattern: /^(?:Certainly!?|Of course!?|Sure(?: thing)?!?|Absolutely!?|Great question!?|You['’]?re absolutely right!?)\s*(?:Here(?:['’]?s| is)\s+(?:a|an|the)\s+[^\n.!?]{0,80}[:.]\s*)?/gim,
    replace: ""
  },
  {
    id: "collab-here-is",
    category: "chatbot",
    ref: "WP:COLLABCOMM",
    note: "Chatbot response intro phrase.",
    pattern: /^(?:Here(?:['’]?s| is)\s+(?:a|an|the)\s+(?:comprehensive|detailed|neutral|revised|polished|in-depth|concise|Wikipedia-style)?\s*(?:overview|summary|breakdown|article|draft|essay|paraphrase|version|text|list)[^:\n]*:\s*)/gim,
    replace: ""
  },
  {
    id: "collab-outro",
    category: "chatbot",
    ref: "WP:COLLABCOMM",
    note: "Chatbot closing pleasantry.",
    pattern: /(?:^|\n|[.!?]\s+)(?:I hope (?:this|you find this)[^.!?\n]*(?:helps|helpful|informative|engaging)[.!]*\s*(?:(?:If you have any (?:more |further )?questions[^.!?\n]*[.,!]?\s*)?(?:feel free to ask|let me know(?: if you need anything else| if you['’]?d like[^.!?\n]*)?|would you like (?:me to|help)[^?\n]*\??|is there anything else[^?\n]*\??)[.!?]*\s*)*|(?:If you have any (?:more |further )?questions[^.!?\n]*[.,!]?\s*)?(?:feel free to ask|let me know(?: if you need anything else| if you['’]?d like[^.!?\n]*)?|would you like (?:me to|help)[^?\n]*\??|is there anything else[^?\n]*\??)[.!?]*\s*)$/gim,
    replace: (m) => (/^[.!?]\s+/.test(m) ? m.charAt(0) : "")
  },
  {
    id: "collab-ai-selfref",
    category: "chatbot",
    ref: "WP:COLLABCOMM",
    note: "AI assistant self-reference / prompt refusal.",
    pattern: /\bAs an (?:AI|artificial intelligence)(?: language)? model,\s*/gi,
    replace: ""
  },
  {
    id: "collab-cutoff",
    category: "chatbot",
    ref: "WP:AICUTOFF",
    note: "Model knowledge-cutoff disclaimer.",
    pattern: /\bAs of my last (?:knowledge|training) update(?:\s+in\s+[A-Za-z]+\s+\d{4})?,?\s*/gi,
    replace: ""
  },
  {
    id: "collab-html-note",
    category: "chatbot",
    ref: "WP:COLLABCOMM",
    note: "Chatbot editorial/submission note inside HTML comment.",
    pattern: /<!--[\s\S]*?(?:SUBMISSION NOTES|WIKIPEDIA DRAFT|Add if available|once confirmed|before publishing|source audit|Verify|Confirm)[\s\S]*?-->/gi,
    replace: ""
  },

  // ---- 2. Markup & citation leaks (WP:OAICITE / WP:MARKDOWN / WP:AIPLACEHOLDER) ----
  {
    id: "markup-oaicite",
    category: "markup",
    ref: "WP:OAICITE",
    note: "Unrendered ChatGPT citation token.",
    pattern: /\s*contentReference\[oaicite:\d+\](?:\{[^}]*\})?/g,
    replace: ""
  },
  {
    id: "markup-private-use-cite",
    category: "markup",
    ref: "WP:OAICITE",
    note: "Chatbot private-use citation delimiter.",
    pattern: /\uE200[^\uE201]*\uE201/g,
    replace: ""
  },
  {
    id: "markup-footnote-arrow",
    category: "markup",
    ref: "WP:AICITESTYLE",
    note: "Copied chatbot footnote back-arrow.",
    pattern: /\s*↩(?:\^?\d+)?/g,
    replace: ""
  },
  {
    id: "markup-emoji-bullet",
    category: "markup",
    ref: "WP:AIEMOJI",
    note: "Decorative emoji prefix on heading or bullet.",
    pattern: /^([ \t]*(?:#{1,6}|[-*+])\s*)(?:[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?\s*)+/gmu,
    replace: "$1"
  },
  {
    id: "markup-placeholder-url",
    category: "markup",
    ref: "WP:AIPLACEHOLDER",
    note: "Unfilled AI URL/date placeholder.",
    pattern: /\b(?:INSERT_[A-Z0-9_]+|PASTE_[A-Z0-9_]+|20\d{2}-[Xx]{2}-[Xx]{2})\b/g,
    replace: null // inspect & flag, don't silently fabricate URLs
  },

  // ---- 3. Puffery & undue significance (WP:AILEGACY / WP:AIPUFFERY) ----
  {
    id: "puffery-testament",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Formulaic 'serves/stands as a testament to' significance claim.",
    pattern: /\b(?:serves|stands)\s+as\s+an?\s+(?:enduring\s+|lasting\s+)?testament\s+to\b/gi,
    replace: (m) => matchCase(m, "reflects")
  },
  {
    id: "puffery-is-testament",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Formulaic 'is a testament to' phrase.",
    pattern: /\bis\s+an?\s+(?:enduring\s+|lasting\s+)?testament\s+to\b/gi,
    replace: (m) => matchCase(m, "shows")
  },
  {
    id: "puffery-pivotal-moment",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Inflated legacy phrasing ('marking a pivotal moment').",
    pattern: /\b(?:marking|marked)\s+a\s+(?:pivotal|watershed|defining|historic)\s+(?:moment|milestone|turning point)\s+in\b/gi,
    replace: (m) => matchCase(m, "becoming an important step in")
  },
  {
    id: "puffery-significant-shift",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Generic 'represented a significant shift' phrasing.",
    pattern: /\brepresented\s+a\s+significant\s+shift\s+(?:toward|towards|in)\b/gi,
    replace: (m) => matchCase(m, "marked a move toward")
  },
  {
    id: "puffery-role",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Overused 'plays a pivotal/crucial/vital role' trope.",
    pattern: /\b(play|plays|played|playing)\s+a\s+(?:pivotal|crucial|vital|key|central)\s+role\s+in\b/gi,
    replace: (m, v) => {
      const vl = v.toLowerCase();
      if (vl === "plays") return matchCase(m, "is important in");
      if (vl === "played") return matchCase(m, "was important in");
      if (vl === "playing") return matchCase(m, "being important in");
      return matchCase(m, "matter in");
    }
  },
  {
    id: "puffery-indelible-mark",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Cliché 'indelible mark' significance puffery.",
    pattern: /\b(?:left|leaving|leaves)\s+an\s+indelible\s+mark\s+on\b/gi,
    replace: (m) => matchCase(m, "shaped")
  },
  {
    id: "puffery-nestled",
    category: "puffery",
    ref: "WP:AIPUFFERY",
    note: "Brochure-style 'nestled in the heart of' puffery.",
    pattern: /\bnestled\s+(?:within|in)(?:\s+the\s+(?:heart|scenic|picturesque)\s+of)?\b/gi,
    replace: (m) => matchCase(m, "located in")
  },
  {
    id: "puffery-rich-tapestry",
    category: "puffery",
    ref: "WP:AIPUFFERY",
    note: "Cliché 'rich tapestry of' phrase.",
    pattern: /\b(?:a|the)\s+rich\s+tapestry\s+of\b/gi,
    replace: (m) => matchCase(m, m.toLowerCase().startsWith("the") ? "the mix of" : "a mix of")
  },
  {
    id: "puffery-evolving-landscape",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Generic 'ever-evolving/evolving landscape' trope.",
    pattern: /\b(?:an|the)\s+(?:ever[- ]evolving|rapidly[- ]evolving|evolving|dynamic|vibrant)\s+(?:digital\s+|culinary\s+|cultural\s+|political\s+|tech\s+)?landscape\b/gi,
    replace: (m) => matchCase(m, m.toLowerCase().startsWith("the") ? "the changing field" : "a changing field")
  },
  {
    id: "puffery-broader-movement",
    category: "puffery",
    ref: "WP:AILEGACY",
    note: "Vague 'part of a broader movement/trend' claim.",
    pattern: /\b(?:forms\s+part\s+of\s+the\+wider|is\s+part\s+of\s+a\+broader)\s+(?:movement|trend|shift|effort|history)\b/gi,
    replace: (m) => matchCase(m, "fits into the wider trend")
  },
  {
    id: "puffery-shaped-discussions",
    category: "puffery",
    ref: "WP:ITSHAPESDISCUSSIONS",
    note: "Formulaic 'shaped discussions/debates about' claim.",
    pattern: /\b(?:have|has)\s+shaped\s+(?:emerging\s+)?(?:policy\s+)?(?:conversations|discussions|debates)\s+about\b/gi,
    replace: (m) => matchCase(m, "sparked talk about")
  },

  // ---- 4. Copula avoidance (WP:AINOCOPULA) ----
  {
    id: "copula-serves-as",
    category: "copula",
    ref: "WP:AINOCOPULA",
    note: "Copula avoidance ('serves/stands/functions/operates as').",
    pattern: /\b(serves|stands|acts|functions|operates)\s+as\s+(an?|the)\b/gi,
    replace: (m, verb, art) => {
      const vl = verb.toLowerCase();
      if (vl === "operates" || vl === "functions") return matchCase(m, `works as ${art.toLowerCase()}`);
      return matchCase(m, `is ${art.toLowerCase()}`);
    }
  },
  {
    id: "copula-served-as",
    category: "copula",
    ref: "WP:AINOCOPULA",
    note: "Past-tense copula avoidance ('served/stood as').",
    pattern: /\b(served|stood|acted|functioned|operated)\s+as\s+(an?|the)\b/gi,
    replace: (m, verb, art) => {
      const vl = verb.toLowerCase();
      if (vl === "operated" || vl === "functioned") return matchCase(m, `worked as ${art.toLowerCase()}`);
      return matchCase(m, `was ${art.toLowerCase()}`);
    }
  },
  {
    id: "copula-distinction",
    category: "copula",
    ref: "WP:AINOCOPULA",
    note: "Wordy 'holds the distinction of being' copula substitute.",
    pattern: /\bholds\s+the\s+distinction\s+of\s+being\b/gi,
    replace: (m) => matchCase(m, "is")
  },
  {
    id: "copula-boasts",
    category: "copula",
    ref: "WP:AINOCOPULA",
    note: "Marketing-style 'boasts a' instead of 'has a'.",
    pattern: /\bboasts\s+(an?|the|over|more\s+than)\b/gi,
    replace: (m, tail) => matchCase(m, `has ${tail.toLowerCase()}`)
  },

  // ---- 5. Superficial "-ing" participle clauses (WP:SUPERFICIAL) ----
  {
    id: "superficial-ing-tail",
    category: "superficial",
    ref: "WP:SUPERFICIAL",
    note: "Tacked-on superficial '-ing' analysis clause at sentence end.",
    pattern: /,\s+(?:further\s+)?(?:highlighting|underscoring|emphasizing|reflecting|symbolizing|showcasing|demonstrating|illustrating|fostering)\s+(?:its|their|the)\s+(?:ongoing\s+|continued\s+|enduring\s+|lasting\s+)?(?:importance|significance|relevance|role|impact|value|legacy|influence|commitment)\b[^.!?]*(?=[.!?])/gi,
    replace: ""
  },
  {
    id: "superficial-ensuring-tail",
    category: "superficial",
    ref: "WP:SUPERFICIAL",
    note: "Superficial ', ensuring that...' or ', contributing to...' wrap-up.",
    pattern: /,\s+(?:thereby\s+)?(?:ensuring\s+(?:that\s+)?(?:it|they)\s+remains?|contributing\s+to\s+the\s+(?:broader|overall|socio-economic)\s+[a-z\s-]{3,30})(?=[.!?])/gi,
    replace: ""
  },

  // ---- 6. Negative parallelisms (WP:AIPARALLEL) ----
  {
    id: "parallel-not-just",
    category: "parallelism",
    ref: "WP:AIPARALLEL",
    note: "Formulaic 'not just X, it's Y' negative parallelism.",
    pattern: /\b(it|this|that)\s+(is|isn['’]?t|is\s+not|was|wasn['’]?t|was\s+not)\s+(?:not\s+)?(?:just|merely|simply)\s+([^,;.—–\n]{2,70}?)\s*(?:,|;|—|--)\s*(?:it['’]?s|it\s+is|but(?:\s+also)?(?:\s+it['’]?s|\s+a)?)\s+/gi,
    replace: (m, subj, verb, firstPart) => {
      const past = /was/i.test(verb);
      const cop = past ? "was" : "is";
      const lead = matchCase(subj, subj.toLowerCase());
      return `${lead} ${cop} both ${firstPart.trim()} and `;
    }
  },
  {
    id: "parallel-not-only-but-also",
    category: "parallelism",
    ref: "WP:AIPARALLEL",
    note: "'Not only X, but also Y' parallelism.",
    pattern: /\bnot\s+only\s+([^,;.\n]{2,80}?)\s*,\s*but\s+also\s+/gi,
    replace: (m, first) => matchCase(m, `both ${first.trim()} and `)
  },

  // ---- 7. Didactic disclaimers, hedging & canned summaries (WP:DIDACTIC / WP:AIDISCLAIMER / WP:CONCLUSION) ----
  {
    id: "hedging-important-note",
    category: "hedging",
    ref: "WP:DIDACTIC",
    note: "Didactic disclaimer ('It is important to note that').",
    pattern: /(?:However,\s*)?\bIt\s+(?:is|['’]s)\s+(?:important|crucial|essential|worth)\s+(?:to\s+note|noting|to\s+remember|keeping\s+in\s+mind)\s+that\s+/gi,
    replace: (m) => (m.toLowerCase().startsWith("however") ? "Still, " : "")
  },
  {
    id: "hedging-conclusion",
    category: "hedging",
    ref: "WP:CONCLUSION",
    note: "Compulsive summary opener ('In conclusion / In summary / Overall').",
    pattern: /(^|\n\n|\n)\s*(?:In\s+(?:conclusion|summary)|To\s+summarize|Overall),\s+/gim,
    replace: "$1"
  },
  {
    id: "hedging-despite-challenges",
    category: "hedging",
    ref: "WP:FACESCHALLENGES",
    note: "Outline-style 'Despite these challenges,' transition.",
    pattern: /\bDespite\s+(?:these|such|numerous)\s+challenges,\s*/gi,
    replace: "Even so, "
  },
  {
    id: "hedging-available-info",
    category: "hedging",
    ref: "WP:AIDISCLAIMER",
    note: "Source-availability hedging disclaimer.",
    pattern: /\bWhile\s+specific\s+(?:details|information)\s+(?:are|is)\s+(?:limited|scarce|not\s+(?:widely|extensively)\s+(?:available|documented))[^,]*,\s*/gi,
    replace: ""
  },

  // ---- 8. Vague weasel attributions & Rule of Three (WP:AIWEASEL / WP:RO3) ----
  {
    id: "weasel-experts",
    category: "weasel",
    ref: "WP:AIWEASEL",
    note: "Vague unattributed generalization ('Experts argue / Observers have noted').",
    pattern: /\b(?:Experts|Critics|Observers|Analysts|Scholars|Researchers)\s+(?:have\s+)?(?:noted|argued|suggested|pointed\s+out|observed)\s+that\b/gi,
    replace: (m) => matchCase(m, "many people say")
  },
  {
    id: "weasel-industry-reports",
    category: "weasel",
    ref: "WP:AIWEASEL",
    note: "Vague 'Industry reports suggest' attribution.",
    pattern: /\bIndustry\s+reports\s+(?:suggest|indicate|show)\s+that\b/gi,
    replace: (m) => matchCase(m, "reports show")
  },
  {
    id: "weasel-rule-of-three",
    category: "weasel",
    ref: "WP:RO3",
    note: "Rule-of-three triad pattern (X, Y, and Z) — flagged for review.",
    pattern: /\b([a-z]{3,18}),\s+([a-z]{3,18}),\s+and\s+([a-z]{3,18})\b/g,
    replace: null // flagged in inspector without breaking intentional lists
  },

  // ---- 9. Overused AI vocabulary & stiff synonyms (WP:AIVOCAB / WP:AISYNTAX) ----
  {
    id: "vocab-additionally",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Sentence-initial 'Additionally,' overuse.",
    pattern: /(^|[.!?]\s+|\n)Additionally,\s+/g,
    replace: "$1Also, "
  },
  {
    id: "vocab-furthermore",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Sentence-initial 'Furthermore,' / 'Moreover,' formality.",
    pattern: /(^|[.!?]\s+|\n)(?:Furthermore|Moreover),\s+/g,
    replace: "$1On top of that, "
  },
  {
    id: "vocab-delve",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Signature AI word 'delve'.",
    pattern: /\b(delve|delves|delved|delving)\b(?:\s+into)?/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "delves") return matchCase(m, "looks into");
      if (wl === "delved") return matchCase(m, "looked into");
      if (wl === "delving") return matchCase(m, "looking into");
      return matchCase(m, "look into");
    }
  },
  {
    id: "vocab-underscore",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb 'underscore'.",
    pattern: /\b(underscore|underscores|underscored|underscoring)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "underscores") return matchCase(m, "highlights");
      if (wl === "underscored") return matchCase(m, "highlighted");
      if (wl === "underscoring") return matchCase(m, "highlighting");
      return matchCase(m, "highlight");
    }
  },
  {
    id: "vocab-foster",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb 'foster'.",
    pattern: /\b(foster|fosters|fostered|fostering)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "fosters") return matchCase(m, "encourages");
      if (wl === "fostered") return matchCase(m, "encouraged");
      if (wl === "fostering") return matchCase(m, "encouraging");
      return matchCase(m, "encourage");
    }
  },
  {
    id: "vocab-showcase",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb/noun 'showcase'.",
    pattern: /\b(showcase|showcases|showcased|showcasing)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "showcases") return matchCase(m, "shows");
      if (wl === "showcased") return matchCase(m, "showed");
      if (wl === "showcasing") return matchCase(m, "showing");
      return matchCase(m, "show");
    }
  },
  {
    id: "vocab-leverage",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Corporate/AI verb 'leverage'.",
    pattern: /\b(leverage|leverages|leveraged|leveraging)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "leverages") return matchCase(m, "uses");
      if (wl === "leveraged") return matchCase(m, "used");
      if (wl === "leveraging") return matchCase(m, "using");
      return matchCase(m, "use");
    }
  },
  {
    id: "vocab-utilize",
    category: "vocabulary",
    ref: "WP:AISYNTAX",
    note: "Stiff synonym 'utilize' instead of 'use'.",
    pattern: /\b(utilize|utilizes|utilized|utilizing)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "utilizes") return matchCase(m, "uses");
      if (wl === "utilized") return matchCase(m, "used");
      if (wl === "utilizing") return matchCase(m, "using");
      return matchCase(m, "use");
    }
  },
  {
    id: "vocab-garner",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb 'garner'.",
    pattern: /\b(garner|garners|garnered|garnering)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "garners") return matchCase(m, "gains");
      if (wl === "garnered") return matchCase(m, "gained");
      if (wl === "garnering") return matchCase(m, "gaining");
      return matchCase(m, "gain");
    }
  },
  {
    id: "vocab-bolster",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb 'bolster'.",
    pattern: /\b(bolster|bolsters|bolstered|bolstering)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "bolsters") return matchCase(m, "supports");
      if (wl === "bolstered") return matchCase(m, "supported");
      if (wl === "bolstering") return matchCase(m, "supporting");
      return matchCase(m, "support");
    }
  },
  {
    id: "vocab-enhance",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI verb 'enhance'.",
    pattern: /\b(enhance|enhances|enhanced|enhancing)\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "enhances") return matchCase(m, "improves");
      if (wl === "enhanced") return matchCase(m, "improved");
      if (wl === "enhancing") return matchCase(m, "improving");
      return matchCase(m, "improve");
    }
  },
  {
    id: "vocab-pivotal",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'pivotal'.",
    pattern: /\bpivotal\b/gi,
    replace: (m) => matchCase(m, "key")
  },
  {
    id: "vocab-crucial",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'crucial'.",
    pattern: /\bcrucial\b/gi,
    replace: (m) => matchCase(m, "important")
  },
  {
    id: "vocab-intricate",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI word 'intricate / intricacies'.",
    pattern: /\b(intricate|intricacies)\b/gi,
    replace: (m, w) => matchCase(m, w.toLowerCase() === "intricacies" ? "details" : "complex")
  },
  {
    id: "vocab-meticulous",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI word 'meticulous / meticulously'.",
    pattern: /\b(meticulously|meticulous)\b/gi,
    replace: (m, w) => matchCase(m, w.toLowerCase() === "meticulously" ? "carefully" : "careful")
  },
  {
    id: "vocab-multifaceted",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'multifaceted'.",
    pattern: /\bmultifaceted\b/gi,
    replace: (m) => matchCase(m, "varied")
  },
  {
    id: "vocab-robust",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'robust'.",
    pattern: /\brobust\b/gi,
    replace: (m) => matchCase(m, "strong")
  },
  {
    id: "vocab-vibrant",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'vibrant'.",
    pattern: /\bvibrant\b/gi,
    replace: (m) => matchCase(m, "lively")
  },
  {
    id: "vocab-enduring",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI adjective 'enduring'.",
    pattern: /\benduring\b/gi,
    replace: (m) => matchCase(m, "lasting")
  },
  {
    id: "vocab-interplay",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI noun 'interplay'.",
    pattern: /\binterplay\b/gi,
    replace: (m) => matchCase(m, "interaction")
  },
  {
    id: "vocab-deep-dive",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI phrase 'deep dive'.",
    pattern: /\bdeep dive\b/gi,
    replace: (m) => matchCase(m, "closer look")
  },
  {
    id: "vocab-align-with",
    category: "vocabulary",
    ref: "WP:AIVOCAB",
    note: "Overused AI phrase 'align with'.",
    pattern: /\b(align|aligns|aligned|aligning)\s+with\b/gi,
    replace: (m, w) => {
      const wl = w.toLowerCase();
      if (wl === "aligns") return matchCase(m, "matches");
      if (wl === "aligned") return matchCase(m, "matched");
      if (wl === "aligning") return matchCase(m, "matching");
      return matchCase(m, "match");
    }
  },
  {
    id: "vocab-authored",
    category: "vocabulary",
    ref: "WP:AISYNTAX",
    note: "Stiff synonym 'authored' instead of 'wrote'.",
    pattern: /\bauthored\b/gi,
    replace: (m) => matchCase(m, "wrote")
  },
  {
    id: "vocab-relocated",
    category: "vocabulary",
    ref: "WP:AISYNTAX",
    note: "Stiff synonym 'relocated' instead of 'moved'.",
    pattern: /\brelocated\b/gi,
    replace: (m) => matchCase(m, "moved")
  },
  {
    id: "vocab-commenced",
    category: "vocabulary",
    ref: "WP:AISYNTAX",
    note: "Stiff synonym 'commenced' instead of 'started'.",
    pattern: /\bcommenced\b/gi,
    replace: (m) => matchCase(m, "started")
  }
];

const CONTRACTION_RULES = [
  [/\b(I|you|we|they)\s+are\b/gi, (m, p) => `${p}'re`],
  [/\b(it|that|there|here|what|who)\s+is\b/gi, (m, p) => `${p}'s`],
  [/\b(do)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(does)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(did)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(is)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(are)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(was)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(were)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(have)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(has)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(would)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(could)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\b(should)\s+not\b/gi, (m, p) => `${p}n't`],
  [/\bcannot\b/gi, (m) => matchCase(m, "can't")],
  [/\bwill\s+not\b/gi, (m) => matchCase(m, "won't")]
];

/**
 * Fix English indefinite articles ("a" vs "an") after word substitutions, e.g.
 * "an complex" -> "a complex", "a important" -> "an important".
 */
function fixIndefiniteArticles(text) {
  return text
    .replace(/\b(an)\s+([bcdfghjklmnpqrstvwxyz][a-z]*)\b/gi, (m, art, word) => {
      // Keep "an hour", "an honor", "an honest", "an heir"
      if (/^(?:hour|honor|honour|honest|heir)/i.test(word)) return m;
      return `${matchCase(art, "a")} ${word}`;
    })
    .replace(/\b(a)\s+([aeiou][a-z]*)\b/gi, (m, art, word) => {
      // Keep "a user", "a university", "a unit", "a unique", "a one", "a European"
      if (/^(?:uni|use|user|useful|usual|euro|one|once)/i.test(word)) return m;
      return `${matchCase(art, "an")} ${word}`;
    });
}

/**
 * Tidy spacing and punctuation edges left after phrase removals.
 */
function tidySentencePunctuation(text) {
  return text
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,;:])\1+/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    // Re-capitalize start of text or after sentence-ending punctuation if a leading filler was stripped
    .replace(/(^|[.!?]\s+|\n\n)([a-z])/g, (_, pre, ch) => pre + ch.toUpperCase())
    .trim();
}

/**
 * Compute a heuristic WP:AISIGNS density score (0..100).
 * Not a claim of authorship certainty; reflects pattern density per 100 words.
 */
export function computeAiTellScore(text, findings) {
  const words = (text.trim().match(/\S+/g) || []).length;
  if (!words) return 0;
  let weighted = 0;
  for (const f of findings) {
    if (f.category === "chatbot" || f.category === "markup") weighted += 14;
    else if (f.category === "puffery" || f.category === "superficial" || f.category === "parallelism") weighted += 10;
    else if (f.category === "hedging" || f.category === "copula") weighted += 8;
    else if (f.category === "vocabulary") weighted += 6;
    else weighted += 4;
  }
  const normalized = Math.round((weighted / Math.max(words, 20)) * 100);
  return Math.min(100, Math.max(0, normalized));
}

/**
 * Inspect text against WP:AISIGNS rules without altering it.
 */
export function analyzeAISigns(text) {
  const counts = {};
  for (const key of Object.keys(AI_SIGN_CATEGORIES)) counts[key] = 0;
  if (typeof text !== "string" || !text.length) {
    return { findings: [], counts, score: 0 };
  }

  const findings = [];
  const segments = splitProtectedSegments(text);

  for (const seg of segments) {
    if (seg.type === "code") continue;
    if (seg.type === "url") {
      const m = seg.text.match(/[?&](utm_source=(?:openai|chatgpt\.com|copilot\.com)|referrer=grok\.com)/i);
      if (m) {
        findings.push({
          index: seg.start + m.index,
          length: m[0].length,
          match: m[0],
          category: "markup",
          ruleId: "markup-utm-source",
          ref: "WP:UTMSOURCE",
          note: "AI chatbot tracking parameter inside URL."
        });
        counts.markup++;
      }
      continue;
    }

    for (const r of DETECTION_AND_REWRITE_RULES) {
      const re = new RegExp(r.pattern.source, r.pattern.flags);
      for (const m of seg.text.matchAll(re)) {
        if (!m[0]) continue;
        findings.push({
          index: seg.start + m.index,
          length: m[0].length,
          match: m[0],
          category: r.category,
          ruleId: r.id,
          ref: r.ref,
          note: r.note
        });
        counts[r.category]++;
      }
    }
  }

  // Deduplicate overlapping spans (keep earlier / more specific finding)
  findings.sort((a, b) => a.index - b.index || b.length - a.length);
  const deduped = [];
  let lastEnd = -1;
  for (const f of findings) {
    if (f.index >= lastEnd) {
      deduped.push(f);
      lastEnd = f.index + f.length;
    }
  }

  // Recount on deduped list
  for (const key of Object.keys(AI_SIGN_CATEGORIES)) counts[key] = 0;
  for (const f of deduped) counts[f.category]++;

  return {
    findings: deduped,
    counts,
    score: computeAiTellScore(text, deduped)
  };
}

/**
 * Humanize prose using WP:AISIGNS rules while protecting code & URLs.
 */
export function humanizeProse(text, options = {}) {
  if (typeof text !== "string" || !text.length) {
    return {
      text: "",
      changes: 0,
      changeLog: [],
      beforeAnalysis: analyzeAISigns(""),
      afterAnalysis: analyzeAISigns("")
    };
  }

  const opts = { ...DEFAULT_HUMANIZE_OPTIONS, ...options };
  if (opts.tone === "conversational") {
    opts.naturalContractions = true;
  }

  const enabledCategory = {
    chatbot: opts.stripChatbotFraming,
    markup: opts.cleanMarkupAndUrls,
    vocabulary: opts.simplifyVocabulary,
    copula: opts.fixCopulaAvoidance,
    puffery: opts.toneDownPuffery,
    superficial: opts.trimSuperficialClauses,
    parallelism: opts.flattenParallelisms,
    hedging: opts.cleanHedgingAndSummaries,
    weasel: opts.softenWeaselPhrases
  };

  const beforeAnalysis = analyzeAISigns(text);
  const segments = splitProtectedSegments(text);
  let changes = 0;
  const changeLog = [];
  const logChange = (entry) => {
    if (changeLog.length < 5000) changeLog.push(entry);
    changes++;
  };

  const rebuilt = segments.map((seg) => {
    if (seg.type === "code") return seg.text;
    if (seg.type === "url") {
      if (!opts.cleanMarkupAndUrls) return seg.text;
      const cleanedUrl = cleanTrackingUrl(seg.text);
      if (cleanedUrl !== seg.text) {
        logChange({
          ruleId: "markup-url-tracking",
          ref: "WP:UTMSOURCE",
          category: "markup",
          note: "Stripped AI chatbot tracking parameter from URL.",
          before: seg.text,
          after: cleanedUrl
        });
      }
      return cleanedUrl;
    }

    let chunk = seg.text;

    for (const r of DETECTION_AND_REWRITE_RULES) {
      if (!enabledCategory[r.category]) continue;
      if (r.replace === null) continue;
      // In encyclopedic mode, preserve formal transition words unless excessive
      if (opts.tone === "encyclopedic" && (r.id === "vocab-additionally" || r.id === "vocab-furthermore")) {
        continue;
      }

      const re = new RegExp(r.pattern.source, r.pattern.flags);
      const next = chunk.replace(re, (...args) => {
        const before = args[0];
        const out = typeof r.replace === "function" ? r.replace(...args) : r.replace;
        logChange({ ruleId: r.id, ref: r.ref, category: r.category, note: r.note, before, after: out });
        return out;
      });
      chunk = next;
    }

    // Optional boldface cleanup in prose (WP:AIBOLD) when balanced/encyclopedic
    if (opts.cleanMarkupAndUrls && opts.tone !== "encyclopedic") {
      // Remove excessive inline **bold** labels like "- **Feature**: ..." -> "- Feature: ..."
      const unbolded = chunk.replace(/^([ \t]*[-*+]\s+)\*\*([^*\n]{2,50})\*\*:/gm, (m, p1, label) => {
        logChange({
          ruleId: "wp-aibold",
          ref: "WP:AIBOLD",
          category: "markup",
          note: "Removed decorative inline bold label.",
          before: m,
          after: `${p1}${label}:`
        });
        return `${p1}${label}:`;
      });
      chunk = unbolded;
    }

    if (opts.naturalContractions && opts.tone !== "encyclopedic") {
      for (const [re, fn] of CONTRACTION_RULES) {
        chunk = chunk.replace(re, (...args) => {
          const before = args[0];
          const out = fn(...args);
          logChange({ ruleId: "natural-contraction", ref: "WP:AIVOCAB", category: "vocabulary", note: "Natural contraction.", before, after: out });
          return out;
        });
      }
    }

    chunk = fixIndefiniteArticles(chunk);
    return chunk;
  });

  const out = tidySentencePunctuation(rebuilt.join(""));
  const afterAnalysis = analyzeAISigns(out);

  return {
    text: out,
    changes,
    changeLog,
    beforeAnalysis,
    afterAnalysis
  };
}
