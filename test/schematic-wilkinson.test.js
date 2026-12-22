// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';
import {C0} from '../src/np-nport/src/physicalConstants';

function divider({microstrip = false, reversed = false, extended = false} = {}) {
    const tee = microstrip ? nP.mtee() : nP.Tee();
    const line = microstrip ? nP.mlin() : nP.Tlin(50 * Math.sqrt(2), C0 / (4 * 2e9));
    const rows = [
        [tee, 1, 10, 11],
        [line, 10, extended ? 12 : 20],
        [line, 11, 21],
        [tee, 30, 20, 2],
        [tee, 31, 21, 3],
        [nP.R(100), 30, 31]
    ];
    if (extended) rows.push([nP.R(5), 12, 13], [nP.L(5e-9), 13, 14], [line, 14, 20]);
    if (reversed) {
        rows.reverse();
        for (const row of rows) {
            // Swap only the tee through ports; common/shunt remains port 1.
            if (row.length === 4) [row[2], row[3]] = [row[3], row[2]];
            else [row[1], row[2]] = [row[2], row[1]];
        }
    }
    return nP.nodal(...rows, ['out', 1, 2, 3]);
}

for (const options of [{}, {reversed: true}, {microstrip: true}, {extended: true},
    {microstrip: true, extended: true, reversed: true}]) {
    test(`powerDivider binds variable arm paths and numbered tee ports: ${JSON.stringify(options)}`, () => {
        nP.global.fList = [2e9];
        const circuit = divider(options);
        assertNetworkDrawing(circuit);
    });
}

test('the ideal example is an electrically matched equal Wilkinson divider at its design frequency', () => {
    nP.global.fList = [2e9];
    const row = divider().spars[0];
    // S entries are row-major, after the frequency column.
    for (const index of [1, 5, 9, 6, 8]) assert.ok(row[index].mag() < 1e-10);
    for (const index of [2, 3, 4, 7]) assert.ok(Math.abs(row[index].mag() - Math.SQRT1_2) < 1e-10);
});
