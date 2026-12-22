// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';
import {C0} from '../src/np-nport/src/physicalConstants';

function connectedNetwork({transformer = false, microstrip = false, reversed = false,
    extended = false, surrounding = false} = {}) {
    const tee = microstrip ? nP.mtee() : nP.Tee();
    const line = microstrip ? nP.mlin() : nP.Tlin(50 * Math.sqrt(2), C0 / (4 * 2e9));
    const resistor = nP.R(100), rows = [];
    for (const [base, common, upper, lower] of [[0, 1, 40, 41], [100, 2, 40, 41]]) {
        if (transformer) rows.push([nP.trf(Math.sqrt(2)), common, base + 10],
            [nP.trfAuto(), base + 10, base + 20, base + 21]);
        else rows.push([tee, common, base + 10, base + 11],
            [line, base + 10, extended ? base + 12 : base + 20],
            [line, base + 11, base + 21]);
        rows.push([tee, base + 30, base + 20, upper],
            [tee, base + 31, base + 21, lower], [resistor, base + 30, base + 31]);
        if (extended) rows.push([nP.R(5), base + 12, base + 13], [line, base + 13, base + 20]);
    }
    if (surrounding) {
        rows.push([nP.R(5), 90, 1], [tee, 4, 2, 3], [nP.C(1e-12), 4, 5], [nP.Short(), 5]);
    }
    if (reversed) {
        rows.reverse();
        for (const row of rows) {
            if (row.length === 4) [row[2], row[3]] = [row[3], row[2]];
            else if (row.length === 3) [row[1], row[2]] = [row[2], row[1]];
        }
    }
    return {circuit: nP.nodal(...rows, ['out', ...(surrounding ? [90, 3] : [1, 2])])};
}

for (const options of [{}, {reversed: true}, {transformer: true}, {transformer: true, reversed: true},
    {microstrip: true}, {microstrip: true, reversed: true, extended: true},
    {extended: true}, {surrounding: true}, {surrounding: true, transformer: true, reversed: true}]) {
    test(`shared composition preserves all occurrences and connections: ${JSON.stringify(options)}`, () => {
        nP.global.fList = [2e9];
        const {circuit} = connectedNetwork(options);
        assertNetworkDrawing(circuit);
    });
}

test('both ideal divider-combiner pairs have unit transmission and matched external ports', () => {
    nP.global.fList = [2e9];
    for (const transformer of [false, true]) {
        const {circuit} = connectedNetwork({transformer});
        const row = circuit.spars[0];
        assert.ok(row[1].mag() < 1e-10);
        assert.ok(row[4].mag() < 1e-10);
        assert.ok(Math.abs(row[2].mag() - 1) < 1e-10);
        assert.ok(Math.abs(row[3].mag() - 1) < 1e-10);
    }
});
