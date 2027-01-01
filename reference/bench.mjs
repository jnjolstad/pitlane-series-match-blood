// Benchmark: Blood native CLI, Blood WASM (Node) and the TypeScript reference.
// Usage: node reference/bench.mjs
// Prints measured numbers only. See BENCHMARKS.md for the method.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runJson } from "./series-match.ts";
import { SeriesMatchWasm } from "../web/wasm-host.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "build/series-match");
const wasm = await SeriesMatchWasm.load(fs.readFileSync(path.join(root, "build/series-match.wasm")));

// Deterministic workloads built from the synthetic fixtures.
function workload(scale) {
  const cat = JSON.parse(fs.readFileSync(path.join(root, "fixtures/catalog.json"), "utf8"));
  const csv = fs.readFileSync(path.join(root, "fixtures/collection.csv"), "utf8");
  const series = [];
  for (let i = 0; i < scale; i++) for (const s of cat.series) series.push({ ...s, id: `${s.id}-${i}` });
  let collection = csv;
  for (let i = 1; i < scale; i++) collection += csv.split("\n").slice(1).join("\n");
  return JSON.stringify({ series, lots: cat.lots, csv: collection });
}

function median(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }

function time(fn, iterations) {
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < iterations; i++) fn();
  const t1 = process.hrtime.bigint();
  return Number(t1 - t0) / 1e6 / iterations;
}

const workloads = [
  { name: "small (5 series, 8 collection rows)", scale: 1 },
  { name: "medium (50 series, 80 collection rows)", scale: 10 },
  { name: "large (500 series, 800 collection rows)", scale: 100 },
];

console.log(`cpu: ${os.cpus()[0].model}; cores: ${os.cpus().length}; node: ${process.version}; platform: ${os.platform()} ${os.arch()}`);
console.log(`blood: ${execFileSync("blood", ["--version"], { encoding: "utf8" }).trim()}`);
console.log(`wasm bytes: ${fs.statSync(path.join(root, "build/series-match.wasm")).size}; native bytes: ${fs.statSync(cli).size}`);

for (const w of workloads) {
  const req = workload(w.scale);
  const iterations = w.scale >= 100 ? 20 : 200;
  const reps = 7;
  // Warm-up
  for (let i = 0; i < 20; i++) { wasm.run(req); runJson(req); }
  const wasmTimes = [], tsTimes = [], nativeTimes = [];
  for (let r = 0; r < reps; r++) {
    wasmTimes.push(time(() => wasm.run(req), iterations));
    tsTimes.push(time(() => runJson(req), iterations));
  }
  // Native CLI: includes process start, stdin/stdout and JSON parsing each run.
  const cliRuns = w.scale >= 100 ? 5 : 10;
  for (let r = 0; r < 2; r++) execFileSync(cli, ["match", "-"], { input: req });
  for (let r = 0; r < reps; r++) nativeTimes.push(time(() => execFileSync(cli, ["match", "-"], { input: req }), cliRuns));
  const f = (x) => x.toFixed(3);
  console.log(`${w.name}: request ${Buffer.byteLength(req)} bytes | WASM median ${f(median(wasmTimes))} ms (min ${f(Math.min(...wasmTimes))}) | TypeScript median ${f(median(tsTimes))} ms (min ${f(Math.min(...tsTimes))}) | native CLI median ${f(median(nativeTimes))} ms (min ${f(Math.min(...nativeTimes))}) | iterations/rep ${iterations}, reps ${reps}`);
}

// WASM compile + instantiate time (cold start), median of 7.
const bytes = fs.readFileSync(path.join(root, "build/series-match.wasm"));
const cold = [];
for (let r = 0; r < 7; r++) {
  const t0 = process.hrtime.bigint();
  await SeriesMatchWasm.load(bytes);
  cold.push(Number(process.hrtime.bigint() - t0) / 1e6);
}
console.log(`WASM compile + instantiate: median ${median(cold).toFixed(3)} ms (min ${Math.min(...cold).toFixed(3)})`);
