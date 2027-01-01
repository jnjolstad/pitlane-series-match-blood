// Seeded generator of parity cases. Same seed -> same cases.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ["Cobalt Comet", "Paper Plane", "Moss Hauler", "Amber Taxi", "Violet Van", "Crème Brûlée", "Blåbær Bil", "Ørn &amp; Ærfugl", "Ｆｕｌｌｗｉｄｔｈ", "İstanbul Cab", "Straße GT", "Night-Rider", "  spaced   name "];
const COLORS = ["Blue", "Red", "White", "Grønn", "Crème", "spectraflame", "", "BLÅ"];
const YEARS = ["2024", "2023", 2022, "2024 (retool)", "", "n/a"];
const TOYS = ["NW01", "NW02", "NW03", "NW04", "NW05", "NW00", "HL10", "HL11", "FR20", "", "nw02", " NW03 "];

export function generateCase(rand, index) {
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const seriesCount = 1 + Math.floor(rand() * 4);
  const series = [];
  for (let s = 0; s < seriesCount; s++) {
    const slots = 1 + Math.floor(rand() * 6);
    const cars = [];
    for (let k = 1; k <= slots; k++) {
      const toy = pick(TOYS.slice(0, 9));
      const variants = 1 + (rand() < 0.3 ? 1 : 0);
      for (let v = 0; v < variants; v++) {
        const e = { name: pick(NAMES), color: pick(COLORS), year: pick(YEARS) };
        if (rand() < 0.85) e.toyNumber = rand() < 0.1 ? toy.toLowerCase() : toy;
        if (rand() < 0.8) e.slotKey = `${k}/${slots}`;
        if (rand() < 0.7) e.positionIndex = k;
        if (rand() < 0.2) e.primary = true;
        if (rand() < 0.1) e.bonus = true;
        cars.push(e);
      }
    }
    if (rand() < 0.4) cars.push({ slotKey: `0/${slots}`, toyNumber: "NW00", name: "Chase", color: "Spectra", year: "2024", bonus: true, position: `0/${slots}` });
    const item = { id: `s${s}`, name: pick(["Night Circuit", "Harbor Line", "Fjord Rally", "Alpha", "alpha", "Beta"]), year: pick([2024, 2023, 0]), cars };
    if (rand() < 0.6) item.declaredTotal = Math.floor(rand() * (slots + 3));
    series.push(item);
  }
  const collection = [];
  const count = Math.floor(rand() * 10);
  for (let c = 0; c < count; c++) {
    const car = {};
    if (rand() < 0.7) car.toyNumber = pick(TOYS);
    if (rand() < 0.2) car.assortmentId = pick(TOYS);
    if (rand() < 0.5) {
      car.identification = { casting_name: pick(NAMES), release_year: pick(YEARS), color: pick(COLORS) };
    } else {
      car.name = pick(NAMES); car.year = pick(YEARS); car.color = pick(COLORS);
    }
    collection.push(car);
  }
  const lots = [];
  for (let l = 0; l < Math.floor(rand() * 4); l++) lots.push({ id: `L${l}`, toyNumber: pick(TOYS), title: `Lot ${l}`, price: `${l}`, available: rand() < 0.8 });
  const req = { series, collection, lots };
  if (rand() < 0.25) {
    const lines = ["toy_number,assortment_id,name,year,color"];
    for (const c of collection) {
      const id = c.identification ?? c;
      const q = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      lines.push([q(c.toyNumber ?? ""), q(c.assortmentId ?? ""), q(id.casting_name ?? id.name ?? ""), q(id.release_year ?? id.year ?? ""), q(id.color ?? "")].join(","));
    }
    delete req.collection;
    req.csv = lines.join(rand() < 0.5 ? "\r\n" : "\n") + "\n";
  }
  if (rand() < 0.2) req.export = true;
  return { index, request: req };
}

export function generateCases(seed, count) {
  const rand = rng(seed);
  return Array.from({ length: count }, (_, i) => generateCase(rand, i));
}
