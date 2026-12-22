// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';

function amplifier({emitter = 'split', supplyBypass = true, collectorCommon = 'output', railOrder = 'collectorFirst', pnp = false, reordered = false, grouped = false} = {}) {
    const g = nP.global();
    g.fList = [1e6, 100e6];
    g.Temp = 293;
    g.Ro = 50;
    const q1 = pnp ? nP.PNP({model: '2N3906'}) : nP.NPN({model: '2N3904'});
    const v1 = nP.V(pnp ? -12 : 12), r1 = nP.R(100e3), r2 = nP.R(22e3), rc = nP.R(2.2e3);
    const c1 = nP.C(10e-9), c2 = nP.C(10e-9), c3 = nP.C(10e-9), c4 = nP.C(10e-9);
    const tee4 = nP.Tee4(), tee = nP.Tee(), short = nP.Short();
    const re = emitter === 'combined' ? nP.sePaRC(1e3, 10e-9) : nP.R(1e3);
    const collectorFirst = supplyBypass && railOrder === 'collectorFirst';
    // Both supplied drawings: npn2 collector-first and the original npnAmp.
    let rows = [
        [c1, 1, 2],
        [tee4, 9, 2, 21, 3],
        [q1, 3, 20, 11],
        [r1, 21, 6],
        [r2, 9, 10],
        [short, 10],
        collectorFirst ? [tee, 18, 6, 8] : [tee, 16, 6, 7],
        [v1, collectorFirst ? 7 : 16, 17],
        [short, 17],
        [rc, 18, 19],
        collectorCommon === 'output' ? [tee, 4, 20, 19] : [tee, 19, 20, 4],
        [c4, 4, 5]
    ];
    rows.push(...(supplyBypass ? [
        collectorFirst ? [tee, 16, 8, 7] : [tee, 18, 7, 8],
        [c2, collectorFirst ? 16 : 8, 22],
        [short, 22]
    ] : [[tee, 16, 6, 18]]));
    if (!supplyBypass) rows.splice(6, 1);
    rows.push(...(emitter === 'split' ? [
        [tee, 11, 14, 12],
        [re, 12, 13],
        [short, 13],
        [c3, 14, 15],
        [short, 15]
    ] : [[re, 11, 13], [short, 13]]));
    if (reordered) rows = rows.reverse().map(([part, ...nodes]) => [part, ...nodes.map(node => node * 7 + 103)]);
    if (grouped) return nP.nodal({commonEmitter: rows}, {series: [[nP.R(25), 5, 99]]}, ['out', 1, 99]);
    return nP.nodal(...rows, ['out', ...(reordered ? [110, 138] : [1, 5])]);
}

for (const emitter of ['split', 'combined', 'resistor']) for (const supplyBypass of [true, false]) {
    for (const collectorCommon of ['output', 'supply']) for (const railOrder of supplyBypass ? ['collectorFirst', 'sourceFirst'] : ['sourceFirst']) {
        test(`commonEmitter places ${emitter}, supply bypass ${supplyBypass}, collector common ${collectorCommon}, ${railOrder}`, () => {
            const network = amplifier({emitter, supplyBypass, collectorCommon, railOrder});
            const before = JSON.stringify(network);
            assert.equal(network.operatingPoint.converged, true);
            const point = network.operatingPoint.components.find(part => part.qPoint).qPoint;
            assert.ok(Math.abs(point.ic - 0.0013077639633126996) < 1e-12);
            assertNetworkDrawing(network);
            assert.equal(JSON.stringify(network), before);
        });
    }
}

test('the two ideal supply-tee groupings retain the same DC bias and RF/noise results', () => {
    const original = amplifier({railOrder: 'sourceFirst'});
    const revised = amplifier({railOrder: 'collectorFirst'});
    const oldResponse = original.out('s11dB', 's21dB', 'NF21dB');
    const newResponse = revised.out('s11dB', 's21dB', 'NF21dB');
    assert.deepEqual(newResponse[0], oldResponse[0]);
    newResponse.slice(1).forEach((row, index) => row.forEach((value, column) => {
        assert.ok(Math.abs(value - oldResponse[index + 1][column]) < 1e-8);
    }));
    const oldPoint = original.operatingPoint.components.find(part => part.qPoint).qPoint;
    const newPoint = revised.operatingPoint.components.find(part => part.qPoint).qPoint;
    for (const [key, value] of Object.entries(newPoint)) {
        if (typeof value === 'number') assert.ok(Math.abs(value - oldPoint[key]) < 1e-12, key);
        else assert.equal(value, oldPoint[key]);
    }
});
