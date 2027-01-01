# Benchmarks

Measured results only. Reproduce with:

```sh
sh scripts/build-site.sh
node reference/bench.mjs
```

## Method

- **Hardware:** Intel Xeon Processor, 8 cores, Linux x64. The machine is shared with other work (load average about 1.0–1.8 during the runs), so treat small differences with care.
- **Versions:** Blood 0.0.29 (#60aab0c7), Node v24.24.0. WASM built with `--emit cdylib --target wasm32-unknown-unknown --opt z`.
- **Workloads:** the synthetic fixtures repeated 1×, 10× and 100×, sent as one JSON request with a CSV collection.
- **Warm-up:** 20 calls each for WASM and TypeScript; 2 process runs for the native CLI.
- **Repetitions:** 7 repetitions; each repetition averages 200 iterations (20 for the large workload). The tables show the median and minimum of the repetition averages.
- **What is timed:**
  - **TypeScript reference:** `runJson`, including `JSON.parse`, matching and building the result object (not serializing it).
  - **Blood WASM in Node:** `SeriesMatchWasm.run`, including UTF-8 encoding, copying into WASM memory, allocation and freeing of both buffers, matching, and UTF-8 decoding of the JSON response.
  - **Blood native CLI:** one full `series-match match -` process per call, including process start, stdin/stdout and JSON parsing and serialization. It is not comparable to the in-process numbers.

## Results (second run)

| Workload | Request size | Blood WASM (Node) | TypeScript reference | Blood native CLI (per process) |
| --- | --- | --- | --- | --- |
| small: 5 series, 8 rows | 4,139 B | 0.163 ms (min 0.150) | 0.071 ms (min 0.066) | 2.562 ms (min 2.018) |
| medium: 50 series, 80 rows | 34,487 B | 5.527 ms (min 5.426) | 2.362 ms (min 2.196) | 5.023 ms (min 4.679) |
| large: 500 series, 800 rows | 338,417 B | 460.716 ms (min 446.745) | 205.868 ms (min 193.068) | 168.309 ms (min 162.057) |

WASM compile and instantiate: median 4.519 ms (min 1.815) over 7 runs. WASM module size: 473,108 bytes. Native CLI size: 670,016 bytes.

First run, for comparison: small 0.168 / 0.076 / 2.728 ms; medium 5.315 / 2.223 / 5.518 ms; large 450.923 / 196.629 / 164.386 ms (WASM / TypeScript / native CLI).

## Reading the results

- In these measurements the Blood WASM matcher is slower than the TypeScript reference: about 2.3× on the small and medium workloads and about 2.2× on the large one. No speedup is claimed.
- The WASM numbers include data transfer between JavaScript and WASM memory (UTF-8 encoding and decoding, copies, allocation and freeing). This benchmark does not separate that overhead from matching time.
- The native CLI time is dominated by process startup on the small workload.
- Time grows faster than linearly with input size for both implementations, which fits the fallback matching step comparing collection cars with series entries.
