// Independent TypeScript reference for Series Match, written from the behavioural
// specification in the build brief. Used only for parity tests and benchmarks.
// Run with Node 24 (native type stripping): node reference/parity.mjs

export interface Entry {
  slotKey?: string; toyNumber?: string; name?: string; color?: string; year?: string | number;
  position?: string; positionIndex?: number; primary?: boolean; bonus?: boolean;
}
export interface Series { id?: string; name?: string; year?: number | string; declaredTotal?: number | string; cars?: Entry[] }
export interface Lot { id?: string; toyNumber?: string; title?: string; price?: string; available?: boolean }

export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_ROWS = 20000;
export const MAX_INPUT_BYTES = 8 * 1024 * 1024;

export function normalize(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&amp;/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function firstYear(value: unknown): string {
  const m = String(value ?? "").match(/\d{4}/);
  return m ? m[0] : "";
}

const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
const toyKey = (v: unknown): string => str(v).trim().toUpperCase();

export interface Car { toy: string; name: string; year: string; color: string }

export function carIdentity(item: any): Car {
  const id = item && typeof item.identification === "object" && item.identification !== null ? item.identification : {};
  const toy = (str(item?.toyNumber) || str(item?.toy_number)).trim();
  const name = str(id.casting_name) || str(item?.name) || str(item?.casting_name);
  const year = str(id.release_year) || str(item?.year) || str(item?.release_year) ||
    (typeof id.release_year === "number" ? String(id.release_year) : "") || (typeof item?.year === "number" ? String(item.year) : "");
  const color = str(id.color) || str(item?.color);
  return { toy, name: normalize(name), year: firstYear(year), color: normalize(color) };
}

function yearOf(e: any): string {
  if (typeof e?.year === "number") return String(e.year);
  if (str(e?.year)) return str(e.year);
  if (typeof e?.release_year === "number") return String(e.release_year);
  return str(e?.release_year);
}

function u64(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isInteger(v) && v >= 0) return v;
  if (typeof v === "string" && /^\+?\d+$/.test(v.trim())) return Number(v.trim());
  return undefined;
}

type Hit = 0 | 1 | 2; // none, uncertain, certain

export function matchSeries(seriesIn: Series[], collection: Car[]) {
  const seriesList = (seriesIn || []).map((s) => ({ ...s, cars: (s.cars || []) }));
  const toyIndex = new Map<string, Array<[number, number]>>();
  seriesList.forEach((series, si) => {
    series.cars.forEach((car, ci) => {
      const toy = toyKey(car.toyNumber);
      if (!toy) return;
      if (!toyIndex.has(toy)) toyIndex.set(toy, []);
      toyIndex.get(toy)!.push([si, ci]);
    });
  });
  const certain = new Set<string>();
  const uncertain = new Set<string>();
  const toyMatched = new Set<number>();
  collection.forEach((c, i) => {
    const toy = toyKey(c.toy);
    if (!toy) return;
    const hits = toyIndex.get(toy);
    if (!hits || !hits.length) return;
    toyMatched.add(i);
    for (const [si, ci] of hits) certain.add(`${si}:${ci}`);
  });
  collection.forEach((c, i) => {
    if (toyMatched.has(i)) return;
    if (!c.name || !c.year || !c.color) return;
    seriesList.forEach((series, si) => {
      series.cars.forEach((car, ci) => {
        const key = `${si}:${ci}`;
        if (certain.has(key)) return;
        const color = str(car.color);
        if (!color || normalize(color) !== c.color) return;
        if (normalize(str(car.name)) !== c.name) return;
        if (firstYear(yearOf(car)) !== c.year) return;
        uncertain.add(key);
      });
    });
  });
  const views = seriesList.map((series, si) => toView(series, si, certain, uncertain));
  const ranked = views
    .map((v, i) => i)
    .filter((i) => views[i].owned > 0 && views[i].missing > 0 && views[i].total > 0);
  ranked.sort((a, b) => {
    const va = views[a], vb = views[b];
    const lhs = vb.owned * va.total, rhs = va.owned * vb.total;
    if (lhs !== rhs) return lhs > rhs ? -1 : 1;
    if (va.missing !== vb.missing) return va.missing - vb.missing;
    const n = compareText(va.name, vb.name);
    if (n) return n;
    if (va.year !== vb.year) return va.year - vb.year;
    return a - b;
  });
  return { views, ranked };
}

