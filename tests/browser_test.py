from playwright.sync_api import sync_playwright
import os
import sys, tempfile, subprocess
D = (sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()) + "/"
BASE = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8797"
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "browser_fixtures.py"), D], check=True)
results=[]
def check(name, cond, info=""):
    results.append((name, bool(cond))); print(("PASS " if cond else "FAIL ") + name + (f" :: {info}" if info else ""))
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(accept_downloads=True, viewport={"width":1200,"height":1000})
    pg = ctx.new_page()
    errors=[]; reqs=[]
    pg.on("console", lambda m: errors.append(m.text) if m.type=="error" else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("request", lambda r: reqs.append(f"{r.method} {r.url}"))
    pg.goto(BASE + "/")
    pg.wait_for_selector("body[data-ready='true']")
    check("sample loads", "matched against 5 series" in pg.inner_text("#status"), pg.inner_text("#status"))

    def upload(f):
        pg.set_input_files("#csv-file", D+f)
        pg.wait_for_timeout(700)
        return pg.inner_text("#status"), (pg.inner_text("#error") if pg.is_visible("#error") else "")

    st, err = upload("valid.csv")
    detail = pg.inner_text("#detail")
    check("valid CSV import", "Imported valid.csv" in st and not err, st)
    pg.select_option("#series-select", label=[o for o in pg.locator("#series-select option").all_text_contents() if o.startswith("Fjord")][0])
    fjord = pg.inner_text("#detail")
    check("imported rows matched", "1 of 4 owned" in fjord, fjord.splitlines()[1] if len(fjord.splitlines())>1 else fjord)

    for f, code in [("malformed.csv","bad_csv"),("nocols.csv","missing_columns"),("badrows.csv","bad_csv"),("big.csv","limit is 2 MiB"),("manyrows.csv","more than 20,000 data rows"),("latin1.csv","UTF-8")]:
        st, err = upload(f)
        check(f"error for {f}", code in err, err)

    # export downloads after valid import again
    upload("valid.csv")
    with pg.expect_download() as d:
        pg.click("#export-all")
    dl = d.value
    path = D + "dl-all.csv"; dl.save_as(path)
    content = open(path).read()
    check("export all download", dl.suggested_filename == "missing-cars.csv" and content.startswith("series,series_year"), dl.suggested_filename + " | " + content.splitlines()[0])
    with pg.expect_download() as d:
        pg.click("#export-series")
    dl = d.value
    dl.save_as(D + "dl-series.csv")
    check("export series download", dl.suggested_filename.startswith("missing-") and dl.suggested_filename.endswith(".csv"), dl.suggested_filename)

    # WASM trap recovery in the browser: force a trap by calling sm_run with an out-of-bounds input pointer.
    trap = pg.evaluate("""async () => {
        const mod = await import('/wasm-host.mjs');
        const bytes = await (await fetch('/series-match.wasm')).arrayBuffer();
        const engine = await mod.SeriesMatchEngine.create(bytes);
        const before = engine.wasm;
        let trapped = false;
        try { before.exports.sm_run(0xfffffff0, 64, 0xfffffff0, 64); } catch (e) { trapped = e instanceof WebAssembly.RuntimeError; }
        before.trapped = trapped;
        let reuseRejected = false;
        try { before.run('{}'); } catch (e) { reuseRejected = e instanceof mod.SeriesMatchTrap; }
        const out = JSON.parse(await engine.run(JSON.stringify({series: [], collection: []})));
        return { trapped, reuseRejected, restarts: engine.restarts, replaced: engine.wasm !== before, ok: out.ok, live: engine.wasm.liveAllocations };
    }""")
    check("WASM trap recovery", trap["trapped"] and trap["reuseRejected"] and trap["replaced"] and trap["ok"] and trap["live"] == 0, str(trap))

    # repeated runs free memory
    mem = pg.evaluate("""async () => {
        const mod = await import('/wasm-host.mjs');
        const w = await mod.SeriesMatchWasm.load(await (await fetch('/series-match.wasm')).arrayBuffer());
        const cat = await (await fetch('/catalog.json')).json();
        const csv = await (await fetch('/collection.csv')).text();
        for (let i = 0; i < 200; i++) w.run(JSON.stringify({series: cat.series, lots: cat.lots, csv, export: true}));
        return { live: w.liveAllocations, pages: w.exports.memory.buffer.byteLength };
    }""")
    check("repeated runs free memory", mem["live"] == 0, str(mem))

    check("no console errors", len(errors) == 0, str(errors))
    non_get = [r for r in reqs if not r.startswith("GET ")]
    foreign = [r for r in reqs if "localhost:8797" not in r]
    check("only same-origin GET requests", not non_get and not foreign, f"{len(reqs)} requests")
    b.close()
print(f"{sum(1 for _, ok in results if ok)}/{len(results)} browser checks passed")
