// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic';
import * as nP from '../src/index.js';
import {mosfetNetwork} from './fixtures/mosfet-network';
for (const name of ['NMOS', 'PMOS']) for (const source of ['split', 'combined', 'resistor']) {
    for (const bypass of [false, true]) for (const common of ['output', 'supply']) {
        for (const railOrder of bypass ? ['sourceFirst', 'collectorFirst'] : ['sourceFirst']) {
            test(name + ' divider commonSource ' + source + ', bypass ' + bypass + ', common ' + common + ', ' + railOrder, () => {
                nP.global.fList = [1e6];
                const network = mosfetNetwork({name, source, bypass, common, railOrder});
                const graph = assertNetworkDrawing(network);
                assert.ok(graph.components.some(part => part.symbol === name.toLowerCase()));
            });
        }
    }
}

test('an independent-body MOSFET has canonical four-terminal SVG', () => {
    nP.global.fList = [1e6];
    for (const constructor of [nP.NMOS, nP.PMOS]) {
        const q = constructor({body: 'external'}); const graph = schematicGraph(q);
        assert.equal(graph.components[0].ports.length, 4); assert.match(schematicSvg(q), /<svg/);
    }
});
