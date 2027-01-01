// Modified: 2026-12-31
import {complex} from '../../../np-math/src/complex';
import encoded from './nodalWasmData';

// Undefined until the first inversion. Null disables further attempts in this host.
let kernel;

function initialize() {
    if (!encoded || !globalThis.WebAssembly || !globalThis.atob) return null;
    const bytes = Uint8Array.from(globalThis.atob(encoded), char => char.charCodeAt(0));
    const module = new globalThis.WebAssembly.Module(bytes);
    const {exports} = new globalThis.WebAssembly.Instance(module);
    exports.__wasm_call_ctors?.();
    return exports;
}

function invert(wasm, rows) {
    const n = rows.length;
    const count = 2 * n * n;
    const size = count * Float64Array.BYTES_PER_ELEMENT;
    if (size >= 2 ** 32) return null;
    const pointer = wasm.blood_alloc(size, 16) >>> 0;
    if (!pointer) return null;
    const input = new Float64Array(wasm.memory.buffer, pointer, count);
    let offset = 0;
    for (const row of rows) {
        for (const z of row) {
            input[offset++] = z.x;
            input[offset++] = z.y;
        }
    }
    const status = wasm.matrix_invert(n, pointer, count);
    // A solver error leaves the instance usable. Let the existing JS path
    // resolve singular/nonfinite cases and retain its frequency diagnostics.
    if (status !== 0) {
        wasm.blood_free(pointer, size);
        return null;
    }
    // The allocator may have grown memory during inversion.
    const output = new Float64Array(wasm.memory.buffer, pointer, count);
    const inverse = [];
    offset = 0;
    for (let i = 0; i < n; i++) {
        const row = [];
        for (let j = 0; j < n; j++) row.push(complex(output[offset++], output[offset++]));
        inverse.push(row);
    }
    wasm.blood_free(pointer, size);
    return inverse;
}

export function wasmInverse(rows) {
    try {
        if (kernel === undefined) kernel = initialize();
        return kernel && invert(kernel, rows);
    } catch {
        // Compilation may be forbidden by CSP. After a trap Blood requires
        // discarding the instance without calling even its allocator again.
        kernel = null;
        return null;
    }
}
