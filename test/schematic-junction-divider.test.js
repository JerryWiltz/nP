// Modified: 2026-12-18
import test from 'node:test';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';

function junctionNetwork(tee, extended = false) {
    const count = Math.sqrt(tee.spars[0].length - 1);
    const rows = [[tee, ...Array.from({length: count}, (_, index) => index + 1)]], out = [1];
    for (let port = 2; port <= count; port++) {
        const end = 10 * port;
        rows.push([nP.Tlin(50, 0.0254), port, end]);
        if (extended && port === 2) {
            rows.push([nP.R(12), end, end + 1], [nP.L(5e-9), end + 1, end + 2]);
            out.push(end + 2);
        } else out.push(end);
    }
    return nP.nodal(...rows.reverse(), ['out', ...out]);
}

for (const constructor of [nP.Tee, nP.mtee, nP.Tee4, nP.Tee5]) {
    test(`${constructor.name}: junction branches preserve wiring`, () => {
        const circuit = junctionNetwork(constructor(), true);
        assertNetworkDrawing(circuit);
    });
}
