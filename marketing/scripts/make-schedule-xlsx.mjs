// /kaynaklar/vardiya-cizelgesi sayfasının indirilen dosyalarını üretir: makrosuz, boş ve dolu iki Excel dosyası.
// Kullanım: node scripts/make-schedule-xlsx.mjs            → public/dosyalar/
//           node scripts/make-schedule-xlsx.mjs --test DIR → bozuk satırlı deneme dosyası + beklenen değerler
// Süreler tam dakikayla hesaplanır: Numbers tarih ile saati toplamaz, Excel de kesirli günde yuvarlama hatası yapar.
// Paket kullanılmaz. Hücrelere hem formül hem hesaplanmış değer yazılır: önizlemede de rakam görünür, Excel açınca yeniden hesaplar.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";

const FIRST = 5; // ilk vardiya satırı
const LAST = 124; // 120 vardiya
const PEOPLE_FIRST = 5;
const PEOPLE_LAST = 24; // 20 kişi
const DAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const serial = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 864e5);
const time = (t) => { const [h, m] = t.split(":").map(Number); return (h * 60 + m) / 1440; };
const clock = (v) => { const m = Math.round(v * 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

const dmy = (n) => { const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.${d.getUTCFullYear()}`; };
const DMY = (c) => `DAY(${c})&"."&MONTH(${c})&"."&YEAR(${c})`;
/** Gün numarası (1901–2099), yalnız YEAR, MONTH ve DAY ile. */
const DAYNO = (c) => `367*YEAR(${c})-INT(7*(YEAR(${c})+INT((MONTH(${c})+9)/12))/4)+INT(275*MONTH(${c})/9)+DAY(${c})+1721014`;

// Hücre stilleri: styles.xml'deki cellXfs sırası.
const S = { base: 0, title: 1, note: 2, head: 3, text: 4, date: 5, time: 6, num: 7, hours: 8, check: 9, grid: 10, name: 11, total: 12, dayDate: 13, input: 14, wrap: 15 };

const cell = (ref, style, v, f) => {
  const formula = f ? `<f>${esc(f)}</f>` : "";
  if (v === undefined || v === null) return `<c r="${ref}" s="${style}">${formula}</c>`;
  if (typeof v === "number") return `<c r="${ref}" s="${style}">${formula}<v>${v}</v></c>`;
  if (f) return `<c r="${ref}" s="${style}" t="str">${formula}<v>${esc(v)}</v></c>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
};
const row = (r, cells, ht) => `<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ""}>${cells.join("")}</row>`;

/** Excel formülünün aynısı, JavaScript'te: hücreye yazılan hazır değer buradan gelir. */
function evaluate(rows) {
  const out = rows.map((x) => {
    const full = typeof x.date === "number" && typeof x.start === "number" && typeof x.end === "number";
    const min = (v) => (x.date + 2415019) * 1440 + Math.round(v * 1440);
    return { ...x, k: full ? min(x.start) : 0, l: full ? min(x.end) + (x.next ? 1440 : 0) : 0, full };
  });
  for (const x of out) {
    const minutes = x.l - x.k;
    const wrongTime = minutes <= 0 || minutes >= 1440;
    const wrongBreak = x.brk !== undefined && (typeof x.brk !== "number" || x.brk < 0 || x.brk >= minutes);
    const same = out.filter((y) => y.person === x.person && y.k < x.l && y.l > x.k).length;
    x.check = !x.full || !x.person ? "Kontrol et: eksik bilgi" : wrongTime ? "Kontrol et: saat" : wrongBreak ? "Kontrol et: mola" : same > 1 ? "Kontrol et: çakışma" : "Tamam";
    x.net = x.check === "Tamam" ? (minutes - (x.brk ?? 0)) / 60 : "";
    const nth = out.slice(0, out.indexOf(x) + 1).filter((y) => y.person === x.person && y.date === x.date).length;
    x.key = x.person && x.date !== undefined ? `${x.person}|${dmy(x.date)}|${nth}` : "";
    x.label = !x.key ? "" : x.check === "Tamam" ? `${clock(x.start)}–${clock(x.end)} ${x.job ?? ""}` : "Kontrol et";
  }
  return out;
}

function shiftsSheet(rows, title, note) {
  const R = (c) => `${c}$${FIRST}:${c}$${LAST}`.replace(/^(\w)/, "$$$1").replace(/:(\w)/, ":$$$1");
  const body = [];
  for (let r = FIRST; r <= LAST; r++) {
    const x = rows[r - FIRST];
    const n = `COUNT(A${r},D${r},E${r})`;
    const check =
      `IF(COUNTA(A${r}:G${r})=0,"",IF(OR(COUNTA(A${r},B${r},D${r},E${r})<4,${n}<3),"Kontrol et: eksik bilgi",` +
      `IF(OR(L${r}-K${r}<=0,L${r}-K${r}>=1440),"Kontrol et: saat",` +
      `IF(OR(COUNT(G${r})<COUNTA(G${r}),G${r}<0,G${r}>=L${r}-K${r}),"Kontrol et: mola",` +
      `IF(SUMPRODUCT((${R("B")}=B${r})*(${R("K")}<L${r})*(${R("L")}>K${r}))>1,"Kontrol et: çakışma","Tamam")))))`;
    const hm = (c) => `RIGHT("0"&HOUR(${c}${r}),2)&":"&RIGHT("0"&MINUTE(${c}${r}),2)`;
    body.push(
      row(r, [
        cell(`A${r}`, S.date, x?.date),
        cell(`B${r}`, S.text, x?.person),
        cell(`C${r}`, S.text, x?.job),
        cell(`D${r}`, S.time, x?.start),
        cell(`E${r}`, S.time, x?.end),
        cell(`F${r}`, S.text, x?.next ? "Evet" : undefined),
        cell(`G${r}`, S.num, x?.brk),
        cell(`H${r}`, S.hours, x ? x.net : "", `IF(I${r}="Tamam",(L${r}-K${r}-G${r})/60,"")`),
        cell(`I${r}`, S.check, x ? x.check : "", check),
        cell(`K${r}`, S.base, x?.k ?? 0, `IF(${n}=3,(${DAYNO(`A${r}`)})*1440+HOUR(D${r})*60+MINUTE(D${r}),0)`),
        cell(`L${r}`, S.base, x?.l ?? 0, `IF(${n}=3,(${DAYNO(`A${r}`)})*1440+HOUR(E${r})*60+MINUTE(E${r})+IF(F${r}="Evet",1440,0),0)`),
        cell(`M${r}`, S.base, x?.key ?? "", `IF(AND(COUNT(A${r})=1,B${r}<>""),B${r}&"|"&${DMY(`A${r}`)}&"|"&COUNTIFS($B$${FIRST}:B${r},B${r},$A$${FIRST}:A${r},A${r}),"")`),
        cell(`N${r}`, S.base, x?.label ?? "", `IF(M${r}="","",IF(I${r}="Tamam",${hm("D")}&"–"&${hm("E")}&" "&C${r},"Kontrol et"))`),
      ]),
    );
  }
  const head = ["Tarih", "Kişi", "İş", "Başlangıç", "Bitiş", "Ertesi gün biter", "Mola (dk)", "Net saat", "Kontrol"];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${FIRST - 1}" topLeftCell="A${FIRST}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${FIRST}" sqref="A${FIRST}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols><col min="1" max="1" width="13" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="3" width="14" customWidth="1"/><col min="4" max="5" width="11" customWidth="1"/><col min="6" max="6" width="16" customWidth="1"/><col min="7" max="8" width="11" customWidth="1"/><col min="9" max="9" width="25" customWidth="1"/><col min="10" max="10" width="3" customWidth="1"/><col min="11" max="14" width="12" hidden="1" customWidth="1"/></cols><sheetData>${row(1, [cell("A1", S.title, title)], 28)}${row(2, [cell("A2", S.note, note)])}${row(4, head.map((h, i) => cell(`${"ABCDEFGHI"[i]}4`, S.head, h)), 24)}${body.join("")}</sheetData><conditionalFormatting sqref="I${FIRST}:I${LAST}"><cfRule type="expression" dxfId="0" priority="1"><formula>LEFT(I${FIRST},7)="Kontrol"</formula></cfRule></conditionalFormatting><dataValidations count="2"><dataValidation type="time" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Saat" error="Saati 08:00 gibi yaz." sqref="D${FIRST}:E${LAST}"><formula1>0</formula1><formula2>0.999988425925926</formula2></dataValidation><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Ertesi gün biter" error="Vardiya gece yarısını geçiyorsa Evet seç, geçmiyorsa boş bırak." sqref="F${FIRST}:F${LAST}"><formula1>"Evet"</formula1></dataValidation></dataValidations><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function weekSheet(rows, people, weekStart, title) {
  const col = (c) => `Vardiyalar!$${c}$${FIRST}:$${c}$${LAST}`;
  const start = weekStart === undefined ? undefined : serial(weekStart);
  const inWeek = `${col("A")},">="&$B$2,${col("A")},"<"&$B$2+7`;
  const DAY = "BCDEFGH";
  const body = [];
  let matched = 0;
  for (let r = PEOPLE_FIRST; r <= PEOPLE_LAST; r++) {
    const p = people[r - PEOPLE_FIRST];
    const mine = p && start ? rows.filter((x) => x.person === p && x.date >= start && x.date < start + 7) : [];
    matched += mine.length;
    const cells = [cell(`A${r}`, S.name, p)];
    DAYS.forEach((_, d) => {
      const c = DAY[d];
      const at = (n) => `INDEX(${col("N")},MATCH($A${r}&"|"&${DMY(`${c}$4`)}&"|${n}",${col("M")},0))`;
      const f = `IF(OR($A${r}="",$B$2=""),"",IFERROR(${at(1)},"")&IFERROR(" / "&${at(2)},"")&IFERROR(" / "&${at(3)},""))`;
      cells.push(cell(`${c}${r}`, S.grid, mine.filter((x) => x.date === start + d).slice(0, 3).map((x) => x.label).join(" / "), f));
    });
    cells.push(cell(`I${r}`, S.total, p && start ? mine.reduce((t, x) => t + (x.net || 0), 0) : "", `IF(OR($A${r}="",$B$2=""),"",SUMIFS(${col("H")},${col("B")},$A${r},${inWeek}))`));
    cells.push(cell(`J${r}`, S.check, mine.some((x) => x.check !== "Tamam") ? "Kontrol et" : "", `IF(OR($A${r}="",$B$2=""),"",IF(COUNTIFS(${col("B")},$A${r},${col("I")},"Kontrol*",${inWeek})>0,"Kontrol et",""))`));
    body.push(row(r, cells, 36));
  }
  const missing = start ? rows.filter((x) => x.date >= start && x.date < start + 7).length - matched : "";
  const end = PEOPLE_LAST + 2;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"><pane xSplit="1" ySplit="4" topLeftCell="B5" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="B5" sqref="B5"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="8" width="20" customWidth="1"/><col min="9" max="9" width="11" customWidth="1"/><col min="10" max="10" width="13" customWidth="1"/></cols><sheetData>${row(1, [cell("A1", S.title, title)], 28)}${row(2, [cell("A2", S.note, "Haftanın pazartesisi"), cell("B2", S.input, start)], 22)}${row(3, [cell("A3", S.head, "Kişi"), ...DAYS.map((d, i) => cell(`${DAY[i]}3`, S.head, d)), cell("I3", S.head, "Net saat"), cell("J3", S.head, "Kontrol")], 22)}${row(4, [cell("A4", S.dayDate), ...DAYS.map((_, i) => cell(`${DAY[i]}4`, S.dayDate, start ? start + i : "", `IF($B$2="","",$B$2+${i})`)), cell("I4", S.dayDate), cell("J4", S.dayDate)])}${body.join("")}${row(end, [cell(`A${end}`, S.note, "Listede adı olmayan"), cell(`B${end}`, S.num, missing, `IF($B$2="","",COUNTIFS(${inWeek})-SUMPRODUCT(COUNTIFS(${col("B")},$A$${PEOPLE_FIRST}:$A$${PEOPLE_LAST},${inWeek})))`)])}</sheetData><conditionalFormatting sqref="B${PEOPLE_FIRST}:H${PEOPLE_LAST}"><cfRule type="expression" dxfId="1" priority="2"><formula>LEN(B${PEOPLE_FIRST})&gt;0</formula></cfRule></conditionalFormatting><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>`;
}

function helpSheet(filled) {
  const lines = [
    [S.title, "Nasıl kullanılır?"],
    ...(filled ? [[S.wrap, "Bu dosyadaki şube, kişiler ve saatler kurgusaldır."]] : []),
    [S.wrap, "1. Hafta sayfasında sarı kutuya haftanın pazartesisini yaz, A sütununa kişileri ekle."],
    [S.wrap, "2. Vardiyalar sayfasında her vardiya için bir satır doldur: tarih, kişi, iş, başlangıç, bitiş, mola."],
    [S.wrap, "3. Gece yarısını geçen vardiyada tarih, vardiyanın başladığı gündür. “Ertesi gün biter” sütununda Evet seç."],
    [S.wrap, "4. Aynı gün iki parça çalışan kişi için iki satır yaz."],
    [S.wrap, "5. Hafta sayfası kendiliğinden dolar. Yazdırınca yatay tek A4 sayfaya sığar."],
    [S.wrap, "Kişinin adı iki sayfada da aynı yazılmalı. Eşleşmeyen vardiya varsa Hafta sayfasının altında sayısı çıkar."],
    [S.wrap, "Net saat = bitiş − başlangıç − mola. “Kontrol et” yazan satırın saati toplama girmez; satırı düzeltince eklenir."],
    [S.wrap, "Bir günde bir kişi için en çok üç vardiya, toplam 120 vardiya ve 20 kişi yer alır."],
    [S.wrap, "Dosya yalnız planlanan süreyi toplar; para hesabı yapmaz, hukuki tavsiye değildir."],
  ];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="96" customWidth="1"/></cols><sheetData>${lines.map(([s, t], i) => row(i + 1, [cell(`A${i + 1}`, s, t)], 34)).join("")}</sheetData><pageSetup paperSize="9" orientation="portrait"/></worksheet>`;
}

const font = (o = "") => `<font>${o}<name val="Calibri"/><family val="2"/></font>`;
const fill = (c) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor indexed="64"/></patternFill></fill>`;
const side = (n) => `<${n} style="thin"><color rgb="FFD9CDBF"/></${n}>`;
const xf = (num, f, fl, b, align = "") => `<xf numFmtId="${num}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1"><alignment ${align}/></xf>` : "/>"}`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="dd/mm"/></numFmts><fonts count="5">${font('<sz val="11"/><color rgb="FF24170F"/>')}${font('<b/><sz val="16"/><color rgb="FF24170F"/>')}${font('<sz val="10"/><color rgb="FF6B5B4E"/>')}${font('<b/><sz val="11"/><color rgb="FFFFFFFF"/>')}${font('<b/><sz val="11"/><color rgb="FF24170F"/>')}</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("24170F")}${fill("F4ECE2")}${fill("F5C26B")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${side("left")}${side("right")}${side("top")}${side("bottom")}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="16">${[
  xf(0, 0, 0, 0),
  xf(0, 1, 0, 0, 'vertical="center"'),
  xf(0, 2, 0, 0, 'vertical="center"'),
  xf(0, 3, 2, 1, 'vertical="center"'),
  xf(0, 0, 0, 1),
  xf(164, 0, 0, 1, 'horizontal="left"'),
  xf(165, 0, 0, 1, 'horizontal="left"'),
  xf(1, 0, 0, 1, 'horizontal="left"'),
  xf(2, 4, 3, 1, 'horizontal="left"'),
  xf(0, 0, 3, 1, 'vertical="center"'),
  xf(0, 0, 0, 1, 'vertical="center" wrapText="1"'),
  xf(0, 4, 0, 1, 'vertical="center"'),
  xf(2, 4, 3, 1, 'horizontal="left" vertical="center"'),
  xf(166, 2, 3, 1, 'horizontal="left"'),
  xf(164, 4, 4, 1, 'horizontal="left" vertical="center"'),
  xf(0, 0, 0, 0, 'vertical="center" wrapText="1"'),
].join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><b/><color rgb="FFA33B1E"/></font></dxf><dxf><fill><patternFill patternType="solid"><fgColor rgb="FFFBF0DC"/><bgColor rgb="FFFBF0DC"/></patternFill></fill></dxf></dxfs></styleSheet>`;

/** Sıkıştırılmış ama sabit tarihli zip: aynı içerik her üretimde aynı dosyayı verir. */
function zip(files) {
  const parts = [], dir = [];
  let offset = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text), data = deflateRawSync(raw, { level: 9 }), n = Buffer.from(name);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x0800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(0x5c21, 8);
    h.writeUInt32LE(crc32(raw), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(n.length, 22);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), h, n, data);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    dir.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), h, tail.subarray(0, 14), n);
    offset += 30 + n.length + data.length;
  }
  const d = Buffer.concat(dir), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(d.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, d, end]);
}

