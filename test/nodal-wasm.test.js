// Modified: 2026-12-31
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import * as source from '../src/index.js';
import * as esm from '../dist/nP.esm.js';
import * as plugin from '../dist/nP.plugin.esm.js';

const cjs = createRequire(import.meta.url)('../dist/nP.cjs');
const browser = readFileSync(new URL('../dist/nP.js', import.meta.url), 'utf8');

function sweep(np) {
    np.global.fList = [1e6, 2e8, 1e9];
    const l1 = np.L(5e-9);
    const c1 = np.C(2e-12);
    const g1 = np.Ground();
    const r1 = np.R(10);
    return np.nodal(
        [l1, 1, 2],
        [c1, 2, 3],
        [g1, 3],
        [r1, 2, 4],
        ['out', 1, 4]
    );
}

const reference = sweep(source);

function compare(network) {
    assert.equal(network.spars.length, reference.spars.length);
    for (const [i, row] of network.spars.entries()) {
        assert.equal(row[0], reference.spars[i][0]);
        assert.equal(row.length, 5);
        for (let j = 1; j < row.length; j++) {
            const expected = reference.spars[i][j];
            assert.ok(Math.hypot(row[j].x - expected.x, row[j].y - expected.y) < 1e-12);
        }
        for (const [j, z] of network.noise[i].C.flat().entries()) {
            const expected = reference.noise[i].C.flat()[j];
            assert.ok(Math.hypot(z.x - expected.x, z.y - expected.y) < 1e-30);
        }
    }
}

function browserApi(api) {
    const context = {atob, WebAssembly: api};
    runInNewContext(browser, context);
    return context.nP;
}

test('standalone bundles embed the current module and bypass JavaScript inversion', () => {
    const encoded = readFileSync(new URL('../blood/wasm/np.wasm', import.meta.url)).toString('base64');
    for (const file of ['nP.js', 'nP.cjs', 'nP.esm.js', 'nP.plugin.esm.js']) {
        assert.ok(readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8').includes(encoded));
    }
    assert.equal(readFileSync(new URL('../docs/public/nP.js', import.meta.url), 'utf8'), browser);
    for (const np of [esm, cjs, plugin, browserApi(WebAssembly)]) {
        const proto = Object.getPrototypeOf(np.matrix([]));
        const original = proto.invertCplx;
        try {
            proto.invertCplx = () => assert.fail('unexpected JavaScript fallback');
            compare(sweep(np));
        } finally {
            proto.invertCplx = original;
        }
    }
});

test('blocked compilation or an escaping trap disables Wasm once and preserves synchronous RF results', () => {
    compare(sweep(browserApi(undefined)));
    for (const trap of [false, true]) {
        let attempts = 0;
        const np = browserApi({
            Module: class {
                constructor(bytes) {
                    attempts++;
                    if (!trap) throw new WebAssembly.CompileError('blocked');
                    return new WebAssembly.Module(bytes);
                }
            },
            Instance: class {
                constructor(module) {
                    const {exports} = new WebAssembly.Instance(module);
                    this.exports = {...exports, matrix_invert() { throw new WebAssembly.RuntimeError('trap'); }};
                }
            }
        });
        assert.equal(attempts, 0);
        compare(sweep(np));
        compare(sweep(np));
        assert.equal(attempts, 1);
    }
});
