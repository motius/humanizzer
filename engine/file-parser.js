/**
 * Humanizzer — Universal Client-Side File Parser
 *
 * Extracts clean text from any uploaded file locally in the browser (no server,
 * works on Windows, macOS, Linux, iOS, and Android):
 *   - Plain text / Markdown / Code / CSV / JSON / XML / YAML / LaTeX / SRT / VTT
 *   - HTML / HTM
 *   - RTF
 *   - DOCX (pure JS PKZIP reader + Web DecompressionStream)
 *   - PDF (best-effort text-stream extractor via DecompressionStream)
 */

const HTML_ENTITIES = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&mdash;": "\u2014",
  "&ndash;": "\u2013",
  "&hellip;": "\u2026"
};

export function decodeHtmlEntities(str) {
  return str
    .replace(/&(nbsp|amp|lt|gt|quot|#39|apos|mdash|ndash|hellip);/gi, (m) => HTML_ENTITIES[m.toLowerCase()] || m)
    .replace(/&#(\d+);/g, (_, num) => {
      const cp = Number(num);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : "";
    });
}

export function extractTextFromHtml(html) {
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(?:br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|section|article|header|footer|h[1-6]|li|tr|blockquote|pre)>/gi, "\n\n")
    .replace(/<(?:td|th)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "");
  out = decodeHtmlEntities(out);
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function extractTextFromRtf(rtf) {
  // Strip header/metadata destinations and translate RTF paragraph/line escapes.
  let out = "";
  let depth = 0;
  let skipDepth = -1;
  const skipDestinations = new Set([
    "fonttbl", "colortbl", "stylesheet", "info", "pict", "object",
    "header", "footer", "headerl", "headerr", "headerf", "footerl", "footerr", "footerf",
    "footnote", "xe", "tc", "rxe", "bkmkstart", "bkmkend"
  ]);

  let i = 0;
  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === "{") {
      depth++;
      if (rtf[i + 1] === "\\" && rtf[i + 2] === "*") {
        if (skipDepth === -1) skipDepth = depth;
      }
      i++;
      continue;
    }
    if (ch === "}") {
      if (skipDepth === depth) skipDepth = -1;
      depth = Math.max(0, depth - 1);
      i++;
      continue;
    }
    if (skipDepth !== -1 && depth >= skipDepth) {
      i++;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      i++;
      continue;
    }
    if (ch === "\\") {
      const next = rtf[i + 1];
      if (next === "\\" || next === "{" || next === "}") {
        out += next;
        i += 2;
        continue;
      }
      if (next === "~") {
        out += " ";
        i += 2;
        continue;
      }
      if (next === "-" || next === "_") {
        out += "-";
        i += 2;
        continue;
      }
      if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          continue;
        }
      }
      const m = rtf.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)?[ ]?/);
      if (m) {
        const word = m[1];
        const arg = m[2] !== undefined ? parseInt(m[2], 10) : null;
        if (skipDestinations.has(word)) {
          skipDepth = depth;
        } else if (word === "par" || word === "line") {
          out += "\n";
        } else if (word === "tab") {
          out += "\t";
        } else if (word === "emdash") {
          out += "\u2014";
        } else if (word === "endash") {
          out += "\u2013";
        } else if (word === "lquote" || word === "rquote") {
          out += "'";
        } else if (word === "ldblquote" || word === "rdblquote") {
          out += '"';
        } else if (word === "u" && arg !== null) {
          const cp = arg < 0 ? arg + 65536 : arg;
          out += String.fromCodePoint(cp);
          // Skip default fallback char (typically '?')
          i += 1 + m[0].length;
          if (rtf[i] && rtf[i] !== "\\" && rtf[i] !== "{" && rtf[i] !== "}") i++;
          continue;
        }
        i += 1 + m[0].length;
        continue;
      }
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

async function decompressBytes(bytes, format) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser does not support native DecompressionStream for compressed archives.");
  }
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  await writer.write(bytes);
  await writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

function readUint16LE(u8, offset) {
  return u8[offset] | (u8[offset + 1] << 8);
}

function readUint32LE(u8, offset) {
  return (u8[offset] | (u8[offset + 1] << 8) | (u8[offset + 2] << 16) | (u8[offset + 3] << 24)) >>> 0;
}

/**
 * Extract a named entry from a ZIP buffer (used for .docx).
 */
