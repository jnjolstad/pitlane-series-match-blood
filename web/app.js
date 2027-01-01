// Browser adapter for Series Match. Reads files locally, calls the Blood WASM
// matcher, and renders results. It never sends collection data anywhere.
import { SeriesMatchEngine } from "./wasm-host.mjs";

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_ROWS = 20000;

const $ = (id) => document.getElementById(id);
const state = { engine: null, catalog: null, collection: null, source: "", result: null, selected: 0 };

function setStatus(text) { $("status").textContent = text; }
function showError(text) {
  const el = $("error");
  el.textContent = text;
  el.hidden = !text;
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function tag(kind, text) { return el("span", { class: `tag tag--${kind}`, text }); }

async function match() {
  const request = {
    series: state.catalog.series,
    lots: state.catalog.lots,
    export: true,
  };
  if (state.collection.kind === "csv") request.csv = state.collection.text;
  else request.collection = state.collection.items;
  const response = JSON.parse(await state.engine.run(JSON.stringify(request)));
  if (!response.ok) {
    const e = response.error || {};
    showError(`${e.message || "The collection could not be matched."} (${e.code || "error"})`);
    return false;
  }
  showError("");
  state.result = response;
  return true;
}

function pct(bp) { return `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 1)}%`; }

function renderSeriesList() {
  const select = $("series-select");
  select.replaceChildren();
  state.result.result.series.forEach((s, i) => {
    select.append(el("option", { value: String(i), text: `${s.name} (${s.year}) — ${s.owned}/${s.total}` }));
  });
  select.value = String(state.selected);
  const ranked = $("ranked");
  ranked.replaceChildren();
  const r = state.result.result;
  if (!r.ranked.length) ranked.append(el("li", { text: "No started, incomplete series." }));
  for (const i of r.ranked) {
    const s = r.series[i];
    const b = el("button", { type: "button", text: `${s.name} (${s.year}): ${pct(s.completionBp)}, ${s.missing} missing` });
    b.addEventListener("click", () => { state.selected = i; render(); });
    ranked.append(el("li", {}, [b]));
  }
}

function download(name, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function exportSeries(s) {
  let out = "series,series_year,position,toy_number,name,color,year\r\n";
  for (const m of s.missingCars) {
    out += [s.name, s.year, m.position, m.toyNumber, m.name, m.color, m.year].map(csvEscape).join(",") + "\r\n";
  }
  download(`missing-${s.id || "series"}.csv`, out);
}

function renderDetail() {
  const r = state.result.result;
  const s = r.series[state.selected];
  const box = $("detail");
  box.replaceChildren();
  if (!s) { box.append(el("p", { text: "No series in the catalog." })); return; }
  box.append(el("h2", { text: `${s.name} (${s.year})` }));
  box.append(el("div", { class: "summary" }, [
    el("span", { class: "pct", text: pct(s.completionBp) }),
    el("span", { text: `${s.owned} of ${s.total} owned · ${s.missing} missing` }),
  ]));
  box.append(el("div", { class: "bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(s.completionBp / 100)) }, [
    el("span", { style: `width:${s.completionBp / 100}%` }),
  ]));
  if (s.unlistedMissing > 0) {
    const n = s.unlistedMissing;
    box.append(el("p", { class: "note", id: "unlisted-note", text: `${n} more car${n === 1 ? "" : "s"} in this series ${n === 1 ? "isn't" : "aren't"} in the catalog.` }));
  }
  const exportOne = el("button", { class: "btn", type: "button", id: "export-series", text: "Export missing cars in this series" });
  exportOne.addEventListener("click", () => exportSeries(s));
  const exportAll = el("button", { class: "btn", type: "button", id: "export-all", text: "Export missing cars in all series" });
  exportAll.addEventListener("click", () => download("missing-cars.csv", state.result.csv));
  box.append(el("div", { class: "actions" }, [exportOne, exportAll]));

  const rows = s.slots.map((slot) => {
    let status;
    if (slot.bonus) status = slot.owned ? tag("bonus", "Bonus · owned") : tag("bonus", "Bonus · not counted");
    else if (slot.owned && slot.uncertain) status = tag("warn", "Uncertain match");
    else if (slot.owned) status = tag("ok", "Confirmed");
    else status = tag("miss", "Missing");
    return el("tr", {}, [
      el("td", { text: slot.position || slot.slotKey }),
      el("td", { text: slot.toyNumber }),
      el("td", { text: slot.name }),
      el("td", { text: slot.color }),
      el("td", {}, [status]),
    ]);
  });
  box.append(el("table", {}, [
    el("thead", {}, [el("tr", {}, ["Pos.", "Toy #", "Name", "Colour", "Status"].map((h) => el("th", { text: h })))]),
    el("tbody", {}, rows),
  ]));

  box.append(el("h3", { text: "Missing cars" }));
  if (!s.missingCars.length) box.append(el("p", { text: s.missing ? "None of the catalogued cars are missing." : "Nothing missing." }));
  else {
    box.append(el("ul", { id: "missing-list" }, s.missingCars.map((m) => el("li", { text: `${m.position ? m.position + " · " : ""}${m.name}${m.toyNumber ? " (" + m.toyNumber + ")" : ""}${m.color ? " · " + m.color : ""}` }))));
  }

  const missingToys = new Set(s.missingCars.map((m) => m.toyNumber.trim().toUpperCase()).filter(Boolean));
  const lots = r.lots.filter((l) => missingToys.has(l.toyNumber.trim().toUpperCase()));
  box.append(el("h3", { text: "Synthetic auction lots for missing cars" }));
  if (!lots.length) box.append(el("p", { text: "No synthetic lots match the missing cars." }));
  else box.append(el("ul", { class: "lots", id: "lots" }, lots.map((l) => el("li", { text: `${l.title} · toy # ${l.toyNumber}${l.price ? " · " + l.price : ""} · ${l.id}` }))));
  box.append(el("p", { class: "status", text: "Lots are synthetic sample data. Nothing is looked up online." }));
}

function render() {
  $("results").hidden = false;
  renderSeriesList();
  renderDetail();
}

async function useCollection(collection, source) {
  state.collection = collection;
  state.source = source;
  if (await match()) {
    state.selected = state.result.result.ranked.length ? state.result.result.ranked[0] : 0;
    render();
    const r = state.result.result;
    setStatus(`${source}: matched against ${r.series.length} series.`);
  }
}

async function loadSample() {
  const res = await fetch("/collection.csv");
  const text = await res.text();
  await useCollection({ kind: "csv", text }, "Synthetic sample collection");
}

async function importFile(file) {
  if (!file) return;
  if (file.size > MAX_CSV_BYTES) {
    showError(`"${file.name}" is ${(file.size / 1024 / 1024).toFixed(2)} MiB. The limit is 2 MiB.`);
    return;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    showError(`"${file.name}" is not valid UTF-8 text.`);
    return;
  }
  // Row limit is also enforced by the matcher; checking here gives a faster message.
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== "").length;
  if (lines - 1 > MAX_ROWS && !text.includes('"')) {
    showError(`"${file.name}" has more than 20,000 data rows.`);
    return;
  }
  await useCollection({ kind: "csv", text }, `Imported ${file.name}`);
}

async function init() {
  try {
    const [wasmRes, catalogRes] = await Promise.all([fetch("/series-match.wasm"), fetch("/catalog.json")]);
    state.engine = await SeriesMatchEngine.create(await wasmRes.arrayBuffer());
    state.catalog = await catalogRes.json();
  } catch (e) {
    showError(`The matcher could not be loaded: ${e.message}`);
    return;
  }
  $("load-sample").addEventListener("click", () => loadSample().catch((e) => showError(e.message)));
  $("csv-file").addEventListener("change", (ev) => importFile(ev.target.files[0]).catch((e) => showError(e.message)));
  $("series-select").addEventListener("change", (ev) => { state.selected = Number(ev.target.value); renderDetail(); });
  $("clear").addEventListener("click", () => {
    state.collection = null;
    state.result = null;
    $("results").hidden = true;
    $("csv-file").value = "";
    showError("");
    setStatus("Cleared. Load the sample or import a CSV.");
  });
  await loadSample();
  document.body.dataset.ready = "true";
}

init();
