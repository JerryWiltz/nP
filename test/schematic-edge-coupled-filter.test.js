// Modified: 2026-12-18
import test from 'node:test';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';

function filterNetwork(count = 3, {microstrip = false, mixed = false, reversed = false,
    termination = 'Open', surrounding = false} = {}) {
    const rows = [];
    for (let i = 0; i < count; i++) {
        const base = i * 3;
        const section = microstrip || mixed && i % 2 ? nP.mclin() : nP.Tclin(100, 30, 0.01);
        rows.push([section, base + 1, base + 2, base + 4, base + 3],
            [nP[termination](), base + 2], [nP[termination](), base + 3]);
    }
    if (reversed) {
        rows.reverse();
        for (const row of rows) if (row.length === 5) {
            // A physical half-turn, not arbitrary renumbering of electrical pins.
            [row[1], row[3]] = [row[3], row[1]];
            [row[2], row[4]] = [row[4], row[2]];
        }
    }
    const last = count * 3 + 1;
    if (surrounding) rows.push([nP.R(5), 900, 1], [nP.L(5e-9), last, 901]);
    return nP.nodal(...rows, ['out', ...(surrounding ? [900, 901] : [1, last])]);
}

for (const [count, options] of [[1, {}], [2, {}], [3, {}], [7, {}], [13, {}],
    [3, {reversed: true}], [3, {microstrip: true}], [4, {mixed: true, reversed: true}],
    [2, {termination: 'Short'}], [2, {termination: 'Load'}]]) {
    test(`edgeCoupledFilter follows variable section counts and real terminals: ${count} ${JSON.stringify(options)}`, () => {
        nP.global.fList = [2e9];
        const circuit = filterNetwork(count, options);
        assertNetworkDrawing(circuit);
    });
}
