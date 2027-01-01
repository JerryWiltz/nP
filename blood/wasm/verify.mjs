// Modified: 2026-12-31
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const bytes = await readFile(new URL('./np.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes, {});
const wasm = instance.exports;
wasm.__wasm_call_ctors?.();

function check(operation, args, input, expected, status = 0) {
    const size = input.length * Float64Array.BYTES_PER_ELEMENT;
    const ptr = wasm.blood_alloc(size, 16) >>> 0;
    assert.ok(ptr);
    new Float64Array(wasm.memory.buffer, ptr, input.length).set(input);
    assert.equal(operation(...args, ptr, input.length), status);
    // The solver can grow Wasm memory, invalidating the previous view.
    const output = new Float64Array(wasm.memory.buffer, ptr, input.length);
    for (const [i, value] of expected.entries()) {
        assert.ok(Math.abs(output[i] - value) <= 1e-12, `index ${i}: ${output[i]} vs ${value}`);
    }
    wasm.blood_free(ptr, size);
}

check(wasm.complex_mul, [], [1, 2, 3, 4], [-5, 10, 3, 4]);
check(wasm.matrix_invert, [2], [0, 0, 0, 1, 2, 0, 1, -1], [0.5, 0.5, 0.5, 0, 0, -1, 0, 0]);
const singular = [1, 0, 2, 0, 2, 0, 4, 0];
check(wasm.matrix_invert, [2], singular, singular, 2);
check(wasm.matrix_invert, [3], singular, singular, 1);
check(wasm.matrix_invert, [1], [3, 4], [0.12, -0.16]);
console.log('WebAssembly complex multiplication, inversion and error checks passed.');
