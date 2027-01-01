// Host adapter for the Series Match WebAssembly module. Works in browsers and Node.
//
// Calling convention (Blood 0.0.29, wasm32-unknown-unknown cdylib):
// - byte slices are passed as (ptr, len) pairs of u32;
// - sm_run(in_ptr, in_len, out_ptr, out_len) -> u64: writes the JSON response into
//   `out` and returns its full length. If the return value is larger than out_len,
//   the output was too small; allocate a bigger buffer and call again.
// - buffers come from blood_alloc(len, align) and must be released with
//   blood_free(ptr, len) using the same length that was allocated;
// - memory views are refreshed after every call because memory may grow;
// - after a trap the instance refuses further calls and must be discarded.

export class SeriesMatchTrap extends Error {}

export class SeriesMatchWasm {
  constructor(instance) {
    this.instance = instance;
    this.exports = instance.exports;
    this.trapped = false;
    this.live = new Map(); // ptr -> len, to check that every allocation is freed
    if (typeof this.exports.__wasm_call_ctors === "function") this.exports.__wasm_call_ctors();
  }

  static async load(source) {
    let module;
    if (source instanceof WebAssembly.Module) module = source;
    else if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) module = await WebAssembly.compile(source);
    else if (typeof Response !== "undefined" && source instanceof Response) module = await WebAssembly.compile(await source.arrayBuffer());
    else module = source;
    const instance = await WebAssembly.instantiate(module, {});
    return new SeriesMatchWasm(instance);
  }

  alloc(len) {
    const size = Math.max(1, len);
    const ptr = this.exports.blood_alloc(size, 1) >>> 0;
    if (ptr === 0) throw new Error("Series Match: WebAssembly memory allocation failed.");
    this.live.set(ptr, size);
    return ptr;
  }

  free(ptr) {
    const len = this.live.get(ptr);
    if (len === undefined) return;
    this.exports.blood_free(ptr, len);
    this.live.delete(ptr);
  }

  get liveAllocations() { return this.live.size; }

  /** Runs one JSON request string and returns the JSON response string. */
  run(request) {
    if (this.trapped) throw new SeriesMatchTrap("This WebAssembly instance trapped and must be discarded.");
    const input = new TextEncoder().encode(request);
    let inPtr = 0, outPtr = 0;
    try {
      inPtr = this.alloc(input.length);
      new Uint8Array(this.exports.memory.buffer, inPtr, input.length).set(input);
      let cap = Math.max(4096, input.length * 2);
      outPtr = this.alloc(cap);
      let n = Number(this.exports.sm_run(inPtr, input.length, outPtr, cap));
      if (n > cap) {
        this.free(outPtr);
        cap = n;
        outPtr = this.alloc(cap);
        n = Number(this.exports.sm_run(inPtr, input.length, outPtr, cap));
        if (n > cap) throw new Error("Series Match: response length changed between calls.");
      }
      // Copy out before freeing; refresh the view because memory may have grown.
      const bytes = new Uint8Array(this.exports.memory.buffer, outPtr, n).slice();
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (e) {
      if (e instanceof WebAssembly.RuntimeError) {
        this.trapped = true;
        throw new SeriesMatchTrap(`Series Match WebAssembly trapped: ${e.message}`);
      }
      throw e;
    } finally {
      if (inPtr) this.free(inPtr);
      if (outPtr) this.free(outPtr);
    }
  }
}

/** Keeps a healthy instance and recreates it after a trap. */
export class SeriesMatchEngine {
  constructor(module) { this.module = module; this.restarts = 0; }
  static async create(bytes) {
    const module = await WebAssembly.compile(bytes);
    const engine = new SeriesMatchEngine(module);
    engine.wasm = await SeriesMatchWasm.load(module);
    return engine;
  }
  async run(request) {
    if (!this.wasm || this.wasm.trapped) {
      this.wasm = await SeriesMatchWasm.load(this.module);
      this.restarts++;
    }
    try {
      return this.wasm.run(request);
    } catch (e) {
      if (e instanceof SeriesMatchTrap) {
        this.wasm = await SeriesMatchWasm.load(this.module);
        this.restarts++;
      }
      throw e;
    }
  }
}
