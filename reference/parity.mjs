// Parity test: Blood native CLI, Blood WASM (Node) and the TypeScript reference
// must return identical results for every seeded generated case.
// Usage: node reference/parity.mjs [--seed 20270101] [--count 600]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runJson } from "./series-match.ts";
import { generateCases } from "./generate.mjs";
import { SeriesMatchWasm } from "../web/wasm-host.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : fallback; };
const seed = opt("--seed", 20270101);
const count = opt("--count", 600);

const cli = path.join(root, "build/series-match");
const wasm = await SeriesMatchWasm.load(fs.readFileSync(path.join(root, "build/series-match.wasm")));

function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value);
}

function nativeRun(request) {
  return execFileSync(cli, ["match", "-"], { input: request, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
}

const cases = generateCases(seed, count);
let mismatches = 0;
let errors = 0;
const stats = { csv: 0, export: 0, uncertainSlots: 0, unlisted: 0 };
for (const c of cases) {
  const request = JSON.stringify(c.request);
  const native = nativeRun(request);
  const viaWasm = wasm.run(request);
  const ts = runJson(request);
  const n = JSON.parse(native);
  const w = JSON.parse(viaWasm);
  if (c.request.csv !== undefined) stats.csv++;
  if (c.request.export) stats.export++;
  const body = n.result ?? n;
  for (const s of body.series ?? []) {
    stats.uncertainSlots += s.slots.filter((x) => x.uncertain).length;
    if (s.unlistedMissing > 0) stats.unlisted++;
  }
  if (n.ok === false) errors++;
  const sameNW = canonical(n) === canonical(w);
  let sameNT;
  if (ts === null) sameNT = n.ok === false && n.error?.code === "bad_json";
  else if (n.ok === false || ts.ok === false) sameNT = n.ok === ts.ok && n.error?.code === ts.error?.code;
  else sameNT = canonical(n) === canonical(ts);
  if (!sameNW || !sameNT) {
    mismatches++;
    if (mismatches <= 3) {
      console.error(`mismatch in case ${c.index}`);
      fs.mkdirSync(path.join(root, "build/parity-failures"), { recursive: true });
      fs.writeFileSync(path.join(root, `build/parity-failures/case-${c.index}.json`), JSON.stringify({ request: c.request, native: n, wasm: w, ts }, null, 2));
    }
  }
}
if (wasm.liveAllocations !== 0) {
  console.error(`WASM leak: ${wasm.liveAllocations} allocations still live`);
  mismatches++;
}
console.log(`parity: seed=${seed} cases=${count} mismatches=${mismatches} errorResponses=${errors} csvCases=${stats.csv} exportCases=${stats.export} uncertainSlots=${stats.uncertainSlots} seriesWithUnlisted=${stats.unlisted}`);
process.exit(mismatches ? 1 : 0);
