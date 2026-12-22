// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {schematicGraph} from '../src/np-chart/src/schematic';
import {schematicSymbols} from '../src/np-chart/src/schematicSymbols';
import {captionBounds, componentLeadDirections} from '../src/np-chart/src/schematicCaptions';

test('terminal directions use connected geometry regardless of lead-array order or shared paths', () => {
    const placement = {rotation: 0, mirrorX: false, mirrorY: false};
    for (const [name, symbol] of Object.entries(schematicSymbols)) {
        const before = JSON.stringify(symbol);
        const directions = componentLeadDirections(placement, symbol);
        const reordered = {...symbol, leads: symbol.leads.slice().reverse().map(lead => lead.slice().reverse())};
        assert.deepEqual(componentLeadDirections(placement, reordered), directions, name);
        assert.ok(directions.every(([x, y]) => Math.abs(x) + Math.abs(y) === 1), name);
        assert.equal(JSON.stringify(symbol), before);
    }
    assert.deepEqual(componentLeadDirections(placement, schematicSymbols.attenuator), [[-1, 0], [1, 0]]);
});

test('the retired junctions orientation option directs callers to route sentences', () => {
    nP.global.fList = [1e9];
    const tee = nP.Tee();
    const network = nP.nodal([tee, 3, 1, 2], [nP.Short(), 3], ['out', 1, 2]);
    for (const junctions of [[], [{component: tee, port1: 'south'}]]) {
        assert.throws(() => schematicGraph(network, {junctions}), /retired.*junctions.*route sentence/);
    }
});

test('route sentences orient a tee by occurrence and preserve the numbered terminals', () => {
    nP.global.fList = [1e9];
    const tee = nP.Tee(), resistor = nP.R(75), ground = nP.Short();
    const rows = [
        ['T1', tee, 'a', 1, 2, 'T1.1 down R1.1', 'T1.3 right T2.2'],
        ['R1', resistor, 'a', 'b', 'R1.2 down S1.1'],
        ['S1', ground, 'b'],
        ['T2', tee, 'c', 2, 3, 'T2.1 down R2.1'],
        ['R2', resistor, 'c', 'd', 'R2.2 down S2.1'],
        ['S2', ground, 'd']
    ];
    for (const ordered of [rows, rows.slice().reverse()]) {
        const network = nP.nodal(...ordered, ['out', 1, 3]);
        const before = JSON.stringify(network);
        const graph = schematicGraph(network);
        for (const [id, nodes] of [['T1', ['a', 1, 2]], ['T2', ['c', 2, 3]]]) {
            const placement = graph.components.find(part => part.id === id);
            assert.deepEqual(placement.ports.map(port => port.node), nodes);
            assert.equal(componentLeadDirections(placement, schematicSymbols.tee)[0][1], 1);
        }
        assert.ok(graph.wires.every(wire => !wire.provisional));
        assert.equal(JSON.stringify(network), before);
    }
});

test('routes orient a resistor and source in both input formats without reversing polarity', () => {
    nP.global.fList = [1e9];
    const r1 = nP.R(75), v1 = nP.V(10), ground = nP.Short();
    const network = nP.nodal(
        ['R1', r1, 1, 2, 'R1.2 right corner down V1.1'],
        ['V1', v1, 2, 3, 'V1.2 down S1.1'],
        ['S1', ground, 3],
        ['out', 1]
    );
    const drawing = {paths: [
        'R1, R(75 ohm) 1 2, R1.2 right corner down V1.1',
        'V1, V(10 V) 2 3, V1.2 down S1.1',
        'S1, Short 3',
        ['out', 1]
    ]};
    const before = JSON.stringify(network);
    for (const input of [network, drawing]) {
        const graph = schematicGraph(input, {boxClearance: 60});
        const r = graph.components.find(part => part.id === 'R1');
        const v = graph.components.find(part => part.id === 'V1');
        assert.deepEqual(r.ports.map(port => port.node), [1, 2]);
        assert.deepEqual(v.ports.map(port => port.node), [2, 3]);
        assert.equal(r.ports[0].at[1], r.ports[1].at[1]);
        assert.ok(r.ports[0].at[0] < r.ports[1].at[0]);
        assert.equal(v.ports[0].at[0], v.ports[1].at[0]);
        assert.ok(v.ports[0].at[1] < v.ports[1].at[1]);
        assert.ok(graph.wires.every(wire => !wire.provisional));
        assertReadableCaptions(graph);
    }
    assert.equal(JSON.stringify(network), before);
});

test('retired axes requests report the route alternative even for an empty list', () => {
    const r1 = nP.R(75);
    const network = nP.nodal([r1, 1, 2], ['out', 1, 2]);
    for (const axes of [[], [{component: r1, axis: 'vertical'}]]) {
        assert.throws(() => schematicGraph(network, {axes}), /retired.*axes.*route sentence/);
    }
});

for (const reordered of [false, true]) test(`continuous-lead components render in connected circuits; reordered ${reordered}`, () => {
    nP.global.fList = [10e9];
    const diode = nP.NoiseDiode(), short = nP.Short(), pad = nP.Attn(10), resistor = nP.R(1200);
    const rows = [[diode, 70, 90], [short, 70], [pad, 90, 110], [resistor, 110, 130]];
    const network = nP.nodal(...(reordered ? rows.reverse() : rows), ['out', 130]);
    const before = JSON.stringify(network), graph = schematicGraph(network);
    assert.equal(graph.components.length, 4);
    assertReadableCaptions(graph);
    assert.equal(JSON.stringify(network), before);
    const description = {paths: ['7 right A1=Attn(10 dB) 8', '8 right R1=R(5670 ohm) 9', ['out']]};
    const drawing = schematicGraph(description, {significantDigits: 2});
    assert.deepEqual(drawing.labels.find(label => label.lines?.[0] === 'R1').lines, ['R1', '5.7K']);
    assertReadableCaptions(drawing);
});