function workbook({ rows, people, weekStart, filled }) {
  const done = evaluate(rows);
  const name = filled ? "Haftalık vardiya çizelgesi (dolu örnek)" : "Haftalık vardiya çizelgesi";
  const note = filled ? "Kurgusal şube ve kayıtlar. Net saat ve kontrol kendiliğinden dolar." : "Her vardiyaya bir satır. Net saat ve kontrol kendiliğinden dolar.";
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${[1, 2, 3].map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Hafta" sheetId="1" r:id="rId1"/><sheet name="Vardiyalar" sheetId="2" r:id="rId2"/><sheet name="Nasıl kullanılır" sheetId="3" r:id="rId3"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Hafta!$A$1:$J$${PEOPLE_LAST + 2}</definedName><definedName name="_xlnm.Print_Area" localSheetId="1">Vardiyalar!$A$1:$I$${LAST}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="1">Vardiyalar!$4:$4</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${[1, 2, 3].map((i) => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`).join("")}<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", weekSheet(done, people, weekStart, name)],
    ["xl/worksheets/sheet2.xml", shiftsSheet(done, "Vardiyalar", note)],
    ["xl/worksheets/sheet3.xml", helpSheet(filled)],
  ]);
}

const data = JSON.parse(readFileSync(new URL("../lib/schedule-example.json", import.meta.url), "utf8"));
const base = serial(data.weekStart);
const example = data.shifts.map((s) => ({ date: base + s.day, person: s.person, job: s.job, start: time(s.start), end: time(s.end), next: s.nextDay, brk: s.break }));

