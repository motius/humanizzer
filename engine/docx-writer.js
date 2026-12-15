/**
 * Humanizzer — Minimal pure-JS DOCX writer (Office Open XML).
 *
 * Produces a .docx readable by Microsoft Word, LibreOffice, and Google Docs
 * using an uncompressed (STORE) ZIP container with correct CRC32 headers.
 * No external dependencies, runs in browser and Node.js.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function concat(arrs) {
  let len = 0;
  for (const a of arrs) len += a.length;
  const out = new Uint8Array(len);
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}

function makeZipEntry(name, data) {
  const nameBytes = new TextEncoder().encode(name);
  const crc = crc32(data);
  const local = new Uint8Array(30 + nameBytes.length);
  const dv = new DataView(local.buffer);
  dv.setUint32(0, 0x04034b50, true);  // local file header signature
  dv.setUint16(4, 20, true);          // version needed to extract
  dv.setUint16(6, 0, true);           // general purpose bit flag
  dv.setUint16(8, 0, true);           // compression method: 0 = STORE
  dv.setUint16(10, 0, true);          // mod time
  dv.setUint16(12, 0x21, true);       // mod date (1980-01-01)
  dv.setUint32(14, crc, true);        // CRC-32
  dv.setUint32(18, data.length, true); // compressed size
  dv.setUint32(22, data.length, true); // uncompressed size
  dv.setUint16(26, nameBytes.length, true);
  dv.setUint16(28, 0, true);          // extra field length
  local.set(nameBytes, 30);
  return { local, data, nameBytes, crc };
}

function buildZip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    parts.push(e.local, e.data);
    const cd = new Uint8Array(46 + e.nameBytes.length);
    const dv = new DataView(cd.buffer);
    dv.setUint32(0, 0x02014b50, true); // central directory header signature
    dv.setUint16(4, 20, true);         // version made by
    dv.setUint16(6, 20, true);         // version needed
    dv.setUint16(8, 0, true);          // flags
    dv.setUint16(10, 0, true);         // method
    dv.setUint16(12, 0, true);         // time
    dv.setUint16(14, 0x21, true);      // date
    dv.setUint32(16, e.crc, true);
    dv.setUint32(20, e.data.length, true);
    dv.setUint32(24, e.data.length, true);
    dv.setUint16(28, e.nameBytes.length, true);
    dv.setUint16(30, 0, true);         // extra
    dv.setUint16(32, 0, true);         // comment len
    dv.setUint16(34, 0, true);         // disk number start
    dv.setUint16(36, 0, true);         // internal attrs
    dv.setUint32(38, 0, true);         // external attrs
    dv.setUint32(42, offset, true);    // local header offset
    cd.set(e.nameBytes, 46);
    central.push(cd);
    offset += e.local.length + e.data.length;
  }
  const cdStart = offset;
  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);  // EOCD signature
  ev.setUint16(4, 0, true);           // disk number
  ev.setUint16(6, 0, true);           // disk with CD
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);
  ev.setUint16(20, 0, true);          // comment length
  return concat([...parts, ...central, eocd]);
}

function escXml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function bodyXml(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  return lines
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${escXml(p)}</w:t></w:r></w:p>`)
    .join("");
}

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '</Types>';

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '</Relationships>';

const DOC_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';

function documentXml(text) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${bodyXml(text)}</w:body></w:document>`;
}

/**
 * Build a .docx file (as Uint8Array) from plain text. One paragraph per line.
 */
export function buildDocx(text) {
  const enc = (s) => new TextEncoder().encode(s);
  const entries = [
    makeZipEntry("[Content_Types].xml", enc(CONTENT_TYPES)),
    makeZipEntry("_rels/.rels", enc(ROOT_RELS)),
    makeZipEntry("word/document.xml", enc(documentXml(text))),
    makeZipEntry("word/_rels/document.xml.rels", enc(DOC_RELS))
  ];
  return buildZip(entries);
}
