// Modified: 2026-12-31
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { complex, matrix } from '../../src/np-math/index.js';

const { instance } = await WebAssembly.instantiate(await readFile(new URL('./np.wasm', import.meta.url)));
const wasm = instance.exports;
wasm.__wasm_call_ctors?.();

// Deterministic dense, strictly diagonally dominant systems.
function system(n) {
    let seed = 42;
    function sample() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (seed / 2 ** 32 - 0.5) / n;
    }
    return matrix(Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => complex(Number(i === j) + sample(), sample()))));
}

function invert(a) {
    const n = a.m.length;
    const count = n * n * 2;
    const size = count * 8;
    const ptr = wasm.blood_alloc(size, 16) >>> 0;
    if (!ptr) throw new Error('Wasm allocation failed');
    const input = new Float64Array(wasm.memory.buffer, ptr, count);
    let k = 0;
    for (const row of a.m) {
        for (const z of row) {
            input[k++] = z.x;
            input[k++] = z.y;
        }
    }
    const start = performance.now();
    const status = wasm.matrix_invert(n, ptr, count);
    const kernel = performance.now() - start;
    if (status) throw new Error(`Inversion failed (${status})`);
    const output = new Float64Array(wasm.memory.buffer, ptr, count);
    const rows = [];
    k = 0;
    for (let i = 0; i < n; i++) {
        const row = [];
        for (let j = 0; j < n; j++) row.push(complex(output[k++], output[k++]));
        rows.push(row);
    }
    wasm.blood_free(ptr, size);
    return { result: matrix(rows), kernel };
}

function verify(a, js, blood) {
    let delta = 0;
    let residual = 0;
    const n = a.m.length;
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
            const v = js.m[i][j];
            const w = blood.m[i][j];
            delta = Math.max(delta, Math.hypot(v.x - w.x, v.y - w.y));
            let x = -Number(i === j);
            let y = 0;
            for (let k = 0; k < n; k++) {
                const p = a.m[i][k];
                const q = blood.m[k][j];
                x += p.x * q.x - p.y * q.y;
                y += p.x * q.y + p.y * q.x;
            }
            residual = Math.max(residual, Math.hypot(x, y));
        }
    }
    assert.ok(delta < 1e-10 && residual < 1e-10, JSON.stringify({ delta, residual }));
    return { delta, residual };
}

function median(values) {
    return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function benchmark(n, samples) {
    const a = system(n);
    const times = { js: [], wasm: [], kernel: [], transfer: [] };
    let js;
    let blood;
    for (let i = 0; i < samples; i++) {
        for (const mode of i % 2 ? ['wasm', 'js'] : ['js', 'wasm']) {
            const start = performance.now();
            if (mode === 'js') {
                js = a.invertCplx();
                times.js.push(performance.now() - start);
            } else {
                const { result, kernel } = invert(a);
                const total = performance.now() - start;
                blood = result;
                times.wasm.push(total);
                times.kernel.push(kernel);
                times.transfer.push(total - kernel);
            }
        }
    }
    const errors = verify(a, js, blood);
    const ms = Object.fromEntries(Object.entries(times).map(([key, values]) => [key, median(values)]));
    console.log(JSON.stringify({ n, samples, ms, speedup: ms.js / ms.wasm, ...errors }));
}

const warmup = system(20);
for (let i = 0; i < 100; i++) {
    warmup.invertCplx();
    invert(warmup);
}
function sweep(nodal, rows) {
    const start = performance.now();
    const network = nodal(...rows);
    return { network, ms: performance.now() - start };
}

async function benchmarkNodal() {
    const { global, L, C, Ground, nodal } = await import('../../src/index.js');
    const bundle = await import('../../dist/nP.esm.js');
    global.fList = Array.from({ length: 101 }, (_, i) => 1e6 + i * 1e7);
    bundle.global.fList = global.fList;
    const l1 = L(5e-9);
    const c1 = C(2e-12);
    const g1 = Ground();
    const l2 = L(10e-9);
    const c2 = C(2e-12);
    const g2 = Ground();
    const l3 = L(5e-9);
    const rows = [
        [l1, 1, 2],
        [c1, 2, 5],
        [g1, 5],
        [l2, 2, 3],
        [c2, 3, 6],
        [g2, 6],
        [l3, 3, 4],
        ['out', 1, 4]
    ];
    const js = [], blood = [];
    let delta = 0;
    for (let i = 0; i < 18; i++) {
        const first = sweep(i % 2 ? bundle.nodal : nodal, rows);
        const second = sweep(i % 2 ? nodal : bundle.nodal, rows);
        const [a, b] = i % 2 ? [second, first] : [first, second];
        if (i >= 3) {
            js.push(a.ms);
            blood.push(b.ms);
        }
        for (const [f, row] of a.network.spars.entries()) {
            const other = b.network.spars[f];
            assert.equal(row[0], other[0]);
            for (let k = 1; k <= 4; k++) {
                delta = Math.max(delta, Math.hypot(row[k].x - other[k].x, row[k].y - other[k].y));
            }
        }
    }
    assert.ok(delta < 1e-10);
    console.log(JSON.stringify({ frequencies: global.fList.length, samples: js.length,
        js: median(js), wasm: median(blood), speedup: median(js) / median(blood), delta }));
}

if (process.argv[2] === '--nodal') {
    await benchmarkNodal();
} else {
    const sizes = process.argv.slice(2).map(Number);
    for (const n of sizes.length ? sizes : [10, 25, 50, 100, 250, 500, 1000]) {
        assert.ok(Number.isSafeInteger(n) && n > 0);
        benchmark(n, n <= 50 ? 51 : n <= 100 ? 11 : n <= 250 ? 5 : n <= 500 ? 3 : 1);
    }
}
