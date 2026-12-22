// Modified: 2026-12-18
import test from 'node:test';
import assert from 'node:assert/strict';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';
import {jfetNetwork} from './fixtures/jfet-network';
for (const [name, symbol] of [['NJF', 'njf'], ['PJF', 'pjf'], ['MESFET', 'njf'], ['HEMT', 'njf']]) for (const source of ['split', 'combined', 'resistor']) {
    for (const bypass of [false, true]) for (const common of ['output', 'supply']) {
        test(name + ' commonSource ' + source + ', bypass ' + bypass + ', common ' + common, () => {
            nP.global.fList = [1e6];
            const network = jfetNetwork({name, source, bypass, common});
            const graph = assertNetworkDrawing(network);
            assert.ok(graph.components.some(part => part.symbol === symbol));
        });
    }
}
