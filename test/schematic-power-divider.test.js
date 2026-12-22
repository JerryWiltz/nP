// Modified: 2026-12-18
import test from 'node:test';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';

function divider(reversed = false) {
    const transformer = nP.trf(Math.sqrt(2)), tap = nP.trfAuto();
    const upper = nP.Tee(), lower = nP.Tee(), resistor = nP.R(100);
    return reversed ? nP.nodal(
        [resistor, 31, 30],
        [lower, 31, 3, 21],
        [tap, 10, 21, 20],
        [transformer, 10, 1],
        [upper, 30, 2, 20],
        ['out', 1, 2, 3]
    ) : nP.nodal(
        [transformer, 1, 10],
        [tap, 10, 20, 21],
        [upper, 30, 20, 2],
        [lower, 31, 21, 3],
        [resistor, 30, 31],
        ['out', 1, 2, 3]
    );
}

for (const reversed of [false, true]) {
    test(`automatic wiring retains numbered ports with reordered/reversed entries: ${reversed}`, () => {
        const circuit = divider(reversed);
        assertNetworkDrawing(circuit);
    });
}
