'use strict';
(() => {
/* Makes an Excel file in the browser, so the figures go nowhere else. Used by the Usage page and by the
   image master list. An .xlsx is a zip of small XML files.
   book([[sheet name, rows, { table: true, w: [column widths] }]]); table: the first row stays on screen and has filters. */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), out = [], dir = []; let at = 0;
  const head = (sig, n, data, extra) => { const h = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)), o = sig === 0x04034b50 ? 4 : 6; h.setUint32(0, sig, true); if (o === 6) h.setUint16(4, 20, true);
    h.setUint16(o, 20, true); h.setUint16(o + 2, 0x800, true); h.setUint16(o + 8, 0x21, true); h.setUint32(o + 10, crc(data), true); h.setUint32(o + 14, data.length, true); h.setUint32(o + 18, data.length, true); h.setUint16(o + 22, n.length, true); if (extra !== undefined) h.setUint32(42, extra, true); return new Uint8Array(h.buffer); };
  for (const [name, text] of files) { const n = enc.encode(name), d = enc.encode(text); dir.push(head(0x02014b50, n, d, at), n); const h = head(0x04034b50, n, d); out.push(h, n, d); at += h.length + n.length + d.length; }
  const size = dir.reduce((t, x) => t + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const XH = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', OD = NS + 'officeDocument/2006/relationships';
/* cell: text, number, { d:'2026-12-30' } a date, { p:0.4 } a percentage, { h:'text' } a heading */
const cell = v => v === '' || v == null ? '<c/>' : typeof v === 'number' ? `<c><v>${v}</v></c>` : v.d ? `<c s="2"><v>${Date.parse(v.d) / 864e5 + 25569}</v></c>` : v.p !== undefined ? `<c s="3"><v>${v.p}</v></c>` : `<c t="inlineStr"${v.h ? ' s="1"' : ''}><is><t>${xml(v.h || v)}</t></is></c>`;
function book(sheets) {
  const f = [['[Content_Types].xml', XH + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', XH + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="r1" Type="${OD}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', XH + `<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${OD}"><sheets>${sheets.map(([n], i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', XH + `<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="r${i + 1}" Type="${OD}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rs" Type="${OD}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', XH + `<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="9" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]];
  const col = n => n ? col((n - 1 - (n - 1) % 26) / 26) + String.fromCharCode(65 + (n - 1) % 26) : '';
  sheets.forEach(([, rows, o = {}], i) => { const w = o.w || [44, ...Array(11).fill(17)];
    f.push([`xl/worksheets/sheet${i + 1}.xml`, XH + `<worksheet xmlns="${NS}spreadsheetml/2006/main">${o.table ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ''}<cols>${w.map((x, k) => `<col min="${k + 1}" max="${k + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map(r => `<row>${r.map(cell).join('')}</row>`).join('')}</sheetData>${o.table ? `<autoFilter ref="A1:${col(rows[0].length)}${rows.length}"/>` : ''}</worksheet>`]); });
  return zip(f);
}
window.xlsxBook = book;
})();
