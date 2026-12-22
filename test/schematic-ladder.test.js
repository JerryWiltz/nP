// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic.js';

test('automatic ladder layout follows the ladder connectivity and places three shunts', () => {
    const tee1 = nP.Tee(), tee2 = nP.Tee(), tee3 = nP.Tee();
    const short = nP.Short(), open = nP.Open();
    const circuit = nP.nodal(
        [tee3, 10, 9, 11],
        [nP.Tlin(50, 0.01), 10, 12],
        [open, 12],
        [nP.R(75), 7, 9],
        [tee1, 4, 1, 2],
        [nP.R(100), 4, 5],
        [short, 5],
        [nP.R(50), 2, 3],
        [tee2, 6, 3, 7],
        [nP.sePaRL(100, 5e-9), 6, 8],
        [short, 8],
        ['out', 1, 11]
    );
    const graph = schematicGraph(circuit);
    assert.equal(graph.kind, 'rf-nodal');
    assert.equal(graph.components.length, 11);
    assert.deepEqual(graph.components.map(part => JSON.stringify(part.ports.map(port => port.node))).sort(),
        circuit._schematic.components.map(entry => JSON.stringify(entry.nodes)).sort());
    assert.deepEqual(graph.externalPorts.map(port => port.node), [1, 11]);
    assert.equal(graph.nodes.length, 12);
    assert.equal(new DOMParser().parseFromString(schematicSvg(circuit), 'image/svg+xml')
        .getElementsByTagName('parsererror').length, 0);
});

test('network-only ladder accepts different series and shunt components', () => {
    const circuit = nP.nodal(
        [nP.Tee(), 4, 1, 2],
        [nP.C(1e-12), 4, 5],
        [nP.Short(), 5],
        [nP.L(5e-9), 2, 3],
        ['out', 1, 3]
    );
    const graph = schematicGraph(circuit);
    assert.equal(graph.board.interpreter, 'paths');
    assert.deepEqual(graph.components.map(part => JSON.stringify(part.ports.map(port => port.node))).sort(),
        circuit._schematic.components.map(entry => JSON.stringify(entry.nodes)).sort());
});

test('a simple series path renders without a shunt branch', () => {
    const circuit = nP.nodal([nP.R(50), 1, 2], ['out', 1, 2]);
    assert.deepEqual(schematicGraph(circuit).components.map(part => part.symbol), ['resistor']);
});

test('series layout accepts reordered components and a completed two-port network', () => {
    const block = nP.nodal([nP.R(50), 1, 2], ['out', 1, 2]);
    const circuit = nP.nodal(
        [nP.L(5e-9), 37, 1],
        [block, 45, 37],
        ['out', 45, 1]
    );
    const graph = schematicGraph(circuit);
    assert.deepEqual(graph.components.map(part => part.symbol), ['inductor', 'nodal']);
    assert.deepEqual(graph.components.map(part => part.ports.map(port => port.node)), [[37, 1], [45, 37]]);
});

test('series layout keeps a completed nodal stage as a block in detail view', () => {
    const block = nP.nodal([nP.R(50), 1, 2], ['out', 1, 2]);
    const circuit = block.cas(nP.L(5e-9));
    const graph = schematicGraph(circuit);
    assert.deepEqual(graph.components.map(part => part.symbol), ['nodal', 'inductor']);
    assert.deepEqual(schematicGraph(circuit, {view: 'blocks'})
        .components.map(part => part.symbol), ['nodal', 'inductor']);
});
