// Modified: 2026-12-20
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic';
import {assertElectricalDrawing} from './fixtures/schematic-connectivity';

nP.global.fList = [1e9, 2e9];

function assertTranslation(before, after, name, dx, dy) {
    const group = before.groups.find(item => item.name === name);
    const moved = after.groups.find(item => item.name === name);
    assert.deepEqual(moved.move, [dx, dy]);
    assert.deepEqual(moved.localLayout, group.localLayout);
    const translate = ([x, y]) => [x + dx, y + dy];
    for (const id of group.components) {
        const input = before.components.find(part => part.id === id);
        const output = after.components.find(part => part.id === id);
        assert.deepEqual(output.at, translate(input.at));
        assert.equal(output.rotation, input.rotation);
        assert.deepEqual(output.ports, input.ports.map(port => ({...port, at: translate(port.at)})));
    }
    assert.deepEqual(moved.internalWires.map(i => after.wires[i].points),
        group.internalWires.map(i => before.wires[i].points.map(translate)));
    assert.equal(before.wires.length, after.wires.length);
    assert.deepEqual(after.wires.map(w => w.node), before.wires.map(w => w.node));
    assert.deepEqual(after.unresolvedRoutes, before.unresolvedRoutes);
}

const pair = ['R1, R(75 ohm) 1 2', {filter: ['R2, R(75 ohm) 2 3', 'R3, R(75 ohm) 3 4']},
    'R4, R(75 ohm) 4 5', ['out', 1, 5]];

test('move preserves the internal run and stretches surrounding wires without adding bends', () => {
    const r = nP.R(75);
    const rows = [['R1', r, 1, 2], {filter: [['R2', r, 2, 3], ['R3', r, 3, 4]]}, ['R4', r, 4, 5], ['out', 1, 5]];
    const options = {analysis: {dc: {port: 1, voltage: 75}}};
    const original = nP.nodal(...rows, options);
    for (const [dx, dy] of [[100, -40], [-100, 30], [0, -60], [40, 0]]) {
        const move = ['filter', dx, dy, 'move'];
        const input = {paths: [...pair, move]};
        const network = nP.nodal([...rows, move], options);
        assert.deepEqual(network.spars, original.spars);
        assert.deepEqual(network.noise, original.noise);
        assert.deepEqual(network.out('voltage', {node: 2}), original.out('voltage', {node: 2}));
        const graph = schematicGraph(input);
        assertTranslation(schematicGraph({paths: pair}), graph, 'filter', dx, dy);
        assertElectricalDrawing(graph);
        assert.ok(graph.wires.every(w => w.boardTile.length >= 40));
        assert.deepEqual(graph.wires, schematicGraph(network).wires);
        assert.deepEqual(schematicGraph(network._rfModel.rebuild([r, r, r, r])).wires, graph.wires);
    }
});

test('move rows compose, reject ambiguous, invalid and conflicting moves, and keep out labels', () => {
    const r = nP.R(75);
    const draw = (...moves) => schematicGraph({paths: [...pair, ...moves]});
    assert.deepEqual(draw(['filter', 20, -20, 'move'], ['filter', -40, 60, 'move']),
        draw(['filter', -20, 40, 'move']));
    assert.equal(schematicSvg({paths: pair}), schematicSvg({paths: [...pair, ['filter', 0, 0, 'move']]}));
    for (const move of [['missing', 0, 0, 'move'], ['filter', 3, 0, 'move'], ['filter', 0, '10', 'move'],
        ['filter', 5, 'move'], ['filter', 0, NaN, 'move']]) {
        assert.throws(() => draw(move), /move/);
        assert.throws(() => nP.nodal({filter: [[r, 1, 2]]}, ['out', 1, 2], move), /move/);
    }
    assert.throws(() => nP.nodal({x: [[r, 1, 2]]}, {x: [[r, 2, 3]]}, ['out', 1, 3], ['x', 10, 0, 'move']), /unique/);
    assert.throws(() => schematicGraph({paths: [{a: ['R1, R 1 2']}, {b: ['R2, R 2 3']}, ['out', 1, 3],
        ['a', 0, 20, 'move'], ['b', 0, -20, 'move']]}), /conflict/);
    assert.doesNotThrow(() => nP.nodal([r, 1, 'move'], ['out', 1, 'move']));
});

test('a rotated symbol and two corners stay fixed inside a moving group, with a mobile boundary junction', () => {
    const rows = ['R1, R 1 2, R1.2 right R4.1', {bias: [
        'R2, R 2 3, junction 2 down R2.1, R2.2 down corner right R3.1',
        'R3, R 3 4, R3.2 right corner down G1.1', 'G1, Ground 4']},
    'R4, R 2 5', ['out', 1, 5]];
    const before = schematicGraph({paths: rows});
    const after = schematicGraph({paths: [...rows, ['bias', 80, 60, 'move']]});
    assertTranslation(before, after, 'bias', 80, 60);
    assert.equal(after.junctions.length, 1);
    assert.equal(after.junctions[0].at[0], before.junctions[0].at[0] + 80);
    assertElectricalDrawing(after);
});

test('the divider moves as one unit and both output wires retain their requested corners', () => {
    const tee = nP.Tee(), line = nP.Tlin(), r = nP.R(100);
    const rows = [
        ['T1', tee, 1, 10, 11, 'T1.2 up corner right TL1.1', 'T1.3 down corner right TL2.1'],
        ['TL1', line, 10, 20, 'TL1.2 right T2.2'],
        ['TL2', line, 11, 21, 'TL2.2 right T3.2'],
        ['T2', tee, 30, 20, 2, 'T2.1 down R1.1'],
        ['T3', tee, 31, 21, 3, 'T3.1 up R1.2', 'T3.2 mirror'],
        ['R1', r, 30, 31]
    ];
    const align = ['T1', 'R1', 'alignY'];
    const first = ['R2', r, 2, 4, 'R2.1 down corner left T2.3'];
    const second = ['R3', r, 3, 5, 'R3.1 up corner left T3.3'];
    const out = ['out', 1, 4, 5];
    const graph = schematicGraph(nP.nodal({divider: rows}, first, second, out, align));
    const moved = schematicGraph(nP.nodal({divider: rows}, first, second, out, align, ['divider', -60, -80, 'move']));
    assertTranslation(graph, moved, 'divider', -60, -80);
    assertElectricalDrawing(moved);
});

test('moves preserve the internal grounds of a filter and the surrounding network response', () => {
    const cl = nP.Tclin(), ground = nP.Ground(), resistor = nP.R(75);
    const rows = [
        ['CL1', cl, 1, 0, 2, 0, 'CL1.3 right CL2.1', 'CL1.2 right corner up G1.1', 'CL1.4 left corner down G1.1'],
        ['CL2', cl, 2, 0, 3, 0, 'CL2.3 right CL3.1', 'CL2.2 right corner up G1.1', 'CL2.4 left corner down G1.1'],
        ['CL3', cl, 3, 0, 4, 0, 'CL3.2 right corner up G1.1', 'CL3.4 left corner down G1.1'],
        ['G1', ground, 0]
    ];
    const circuit = [['R1', resistor, 10, 1], {filter: rows}, ['R2', resistor, 4, 20], ['out', 10, 20]];
    const net = nP.nodal(...circuit);
    const moved = nP.nodal(...circuit, ['filter', 100, -40, 'move']);
    assert.deepEqual(net.spars, moved.spars);
    assertTranslation(schematicGraph(net), schematicGraph(moved), 'filter', 100, -40);
});