async function extractZipEntry(u8, targetName) {
  // Locate End of Central Directory (PK\x05\x06)
  let eocd = -1;
  const minOffset = Math.max(0, u8.length - 65557);
  for (let i = u8.length - 22; i >= minOffset; i--) {
    if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error("Invalid ZIP/DOCX archive header.");

  const cdCount = readUint16LE(u8, eocd + 10);
  const cdOffset = readUint32LE(u8, eocd + 16);
  const decoder = new TextDecoder("utf-8");

  let pos = cdOffset;
  for (let n = 0; n < cdCount && pos + 46 <= u8.length; n++) {
    if (u8[pos] !== 0x50 || u8[pos + 1] !== 0x4b || u8[pos + 2] !== 0x01 || u8[pos + 3] !== 0x02) break;
    const method = readUint16LE(u8, pos + 10);
    const compSize = readUint32LE(u8, pos + 20);
    const nameLen = readUint16LE(u8, pos + 28);
    const extraLen = readUint16LE(u8, pos + 30);
    const commentLen = readUint16LE(u8, pos + 32);
    const localOffset = readUint32LE(u8, pos + 42);
    const name = decoder.decode(u8.subarray(pos + 46, pos + 46 + nameLen));

    if (name === targetName) {
      if (u8[localOffset] !== 0x50 || u8[localOffset + 1] !== 0x4b) {
        throw new Error("Corrupted DOCX local file entry.");
      }
      const lNameLen = readUint16LE(u8, localOffset + 26);
      const lExtraLen = readUint16LE(u8, localOffset + 28);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const slice = u8.subarray(dataStart, dataStart + compSize);
      if (method === 0) return slice;
      if (method === 8) return decompressBytes(slice, "deflate-raw");
      throw new Error(`Unsupported ZIP compression method (${method}) inside DOCX.`);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

export async function extractTextFromDocx(bytes) {
  const xmlBytes = await extractZipEntry(bytes, "word/document.xml");
  if (!xmlBytes) throw new Error("Could not find word/document.xml inside this DOCX file.");
  const xml = new TextDecoder("utf-8").decode(xmlBytes);

  const paragraphs = [];
  const pMatches = xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g);
  for (const pm of pMatches) {
    let pText = "";
    const inner = pm[1]
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:br\b[^>]*\/>/g, "\n");
    for (const tm of inner.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)) {
      pText += decodeHtmlEntities(tm[1]);
    }
    paragraphs.push(pText);
  }
  return paragraphs.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

function unescapePdfString(s) {
  return s
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\([()\\])/g, "$1")
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextOperatorsFromPdfStream(streamText) {
  const chunks = [];
  for (const bt of streamText.matchAll(/BT\b([\s\S]*?)\bET/g)) {
    const block = bt[1];
    let line = "";
    // Match (text) Tj or [ (a) -20 (b) ] TJ
    for (const op of block.matchAll(/(\((?:\\.|[^\\()])*\))\s*Tj|\[([\s\S]*?)\]\s*TJ/g)) {
      if (op[1]) {
        line += unescapePdfString(op[1].slice(1, -1));
      } else if (op[2]) {
        for (const inner of op[2].matchAll(/\((?:\\.|[^\\()])*\)/g)) {
          line += unescapePdfString(inner[0].slice(1, -1));
        }
        line += " ";
      }
    }
    if (line.trim()) chunks.push(line.trim());
  }
  return chunks.join("\n");
}

export async function extractTextFromPdf(bytes) {
  const latin1 = new TextDecoder("latin1").decode(bytes);
  const extracted = [];

  for (const m of latin1.matchAll(/<<([\s\S]*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const dict = m[1];
    const startOffset = m.index + m[0].indexOf("stream") + 6;
    const rawOffset = latin1[startOffset] === "\r" && latin1[startOffset + 1] === "\n"
      ? startOffset + 2
      : latin1[startOffset] === "\n"
        ? startOffset + 1
        : startOffset;
    const endOffset = m.index + m[0].lastIndexOf("endstream");
    const streamBytes = bytes.subarray(rawOffset, Math.max(rawOffset, endOffset));

    let content = "";
    if (/\/FlateDecode\b/.test(dict)) {
      try {
        const inflated = await decompressBytes(streamBytes, "deflate");
        content = new TextDecoder("latin1").decode(inflated);
      } catch {
        continue;
      }
    } else if (!/\/Filter\b/.test(dict)) {
      content = new TextDecoder("latin1").decode(streamBytes);
    }

    if (content) {
      const txt = extractTextOperatorsFromPdfStream(content);
      if (txt) extracted.push(txt);
    }
  }

  const joined = extracted.join("\n\n").trim();
  if (!joined) {
    throw new Error("No selectable text found in this PDF (it may be scanned images or encrypted). Try copying text or uploading .txt / .docx / .md.");
  }
  return joined;
}

function looksBinary(bytes) {
  const sampleLen = Math.min(bytes.length, 4096);
  if (!sampleLen) return false;
  let suspicious = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    if (b < 7 || (b > 14 && b < 32 && b !== 27)) suspicious++;
  }
  return suspicious / sampleLen > 0.12;
}

/**
 * Parse any browser File (or { name, bytes }) into plain text for cleaning & humanizing.
 */
export async function parseAnyFile(file) {
  const name = file?.name || "document.txt";
  const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "txt";
  const buffer = file.arrayBuffer ? await file.arrayBuffer() : file.bytes.buffer;
  const bytes = new Uint8Array(buffer);

  if (!bytes.length) {
    return { name, ext, text: "", formatLabel: "Empty file" };
  }

  if (ext === "docx") {
    const text = await extractTextFromDocx(bytes);
    return { name, ext, text, formatLabel: "Word (.docx)" };
  }

  if (ext === "pdf") {
    const text = await extractTextFromPdf(bytes);
    return { name, ext, text, formatLabel: "PDF (.pdf)" };
  }

  if (looksBinary(bytes)) {
    throw new Error(`"${name}" appears to be a binary file. Upload a text, Markdown, HTML, RTF, DOCX, PDF, CSV, JSON, or code file.`);
  }

  const rawText = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  if (ext === "html" || ext === "htm") {
    return { name, ext, text: extractTextFromHtml(rawText), formatLabel: "HTML" };
  }
  if (ext === "rtf") {
    return { name, ext, text: extractTextFromRtf(rawText), formatLabel: "Rich Text (.rtf)" };
  }

  return { name, ext, text: rawText, formatLabel: ext.toUpperCase() || "TEXT" };
}

export function buildDownloadFilename(originalName) {
  if (!originalName) return "humanized-text.txt";
  const dot = originalName.lastIndexOf(".");
  if (dot <= 0) return `${originalName}-humanized.txt`;
  const stem = originalName.slice(0, dot);
  const ext = originalName.slice(dot + 1).toLowerCase();
  const outExt = ["docx", "pdf", "rtf", "html", "htm"].includes(ext) ? "txt" : ext;
  return `${stem}-humanized.${outExt}`;
}