export function compareText(a: string, b: string): number {
  const aa = Array.from(a), bb = Array.from(b);
  const n = Math.min(aa.length, bb.length);
  for (let i = 0; i < n; i++) {
    const x = aa[i].codePointAt(0)!, y = bb[i].codePointAt(0)!;
    if (x !== y) return x < y ? -1 : 1;
  }
  return aa.length === bb.length ? 0 : aa.length < bb.length ? -1 : 1;
}

function toView(series: Series, si: number, certain: Set<string>, uncertain: Set<string>) {
  const groups = new Map<string, Array<{ ci: number; hit: Hit }>>();
  series.cars!.forEach((car, ci) => {
    const key = `${si}:${ci}`;
    const hit: Hit = certain.has(key) ? 2 : uncertain.has(key) ? 1 : 0;
    const gk = str(car.slotKey) || str(car.toyNumber) || str(car.name);
    if (!groups.has(gk)) groups.set(gk, []);
    groups.get(gk)!.push({ ci, hit });
  });
  const slots: any[] = [];
  for (const entries of groups.values()) {
    const cars = series.cars!;
    const bonus = entries.every((e) => cars[e.ci].bonus === true);
    const slotCertain = entries.some((e) => e.hit === 2);
    const slotUncertain = !slotCertain && entries.some((e) => e.hit === 1);
    const chosen =
      entries.find((e) => e.hit === 2) ||
      entries.find((e) => e.hit === 1) ||
      entries.find((e) => cars[e.ci].primary === true) ||
      entries[0];
    const e = cars[chosen.ci];
    slots.push({
      slotKey: str(e.slotKey), toyNumber: str(e.toyNumber), name: str(e.name), color: str(e.color),
      year: yearOf(e), position: str(e.position),
      positionIndex: typeof e.positionIndex === "number" && Number.isInteger(e.positionIndex) && e.positionIndex >= 0 ? e.positionIndex : null,
      bonus, owned: slotCertain || slotUncertain, uncertain: slotUncertain,
    });
  }
  slots.sort((a, b) => {
    if (a.bonus !== b.bonus) return a.bonus ? 1 : -1;
    const ai = a.positionIndex ?? 999, bi = b.positionIndex ?? 999;
    if (ai !== bi) return ai - bi;
    return compareText(a.name, b.name);
  });
  const required = slots.filter((s) => !s.bonus);
  const present = required.length;
  const declared = u64(series.declaredTotal) ?? present;
  const total = declared >= present ? declared : present;
  const owned = required.filter((s) => s.owned).length;
  const missing = Math.max(0, total - owned);
  const missingCars = required.filter((s) => !s.owned).map((s) => ({
    toyNumber: s.toyNumber, name: s.name, color: s.color, year: s.year, position: s.position,
  }));
  const unlistedMissing = Math.max(0, missing - missingCars.length);
  const year = u64(series.year) ?? 0;
  return {
    id: str(series.id), name: str(series.name), year, owned, total, missing, unlistedMissing,
    completionBp: total ? Math.floor((owned * 10000) / total) : 0,
    slots, missingCars,
  };
}

export function lotsForMissing(views: any[], lots: Lot[]) {
  const wanted = new Set<string>();
  for (const v of views) for (const m of v.missingCars) { const k = toyKey(m.toyNumber); if (k) wanted.add(k); }
  return (lots || []).filter((l) => l.available !== false && wanted.has(toyKey(l.toyNumber)))
    .map((l) => ({ id: str(l.id), toyNumber: str(l.toyNumber), title: str(l.title), price: str(l.price) }));
}

