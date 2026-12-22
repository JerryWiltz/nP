// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';
import {C0} from '../src/np-nport/src/physicalConstants';

function combiner({transformer = false, microstrip = false, reversed = false, extended = false} = {}) {
    const tee = microstrip ? nP.mtee() : nP.Tee();
    const line = microstrip ? nP.mlin() : nP.Tlin(50 * Math.sqrt(2), C0 / (4 * 2e9));
    const rows = transformer ? [
        [nP.trf(Math.sqrt(2)), 1, 10],
        [nP.trfAuto(), 10, 20, 21]
    ] : [
        [tee, 1, 10, 11],
        [line, 10, extended ? 12 : 20],
        [line, 11, 21]
    ];
    rows.push([tee, 30, 20, 2], [tee, 31, 21, 3], [nP.R(100), 30, 31]);
    if (extended) rows.push([nP.R(5), 12, 13], [nP.L(5e-9), 13, 20]);
    if (reversed) {
        rows.reverse();
        for (const row of rows) {
            if (row.length === 4) [row[2], row[3]] = [row[3], row[2]];
            else [row[1], row[2]] = [row[2], row[1]];
        }
    }
    return nP.nodal(...rows, ['out', 1, 2, 3]);
}

for (const options of [{transformer: true}, {transformer: true, reversed: true}, {},
    {reversed: true}, {microstrip: true}, {extended: true},
    {microstrip: true, extended: true, reversed: true}]) {
    test(`powerCombiner draws a complete network without changing numbered connections: ${JSON.stringify(options)}`, () => {
        nP.global.fList = [2e9];
        const circuit = combiner(options);
        assertNetworkDrawing(circuit);
    });
}

test('both ideal combiner examples retain matching, isolation and reciprocal 3 dB paths', () => {
    nP.global.fList = [2e9];
    for (const transformer of [false, true]) {
        const row = combiner({transformer}).spars[0];
        for (const index of [1, 5, 9, 6, 8]) assert.ok(row[index].mag() < 1e-10);
        for (const index of [2, 3, 4, 7]) assert.ok(Math.abs(row[index].mag() - Math.SQRT1_2) < 1e-10);
    }
});