function overlaps(a, b) {
    return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
}

function assertReadableCaptions(graph) {
    const bodies = graph.board.boxes.filter(box => box.kind === 'component');
    const occupied = bodies.map(box => box.bounds).concat(graph.wires.map(wire => {
        const [a, b] = wire.points;
        return [Math.min(a[0], b[0]) - 2, Math.min(a[1], b[1]) - 2,
            Math.max(a[0], b[0]) + 2, Math.max(a[1], b[1]) + 2];
    }));
    graph.labels.slice(0, graph.components.length).forEach((label, index) => {
        const bounds = captionBounds(label.lines ?? label.text, ...label.at);
        assert.ok(!occupied.some(box => overlaps(bounds, box)), `caption collision: ${label.text}`);
        const owner = bodies[index].bounds;
        const gap = Math.hypot(Math.max(0, owner[0] - bounds[2], bounds[0] - owner[2]),
            Math.max(0, owner[1] - bounds[3], bounds[1] - owner[3]));
        assert.ok(gap <= 100, `caption left its component: ${label.text}`);
        occupied.push(bounds);
    });
}

function terminatedLadder(parts, reordered = false) {
    nP.global.fList = [1e9];
    const tee = nP.Tee(), short = nP.Short();
    const rows = parts.flatMap((chain, index) => [
        [tee, 100 + index, index + 1, index + 2],
        ...chain.map((part, position) => [part, position ? 200 + index * 10 + position - 1 : 100 + index,
            200 + index * 10 + position]),
        [short, 200 + index * 10 + chain.length - 1]
    ]);
    return nP.nodal(...(reordered ? rows.reverse() : rows), ['out', 1, parts.length + 1]);
}

for (const reordered of [false, true]) {
    test(`unequal branches preserve distinct terminals; reordered ${reordered}`, () => {
        nP.global.fList = [1e9];
        const network = terminatedLadder([[nP.R(100)], [nP.C(1e-12)], [nP.R(75), nP.L(5e-9)]], reordered);
        const before = JSON.stringify(network);
        const graph = schematicGraph(network);
        const shorts = graph.components.filter(part => part.symbol === 'short');
        assert.equal(shorts.length, 3);
        assert.equal(new Set(shorts.map(part => part.ports[0].node)).size, 3);
        assert.equal(JSON.stringify(network), before);
        assertReadableCaptions(graph);
    });
}

test('wide shunts retain distinct terminations and readable captions', () => {
    nP.global.fList = [1e9];
    const rlc = nP.paSeRLC(100, 5e-9, 1e-12);
    const network = terminatedLadder([[rlc], [rlc]]);
    const graph = schematicGraph(network);
    assert.equal(graph.components.length, 6);
    assert.equal(new Set(graph.components.filter(part => part.symbol === 'short').map(part => part.ports[0].node)).size, 2);
    assertReadableCaptions(graph);
});

test('long numerical captions reserve space in ordinary series and shunt paths', () => {
    nP.global.fList = [1e9];
    const r1 = nP.R(123456789), r2 = nP.R(987654321), c1 = nP.C(123.456e-15);
    const network = nP.nodal([r1, 1, 2], [r2, 2, 3], ['out', 1, 3]);
    assertReadableCaptions(schematicGraph(network, {significantDigits: 15}));
    assertReadableCaptions(schematicGraph(terminatedLadder([[r1], [r2], [c1]]), {significantDigits: 15}));
});

test('drawing descriptions reserve nearby captions while preserving explicit alignment', () => {
    const description = {paths: ['1 down TOP=R(123456789 ohm) 2', '3 down BOTTOM=C(123456789 pF) 4',
        ['out'], 'alignY TOP.1 BOTTOM.1']};
    const graph = schematicGraph(description);
    assert.equal(graph.components[0].ports[0].at[1], graph.components[1].ports[0].at[1]);
    assertReadableCaptions(graph);
});

test('generic one-port attachments use terminal geometry without a selected-device flag', () => {
    nP.global.fList = [1e9];
    const junction = nP.Tee4(), short = nP.Short(), load = nP.Load();
    const network = nP.nodal([junction, 1, 2, 3, 4], [short, 3], [load, 4], ['out', 1, 2]);
    const graph = schematicGraph(network);
    assert.equal(graph.components.find(part => part.symbol === 'short').id, 'SHORT1');
    assert.equal(new Set(graph.components.map(part => part.id)).size, graph.components.length);
    assertReadableCaptions(graph);
});

test('a coupled section with outward terminations composes without a tuned display lead', () => {
    nP.global.fList = [1e9];
    const line = nP.Tclin(), load = nP.Load(), r1 = nP.R(25);
    const network = nP.nodal(
        {edgeCoupledFilter: [[line, 1, 10, 2, 11], [load, 10], [load, 11]]},
        {series: [[r1, 2, 3]]},
        ['out', 1, 3]
    );
    const before = JSON.stringify(network);
    const graph = schematicGraph(network);
    assert.deepEqual(graph.crossings, []);
    assertReadableCaptions(graph);
    assert.equal(JSON.stringify(network), before);
});