const test = process.argv.indexOf("--test");
if (test > 0) {
  const dir = process.argv[test + 1];
  const t = (day, start, end, o = {}) => ({ date: base + day, person: "Elif Şahin", job: "Kasa", start: start && time(start), end: end && time(end), brk: 30, ...o });
  const rows = [
    t(0, "22:00", "02:00", { next: true }), // 3,5
    t(1, "22:00", "02:00"), // ertesi gün belirtilmemiş
    t(2, "09:00", "09:00"), // aynı saat
    t(3, "09:00", undefined), // çıkış yok
    t(4, "09:00", "12:00", { brk: -5 }),
    t(4, "13:00", "17:00", { brk: 240 }), // molası süresi kadar
    t(5, "10:00", "14:00", { brk: 0 }), t(5, "14:00", "18:00", { brk: undefined }), // art arda, çakışma değil
    t(6, "10:00", "14:00"), t(6, "13:00", "18:00"), // çakışma
    t(0, "09:00", "17:00", { person: "Mert Aydın", next: true }), // 32 saat
    t(6, "22:00", "02:00", { person: "Mert Aydın", next: true, brk: 0 }), t(7, "01:00", "05:00", { person: "Mert Aydın" }), // hafta sınırında gece çakışması
    t(2, "08:00", "12:00", { person: "Listede Yok" }),
  ];
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "deneme.xlsx"), workbook({ rows, people: ["Elif Şahin", "Mert Aydın"], weekStart: data.weekStart, filled: true }));
  writeFileSync(join(dir, "beklenen.json"), JSON.stringify(evaluate(rows).map(({ check, net, label }) => ({ check, net, label })), null, 1));
} else {
  const out = new URL("../public/dosyalar/", import.meta.url).pathname;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "vardiya-cizelgesi-bos.xlsx"), workbook({ rows: [], people: [], filled: false }));
  writeFileSync(join(out, "vardiya-cizelgesi-ornek.xlsx"), workbook({ rows: example, people: data.people, weekStart: data.weekStart, filled: true }));
}
