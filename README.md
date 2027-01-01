# Series Match

Series Match is a die-cast series matcher written in Blood. You load a synthetic sample collection or your own CSV file, pick a series, and see confirmed matches, uncertain matches, completion, missing cars and synthetic auction lots for those missing cars. It is a standalone showcase inspired by the series matching in Pitlane Garage, Joar's own product. It was written fresh from a behavioural specification and uses synthetic data only.

> Independent project by Njølstad Digital. Not affiliated with or endorsed by Anomaly. Blood is named only to describe compatibility or subject matter.

**Tested compiler:** Blood 0.0.29. **Web framework:** blood-web, commit `26f3f38ece596039213d45986e4810ca047f321c` (experimental). **Status:** local build only; nothing has been deployed.

## What is in the repository

| Path | Contents |
| --- | --- |
| `pkg/series_match/` | Pure matching core: normalization, matching, slots, ranking, CSV import and export, JSON request handling. No host capabilities. |
| `pkg/cli/` | Native CLI (`series-match`). |
| `pkg/wasm/` | Freestanding `wasm32-unknown-unknown` module exporting `sm_run` and `sm_version`, sharing the same core. |
| `pkg/site/` | Static site generator for the demo, written in Blood with blood-web. |
| `web/` | Browser adapter (`app.js`), WASM host adapter (`wasm-host.mjs`) and stylesheet. |
| `worker/` | Cloudflare Worker that serves the static demo and adds security and noindex headers. |
| `reference/` | Independent TypeScript reference, seeded case generator and parity test. |
| `fixtures/` | Synthetic catalog, synthetic lots and a synthetic sample collection. |
| `tools/gen_nfkd.mjs` | Regenerates the NFKD table used for normalization. |

## Setup

You need Blood 0.0.29 (the pin is in `workspace.blood`), Clang and `wasm-ld` (LLD), and Node 24 or newer for the TypeScript reference and parity test.

```sh
blood --version          # blood 0.0.29
blood pkg fetch          # fetches blood-web at the pinned commit
```

## Test

```sh
sh scripts/test.sh
```

This runs `blood check`, `blood test`, `blood lint`, builds the CLI and the WASM module, and runs the parity test (`node reference/parity.mjs --count 600`). Set `PARITY_CASES` to change the number of generated cases.

## Run the demo locally

```sh
sh scripts/build-site.sh
npm ci
npx wrangler dev --local
```

Then open the local URL that Wrangler prints. The demo starts with the synthetic sample collection. Use **Import your CSV** to load your own file; the file is read in the browser and never uploaded. There is no server API.

### CLI examples

```sh
build/series-match match request.json                       # JSON request with series, collection and lots
build/series-match import fixtures/catalog.json fixtures/collection.csv
build/series-match export fixtures/catalog.json fixtures/collection.csv   # missing cars as CSV
build/series-match normalize "Crème Brûlée"
```

A JSON request looks like this:

```json
{
  "series": [{ "id": "night-circuit-2024", "name": "Night Circuit", "year": 2024, "declaredTotal": 5,
               "cars": [{ "slotKey": "1/5", "toyNumber": "NC101", "name": "Cobalt Comet", "color": "Blue", "year": "2024" }] }],
  "collection": [{ "toyNumber": "nc101" }],
  "lots": []
}
```

Use `"csv": "..."` instead of `"collection"` to import a collection CSV, and `"export": true` to also get the missing cars as CSV.

## Matching rules

- **Normalization:** Unicode lowercase, NFKD, remove combining marks U+0300–U+036F, replace the literal `&amp;` with ` and `, replace every character outside a–z and 0–9 with a space, collapse spaces and trim.
- **Exact match:** the car's own toy number equals a series entry's toy number, ignoring case and surrounding whitespace. A multipack assortment ID is never used as the car's toy number.
- **Fallback:** if a car's toy number did not match, it matches entries with the same normalized name, release year and colour, when all three are present. These matches are marked uncertain.
- **Slots:** entries are grouped by slot key, then toy number, then name. Colour variants of one slot count once. A slot is bonus only if all its entries are bonus, and bonus slots are excluded from totals.
- **Totals:** total = declared total if it is at least the number of known required slots, otherwise the number of known required slots. Missing = total − owned. Completion = owned / total, or 0 if total is 0.
- **Unlisted missing:** `unlistedMissing` = missing − the missing cars the catalog lists. It counts slots that the declared total includes but the catalog does not list. The demo shows it as, for example, "2 more cars in this series aren't in the catalog."
- **Ranking:** started, incomplete series are ranked by highest completion, then fewest missing, then name, then year.

## CSV format and limits

The header row needs a `toy_number` column, a `name` column, or both. Optional columns: `casting_name`, `year`, `release_year`, `color` (or `colour`) and `assortment_id` (accepted, never used for matching). Column names ignore case, spaces, underscores and hyphens.

Limits: 2 MiB and 20,000 data rows. Malformed CSV (unclosed quotes, stray quotes, wrong field counts), missing columns and oversized files produce a clear error.

CSV export prefixes text cells that begin with `=`, `+`, `-`, `@`, a tab or a carriage return with an apostrophe, to prevent spreadsheet formula injection.

## WebAssembly interface

- `sm_run(input_ptr, input_len, out_ptr, out_len) -> u64` runs one JSON request and writes the JSON response into `out`. It returns the full response length; if that is larger than `out_len`, allocate a larger buffer and call again.
- Allocate buffers with `blood_alloc(len, align)` and release them with `blood_free(ptr, len)`, passing the same length that was allocated. `web/wasm-host.mjs` frees both buffers after every call.
- Call `__wasm_call_ctors()` once if it is exported.
- Refresh memory views after each call, because memory can grow.
- After a trap the instance refuses further calls. `SeriesMatchEngine` discards it and creates a new instance.

## Documented differences and limitations

- **Completion format:** results carry `completionBp`, completion in basis points (owned × 10000 / total, rounded down), so results do not depend on floating-point formatting.
- **Name ordering:** ties are broken by comparing Unicode scalar values (UTF-8 byte order), not locale-aware sorting. This is deterministic across native, WASM and the TypeScript reference.
- **Series entry year:** the first four-digit year is taken from a series entry's year as well as from collection cars. A reference that compares the series year as a plain string could differ if a series year contains other text.
- **Normalization table:** Blood 0.0.29 has Unicode lowercasing but no NFKD, so the core uses a generated NFKD table (`pkg/series_match/nfkd_table.blood`, from Node's Unicode 17.0 data). Normalization matched the JavaScript rules for every Unicode scalar value plus sample strings.
- **JavaScript adapter:** the pages are generated by blood-web, but file reading, WASM calls and rendering use a small JavaScript adapter (`web/app.js`, `web/wasm-host.mjs`).
- **Toy numbers:** numeric JSON toy numbers are read as text. Boolean values are ignored.
- **Lots:** auction lots are synthetic sample data bundled with the demo. Nothing is looked up online.
- **Proofpage:** the README examples have not been checked with Proofpage, which is not built yet.

## Preview deployment (only after approval)

No deployment has been made. After explicit approval, and only to `*.workers.dev`:

```sh
sh scripts/build-site.sh
npx wrangler deploy --dry-run --outdir /tmp/pitlane-series-match-blood-preview-dry-run
npx wrangler deploy
```

`wrangler.jsonc` has no routes or custom domain.

## Licence

MIT, see `LICENSE`. Third-party notices are in `THIRD-PARTY-NOTICES.md`.
