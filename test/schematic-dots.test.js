// Modified: 2026-12-10
import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {schematicGraph, schematicTopology, schematicSvg} from '../src/np-chart/src/schematic';
import {schematicSymbols} from '../src/np-chart/src/schematicSymbols';
import {MIN_STRAIGHT_WIRE_LENGTH} from '../src/np-chart/src/schematicPlacementConstraints';
import {drawingNetwork} from './fixtures/schematic-topology';

function circles(svg, kind) {
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    assert.equal(document.getElementsByTagName('parsererror').length, 0);
    return Array.from(document.getElementsByTagName('circle')).filter(circle =>
        kind === 'label' ? circle.getAttribute('r') === '12' : circle.getAttribute('data-schematic-dot') === kind);
}

function circuits() {
    nP.global.fList = [2e9];
    const r1 = nP.R(50), r2 = nP.R(75);
    return [nP.nodal([r1, 1, 2], [r2, 2, 3], ['out', 1, 3]), nP.cascade(r1, r2)];
}

test('default dot presentation shows external ports and nodes with no component-terminal dots', () => {
    for (const circuit of circuits()) {
        const graph = schematicGraph(circuit), svg = schematicSvg(circuit);
        assert.equal(circles(svg, 'port').length, 2);
        assert.equal(circles(svg, 'node').length, graph.kind === 'rf-nodal' ? 3 : 1);
        assert.equal(circles(svg, 'terminal').length, 0);
        assert.equal(circles(svg, 'label').length, 3);
    }
});

test('dot switches act independently for nodal and cascade drawings without changing layout or connectivity', () => {
    for (const circuit of circuits()) {
        const graph = schematicGraph(circuit), topology = schematicTopology(circuit);
        for (const ports of [false, true]) for (const nodes of [false, true]) for (const terminals of [false, true]) {
            const dots = Object.freeze({ports, nodes, terminals}), options = Object.freeze({dots});
            const svg = schematicSvg(circuit, options);
            assert.equal(circles(svg, 'port').length, ports ? 2 : 0);
            assert.equal(circles(svg, 'node').length, nodes ? graph.kind === 'rf-nodal' ? 3 : 1 : 0);
            assert.equal(circles(svg, 'terminal').length, terminals ? 4 : 0);
            assert.equal(circles(svg, 'label').length, 3);
            assert.deepEqual(schematicGraph(circuit, options), graph);
            assert.deepEqual(schematicTopology(circuit, options), topology);
        }
    }
});

test('partial dot options keep defaults and are not retained by subsequent calls', () => {
    const circuit = circuits()[0];
    const options = {dots: {terminals: true}};
    const svg = schematicSvg(circuit, options);
    assert.equal(circles(svg, 'port').length, 2);
    assert.equal(circles(svg, 'node').length, 3);
    assert.equal(circles(svg, 'terminal').length, 4);
    assert.deepEqual(options, {dots: {terminals: true}});
    assert.equal(circles(schematicSvg(circuit), 'terminal').length, 0);
});

test('junction dots have an independent switch and serve as the numbered node marker', () => {
    const r1 = nP.R(50);
    const circuit = drawingNetwork([r1, 1, 2], [r1, 2, 3], [r1, 2, 4], ['out', 1, 3, 4]);
    const graph = schematicGraph(circuit);
    assert.ok(graph.junctions.length > 0);
    const svg = schematicSvg(circuit, {dots: {ports: false, nodes: false, terminals: false}});
    assert.equal(circles(svg, 'port').length, 0);
    assert.equal(circles(svg, 'node').length, 0);
    assert.equal(circles(svg, 'terminal').length, 0);
    assert.equal(circles(svg, 'junction').length, graph.junctions.length);
    assert.equal(circles(svg, 'label').length, graph.nodes.length);
    const hidden = schematicSvg(circuit, {dots: {junctions: false}});
    assert.equal(circles(hidden, 'junction').length, 0);
    assert.equal(circles(hidden, 'node').length, graph.nodes.length - 1);
    assert.equal(circles(hidden, 'label').length, graph.nodes.length);
});

