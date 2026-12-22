// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {schematicGraph} from '../src/np-chart/src/schematic';
import {buildSchematicCases} from '../dev/schematicCases';
import {buildSchematicStressCases} from '../dev/schematicStressCases';
import {drawingNetwork} from './fixtures/schematic-topology';

import {assertElectricalDrawing} from './fixtures/schematic-connectivity';

test('all development nodals  preserve complete wire connectivity', () => {
    for (const item of buildSchematicCases(nP).concat(buildSchematicStressCases(nP))) {
        if (item.circuit._schematic.kind !== 'nodal') continue;
        const before = item.circuit._schematic.components.map(entry => entry.nodes.slice());
        const graph = schematicGraph(item.circuit);
        assert.equal(graph.layout, 'nodal-paths', item.id);
        assert.equal(graph.board.interpreter, 'paths', item.id);
        assert.equal(graph.shape, undefined);
        assert.deepEqual(graph.components.map(part => part.ports.map(port => port.node)), before, item.id);
        assert.deepEqual(graph.externalPorts.map(port => port.node), item.circuit._schematic.externalNodes);
        assertElectricalDrawing(graph);
        assert.deepEqual(item.circuit._schematic.components.map(entry => entry.nodes), before);
    }
});

test('the transformer divider renders with automatic wiring', () => {
    const circuit = nP.nodal(
        [nP.trf(Math.sqrt(2)), 1, 10],
        [nP.trfAuto(), 10, 20, 21],
        [nP.Tee(), 30, 20, 2],
        [nP.Tee(), 31, 21, 3],
        [nP.R(100), 30, 31],
        ['out', 1, 2, 3]
    );
    const automatic = schematicGraph(circuit);
    assert.equal(automatic.components.length, 5);
    assert.equal(automatic.layout, 'nodal-paths');
    assertElectricalDrawing(automatic);
});

test('a drawing-only shared electrical node becomes a real junction, not a false loop', () => {
    const circuit = drawingNetwork(
        [nP.R(50), 1, 2],
        [nP.R(75), 2, 3],
        [nP.R(100), 2, 4],
        ['out', 1, 3, 4]
    );
    const graph = schematicGraph(circuit);
    assert.equal(graph.board.regions.length, 0);
    assertElectricalDrawing(graph);
    assert.ok(graph.junctions.some(junction => junction.node === 2));
});

test('upstream cascades and nodals remain single blocks in a generic network', () => {
    const cascade = nP.R(50).cas(nP.L(5e-9));
    const nodal = nP.nodal([nP.C(1e-12), 1, 2], ['out', 1, 2]);
    const circuit = nP.nodal([cascade, 1, 2], [nodal, 2, 3], ['out', 1, 3]);
    const graph = schematicGraph(circuit);
    assert.deepEqual(graph.components.map(part => part.symbol), ['cascade', 'nodal']);
    assert.equal(graph.components.length, 2);
    assertElectricalDrawing(graph);
});


test('the default path reuses bend direction changes', () => {
    const circuit = nP.nodal([nP.R(50), 1, 2], [nP.mbend(), 2, 3],
        [nP.L(5e-9), 3, 4], ['out', 1, 4]);
    const graph = schematicGraph(circuit);
    const bend = graph.components[1], following = graph.components[2];
    assert.equal(graph.board.interpreter, 'paths');
    assert.equal(bend.ports[1].at[0], following.ports[0].at[0]);
    assert.ok(following.ports[0].at[1] > bend.ports[1].at[1]);
    assertElectricalDrawing(graph);
});