// ---- CSV ----
export class CsvError extends Error { code: string; constructor(code: string, message: string) { super(message); this.code = code; } }

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let i = 0;
  let inQuotes = false, closed = false, fieldStarted = false, rowStarted = false;
  let line = 1;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; closed = true; i++; continue;
      }
      if (ch === "\n") line++;
      field += ch; i++; continue;
    }
    if (ch === ",") { row.push(field); field = ""; closed = false; fieldStarted = false; rowStarted = true; i++; continue; }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      i++; line++;
      row.push(field); rows.push(row); row = []; field = "";
      closed = false; fieldStarted = false; rowStarted = false; continue;
    }
    if (ch === '"') {
      if (fieldStarted || closed) throw new CsvError("bad_csv", `Unexpected quote in an unquoted field on line ${line}.`);
      inQuotes = true; fieldStarted = true; rowStarted = true; i++; continue;
    }
    if (closed) throw new CsvError("bad_csv", `Unexpected character after a closing quote on line ${line}.`);
    field += ch; fieldStarted = true; rowStarted = true; i++;
  }
  if (inQuotes) throw new CsvError("bad_csv", `A quoted field is not closed (started before line ${line}).`);
  if (rowStarted || fieldStarted || closed || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const headerKey = (h: string) => {
  let t = h.trim();
  if (t.startsWith("\ufeff")) t = t.slice(1);
  return t.toLowerCase().replace(/[ _-]/g, "");
};

export function parseCollectionCsv(text: string): Car[] {
  if (Buffer.byteLength(text, "utf8") > MAX_CSV_BYTES) throw new CsvError("too_large", "The file is larger than 2 MiB.");
  const body = text.startsWith("\ufeff") ? text.slice(1) : text;
  const rows = parseCsv(body);
  if (!rows.length) throw new CsvError("empty_csv", "The file is empty.");
  const headers = rows[0].map(headerKey);
  const find = (names: string[]) => { for (const nm of names) { const i = headers.indexOf(nm); if (i >= 0) return i; } return -1; };
  const toy = find(["toynumber", "toy", "toy#", "cartoynumber"]);
  const name = find(["name"]);
  const casting = find(["castingname", "casting"]);
  const year = find(["year"]);
  const release = find(["releaseyear"]);
  const color = find(["color", "colour"]);
  if (toy < 0 && name < 0 && casting < 0) throw new CsvError("missing_columns", "The header row needs a toy_number column, a name column, or both.");
  if (rows.length - 1 > MAX_ROWS) throw new CsvError("too_many_rows", "The file has more than 20,000 data rows.");
  const cars: Car[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (row.every((f) => !f.trim())) continue;
    if (row.length !== headers.length) throw new CsvError("bad_csv", `Row ${r + 1} has ${row.length} fields, but the header has ${headers.length}.`);
    const cell = (c: number) => (c >= 0 ? row[c] ?? "" : "");
    const t = cell(toy).trim();
    const nm = cell(casting).trim() || cell(name).trim();
    const yr = cell(release).trim() || cell(year).trim();
    cars.push({ toy: t, name: normalize(nm), year: firstYear(yr), color: normalize(cell(color)) });
  }
  return cars;
}

export function safeCell(v: string): string {
  if (!v) return v;
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}
export function csvQuote(v: string): string {
  return /[,"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
export function exportMissingCsv(views: any[]): string {
  let out = "series,series_year,position,toy_number,name,color,year\r\n";
  for (const v of views) for (const m of v.missingCars) {
    out += [v.name, String(v.year), m.position, m.toyNumber, m.name, m.color, m.year].map((c) => csvQuote(safeCell(c))).join(",") + "\r\n";
  }
  return out;
}

const err = (code: string, message: string) => ({ ok: false, error: { code, message } });

export function runJson(input: string): any {
  if (Buffer.byteLength(input, "utf8") > MAX_INPUT_BYTES) return err("too_large", `The request is larger than ${MAX_INPUT_BYTES} bytes.`);
  let root: any;
  try { root = JSON.parse(input); } catch { return null; } // blood reports its own message; parity compares the code only
  if (root === null || typeof root !== "object" || Array.isArray(root)) return err("bad_request", "The request must be a JSON object.");
  const series: Series[] = [];
  if (root.series !== undefined) {
    if (!Array.isArray(root.series)) return err("bad_request", "'series' must be an array.");
    for (const s of root.series) {
      if (s === null || typeof s !== "object" || Array.isArray(s)) return err("bad_request", "Each series must be an object.");
      series.push(s);
    }
  }
  let collection: Car[] = [];
  if (root.csv !== undefined) {
    if (typeof root.csv !== "string") return err("bad_csv", "'csv' must be a string.");
    try { collection = parseCollectionCsv(root.csv); } catch (e: any) { return err(e.code ?? "bad_csv", e.message); }
  } else if (root.collection !== undefined) {
    if (!Array.isArray(root.collection)) return err("bad_request", "'collection' must be an array.");
    if (root.collection.length > MAX_ROWS) return err("too_many_rows", `The collection has more than ${MAX_ROWS} rows.`);
    collection = root.collection.map(carIdentity);
  }
  const lots: Lot[] = Array.isArray(root.lots) ? root.lots : [];
  const result = matchSeries(series, collection);
  const out = { ok: true, series: result.views, ranked: result.ranked, lots: lotsForMissing(result.views, lots) };
  if (root.export === true) return { ok: true, csv: exportMissingCsv(result.views), result: out };
  return out;
}