test('shared rails leave a straight wire between the last tap and the symbol terminal', () => {
    nP.global.fList = [1e9];
    const resistor = nP.R(75), short = nP.Short();
    for (const [rail, ground, reorder, reflected, boxClearance] of [
        [2, 4, false, false, 0], ['rail', 'return', true, false, 0], ['rail', 'return', true, true, 80]
    ]) {
        const forward = reflected ? 'left' : 'right', back = reflected ? 'right' : 'left';
        const rows = [
            ['R1', resistor, 1, rail, `R1.1 ${forward}`],
            ['R2', resistor, rail, ground, `R2.2 ${back} corner up`],
            ['R3', resistor, rail, ground, `R3.1 ${forward} corner down`],
            ['R4', resistor, rail, 3, `R4.1 ${forward}`],
            ['S1', short, ground, 'S1.1 down']
        ];
        if (reorder) rows.reverse();
        const circuit = nP.nodal(...rows, ['out', 1, 3]);
        const graph = schematicGraph(circuit, {boxClearance});
        const main = graph.junctions.filter(({node}) => node === rail);
        const returned = graph.junctions.filter(({node}) => node === ground);
        const r3 = graph.components.find(({id}) => id === 'R3');
        const r4 = graph.components.find(({id}) => id === 'R4');
        assert.equal(main.length, 2);
        assert.ok(main.every(({at}) => at[1] === r4.ports[0].at[1]));
        const sign = reflected ? -1 : 1;
        assert.ok(main.every(({at}) => sign * (r4.ports[0].at[0] - at[0]) >= MIN_STRAIGHT_WIRE_LENGTH));
        assert.equal(returned.length, 1);
        assert.equal(returned[0].at[0], r3.ports[1].at[0]);
        for (const node of [rail, ground]) {
            const marker = graph.nodes.find(({id}) => id === node);
            assert.ok(graph.junctions.some(junction => junction.node === node &&
                junction.at.every((value, axis) => marker.at[axis] === value)));
        }
        const svg = schematicSvg(circuit, {boxClearance, dots: {terminals: true}});
        assert.equal(circles(svg, 'junction').length, 3);
        assert.equal(circles(svg, 'node').length, graph.nodes.length - 2);
        assert.equal(circles(svg, 'terminal').length, 9);
        const hidden = schematicSvg(circuit, {boxClearance, dots: {terminals: true, junctions: false}});
        assert.equal(circles(hidden, 'terminal').length, 9);
    }
});

test('canonical symbol artwork is preserved independently of terminal dots', () => {
    const tee = nP.Tee();
    const circuit = nP.nodal([tee, 1, 2, 3], ['out', 1, 2, 3]);
    const svg = schematicSvg(circuit, {dots: {ports: false, nodes: false, terminals: false}});
    assert.ok(svg.includes(schematicSymbols.tee.geometry));
});

test('dot presentation applies to grouped networks without changing their detected arrangement', () => {
    const r1 = nP.R(50);
    const circuit = nP.nodal({series: [[r1, 1, 2]]}, {series: [[r1, 2, 3]]}, ['out', 1, 3]);
    const defaultGraph = schematicGraph(circuit);
    const options = {dots: {terminals: true}};
    assert.deepEqual(schematicGraph(circuit, options), defaultGraph);
    assert.equal(circles(schematicSvg(circuit, options), 'terminal').length, 4);
});

test('MOD and DEMOD signal-path drawings use the same dot options', () => {
    const g = nP.global;
    g.tList = g.tGen(0, 1e-3, 2);
    g.fList = [];
    const transmitter = nP.mod({mode: 'AM', carrierHz: 200e6, toneHz: 300});
    const circuit = nP.cascade(nP.Attn(3), {signal: transmitter});
    const receiver = nP.demod(circuit, {noise: false});
    const path = {transmitter, circuit, receiver};
    const svg = schematicSvg(path, {dots: {ports: false, nodes: false, terminals: true}});
    assert.equal(circles(svg, 'port').length, 0);
    assert.equal(circles(svg, 'node').length, 0);
    assert.equal(circles(svg, 'terminal').length, 6);
    assert.equal(circles(svg, 'label').length, 4);
});

test('invalid dot options fail clearly instead of accepting misspelled controls', () => {
    const circuit = circuits()[0];
    for (const dots of [null, false, [], 'all', {ports: 1}, {nodes: 'false'}, {junctions: 0}, {terminal: true}]) {
        assert.throws(() => schematicSvg(circuit, {dots}), /dots.*boolean/);
    }
});
