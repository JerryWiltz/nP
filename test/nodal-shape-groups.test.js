// Modified: 2026-12-20
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {nodalConnections} from '../src/np-nport/src/combining/nodalConnections';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic';

function groupedGeometry(network, options) {
    const {groups, ...geometry} = schematicGraph(network, options);
    assert.deepEqual(groups.map(group => group.name), network._schematic.groups.map(group => group.name));
    return geometry;
}

function seriesLadderSeries() {
    nP.global.fList = [1e9, 2e9];
    const r1 = nP.R(75), r2 = nP.R(50), c1 = nP.C(1e-12), tee = nP.Tee(), short = nP.Short();
    const first = [[r1, 1, 2], [r2, 2, 3]];
    const middle = [[tee, 4, 3, 5], [c1, 4, 6], [short, 6], [r2, 5, 7]];
    const last = [[r1, 7, 8]];
    const output = ['out', 1, 8];
    return {first, middle, last, output,
        grouped: nP.nodal({series: first}, {ladder: middle}, {series: last}, output),
        flat: nP.nodal(...first, ...middle, ...last, output)};
}

function assertWired(graph) {
    for (const node of graph.nodes) {
        const ends = graph.components.flatMap(part => part.ports).concat(graph.externalPorts)
            .filter(port => port.node === node.id);
        const adjacency = new Map();
        for (const wire of graph.wires.filter(wire => wire.node === node.id)) {
            const [a, b] = wire.points;
            assert.ok(a[0] === b[0] || a[1] === b[1]);
            assert.ok(wire.points.flat().every(value => value % 10 === 0));
            for (const [from, to] of [[a, b], [b, a]]) {
                const key = from.join(',');
                if (!adjacency.has(key)) adjacency.set(key, []);
                adjacency.get(key).push(to.join(','));
            }
        }
        const pending = [ends[0].at.join(',')], visited = new Set();
        while (pending.length) {
            const key = pending.pop();
            if (visited.has(key)) continue;
            visited.add(key);
            assert.ok(adjacency.has(key), `node ${node.id} misses a terminal`);
            pending.push(...adjacency.get(key));
        }
        assert.ok(ends.every(end => visited.has(end.at.join(','))));
        assert.equal(visited.size, adjacency.size);
    }
    assert.deepEqual(graph.crossings, []);
}

test('group normalization preserves RF rows, noise, input arrays, and occurrence identity', () => {
    const {first, middle, last, output, grouped, flat} = seriesLadderSeries();
    assert.deepEqual(grouped.spars, flat.spars);
    assert.deepEqual(grouped.noise, flat.noise);
    assert.deepEqual(grouped.out('s11dB', 's21dB', 'NF21dB'), flat.out('s11dB', 's21dB', 'NF21dB'));
    assert.equal(flat._schematic.groups, undefined);
    assert.deepEqual(grouped._schematic.groups, [
        {name: 'series', components: [0, 1]}, {name: 'ladder', components: [2, 3, 4, 5]},
        {name: 'series', components: [6]}
    ]);
    assert.deepEqual(first.map(row => row.slice(1)), [[1, 2], [2, 3]]);
    assert.deepEqual(middle.map(row => row.slice(1)), [[4, 3, 5], [4, 6], [6], [5, 7]]);
    assert.deepEqual(last.map(row => row.slice(1)), [[7, 8]]);
    assert.deepEqual(output, ['out', 1, 8]);
    assert.equal(grouped._schematic.components[0].part, grouped._schematic.components[6].part);
});

test('named nodal rows retain their designators across layout, reuse, rebuild and packed input', () => {
    nP.global.fList = [1e9];
    const resistor = nP.R(5670), load = nP.R(75);
    const namedRows = [{series: [[resistor, 2, 3], ['R1', resistor, 1, 2]]},
        {series: [['R-load', load, 3, 4]]}, ['out', 1, 4]];
    const options = {analysis: {dc: true}};
    const named = nP.nodal(namedRows, options);
    const unnamed = nP.nodal([resistor, 2, 3], [resistor, 1, 2], [load, 3, 4], ['out', 1, 4], options);
    assert.deepEqual(named.spars, unnamed.spars);
    assert.deepEqual(named.noise, unnamed.noise);
    assert.deepEqual(named.out('resistorOhms', 'v12', 'i1mA'), unnamed.out('resistorOhms', 'v12', 'i1mA'));
    assert.equal(namedRows[0].series[1][0], 'R1');

    for (const graph of [schematicGraph(named), schematicGraph(named, {boxClearance: 60}),
        schematicGraph(named._rfModel.rebuild([resistor, resistor, load]))]) {
        const designators = Object.fromEntries(graph.components.map(part => [part.ports[0].node, part.id]));
        assert.deepEqual(designators, {1: 'R1', 2: 'R2', 3: 'R-load'});
        assert.ok(graph.labels.some(label => label.text === 'R1 = 5.67 kΩ'));
        assertWired(graph);
    }
    const layout = schematicGraph(unnamed);
    const byNode = Object.fromEntries(layout.components.map(part => [part.ports[0].node, part.id]));
    assert.deepEqual(byNode, {1: 'R2', 2: 'R1', 3: 'R3'});
    assert.throws(() => nP.nodal(['R1', resistor, 1, 2], {series: [['R1', load, 2, 3]]}, ['out', 1, 3]),
        /duplicate designator "R1"/);
    assert.throws(() => nP.nodal(['R 1', resistor, 1, 2], ['out', 1, 2]), /invalid designator/);
});

test('nodal drawing verbs share path placement and keep string nodes and analysis intact', () => {
    nP.global.fList = [1e9];
    const r = nP.R(50), tee = nP.Tee(), short = nP.Short();
    const rows = [
        ['R1', r, 'right', 'join', 'right'],
        ['T1', tee, 'branch', 'join', 'rf-out', 'right mirror'],
        ['S1', short, 'branch', 'up'],
        ['out', 'right', 'rf-out'],
        ['R1', 'T1.2', 'alignY']
    ];
    const options = {analysis: {dc: true}};
    const plain = nP.nodal([r, 'right', 'join'], [tee, 'branch', 'join', 'rf-out'], [short, 'branch'],
        ['out', 'right', 'rf-out'], options);
    const packed = nP.nodal(rows, options);
    const variadic = nP.nodal(...rows, options);
    const rebuilt = packed._rfModel.rebuild([r, tee, short]);
    for (const network of [packed, variadic]) {
        assert.deepEqual(network.spars, plain.spars);
        assert.deepEqual(network.noise, plain.noise);
        assert.deepEqual(network.out('resistorOhms', 'v12', 'i1mA'), plain.out('resistorOhms', 'v12', 'i1mA'));
    }
    for (const network of [packed, variadic, rebuilt]) {
        const graph = schematicGraph(network);
        const [resistor, ground, junction] = graph.components;
        assert.equal(graph.layout, 'nodal-paths');
        assert.deepEqual(graph.externalPorts.map(port => port.node), ['right', 'rf-out']);
        assert.equal(junction.ports[1].at[1], resistor.ports[0].at[1]);
        assert.ok(ground.ports[0].at[1] < junction.ports[0].at[1]);
        assertWired(graph);
    }
    assert.throws(() => nP.nodal(['R1', r, 1, 2, 'diagonal'], ['out', 1, 2]), /expected a drawing direction/);
    assert.throws(() => nP.nodal(['R1', r, 1, 2, 'R1.3 right'], ['out', 1, 2]), /own component row/);
    assert.throws(() => schematicGraph(nP.nodal(rows.slice(0, -1).concat([['R1', 'T1.4', 'alignY']]))),
        /unknown component terminal/);
});

test('group names leave automatic drawing geometry and spacing unchanged', () => {
    const {grouped, flat, first, middle, last, output} = seriesLadderSeries();
    const renamed = nP.nodal({input: first}, {bias: middle}, {output: last}, output);
    for (const options of [{}, {boxClearance: 80}]) {
        const expected = schematicGraph(flat, options);
        for (const network of [grouped, renamed]) assert.deepEqual(groupedGeometry(network, options), expected);
    }
});

test('two repeated series groups retain distinct occurrence sets even when every resistor is the same object', () => {
    const r1 = nP.R(75);
    const circuit = nP.nodal({series: [[r1, 1, 2], [r1, 2, 3]]},
        {series: [[r1, 3, 4], [r1, 4, 5]]}, ['out', 1, 5]);
    const graph = schematicGraph(circuit);
    assert.deepEqual(graph.groups.map(g => g.components), [['R1', 'R2'], ['R3', 'R4']]);
    assert.equal(graph.components.length, 4);
    assert.equal(new Set(graph.components.map(part => part.id)).size, 4);
    assertWired(graph);
});

test('group list order does not decide electrical flow', () => {
    const {first, middle, last, output} = seriesLadderSeries();
    const circuit = nP.nodal({series: last}, {series: first}, {ladder: middle}, output);
    assertWired(schematicGraph(circuit));
    assert.deepEqual(groupedGeometry(circuit), schematicGraph(nP.nodal(...last, ...first, ...middle, output)));
});

test('raw junction rows can join independently grouped parallel paths', () => {
    const r1 = nP.R(50), tee = nP.Tee();
    const circuit = nP.nodal([tee, 1, 10, 20], {series: [[r1, 10, 30]]},
        {series: [[r1, 20, 40]]}, [tee, 2, 30, 40], ['out', 1, 2]);
    const graph = schematicGraph(circuit);
    assert.equal(graph.components.length, 4);
    assertWired(graph);
});

function dividerRows(common, upper, lower, base) {
    const tee = nP.Tee(), line = nP.Tlin(70.7, 0.0375), r1 = nP.R(100);
    return [[tee, common, base + 10, base + 11], [line, base + 10, base + 20],
        [line, base + 11, base + 21], [tee, base + 30, base + 20, upper],
        [tee, base + 31, base + 21, lower], [r1, base + 30, base + 31]];
}

test('a pair of grouped networks retains both interfaces', () => {
    const first = dividerRows(1, 40, 41, 0), second = dividerRows(2, 40, 41, 100);
    const grouped = nP.nodal({powerDivider: first}, {powerCombiner: second}, ['out', 1, 2]);
    assert.deepEqual(groupedGeometry(grouped), schematicGraph(nP.nodal(...first, ...second, ['out', 1, 2])));
});

test('a single group keeps the original numbered external ports', () => {
    const r1 = nP.R(75);
    const circuit = nP.nodal({series: [[r1, 45, 37], [r1, 37, 1]]}, ['out', 45, 1]);
    assert.deepEqual(schematicGraph(circuit).externalPorts.map(port => port.node), [45, 1]);
});

test('grouped nodal retains legacy signal options and frequency-aligned waves', () => {
    const g = nP.global();
    g.fList = [1e9, 2e9];
    const tx = nP.mod({mode: 'VNA-frequency', fList: g.fList});
    const r1 = nP.R(50), l1 = nP.L(5e-9);
    const options = {signal: tx, inputPort: 1};
    const grouped = nP.nodal({series: [[r1, 1, 2], [l1, 2, 3]]}, ['out', 1, 3], options);
    const flat = nP.nodal([r1, 1, 2], [l1, 2, 3], ['out', 1, 3], options);
    assert.deepEqual(grouped.spars, flat.spars);
    assert.deepEqual(grouped.signal, flat.signal);
    assert.deepEqual(nP.demod(grouped, {noise: false}).out('response'), nP.demod(flat, {noise: false}).out('response'));
    assert.equal(options.signal, tx);
});

test('malformed groups are rejected before building the electrical matrices', () => {
    const r1 = nP.R(50);
    for (const args of [[], [{series: []}, ['out', 1, 2]], [{series: [['out', 1, 2]]}, ['out', 1, 2]],
        [{series: [r1]}, ['out', 1, 2]], [{}, ['out', 1, 2]], [{series: [[r1, 1, 2]]}]]) {
        assert.throws(() => nodalConnections(args), TypeError);
    }
});

test('path and nodal groups identify the same boundary and internal corner wires', () => {
    const r = nP.R(75);
    const lines = ['R1, R(75 ohm) 1 mid, R1.2 right corner down R2.1', 'R2, R(75 ohm) mid 3'];
    const rows = [['R1', r, 1, 'mid', 'R1.2 right corner down R2.1'], ['R2', r, 'mid', 3]];
    const end = ['R3', r, 3, 4], last = 'R3, R(75 ohm) 3 4', out = ['out', 1, 4];
    const drawing = {paths: [{filter: lines}, last, out]};
    const network = nP.nodal({filter: rows}, end, out);
    const graph = schematicGraph(drawing);
    assert.deepEqual(graph.groups, schematicGraph(network).groups);
    const indices = graph.wires.flatMap((w, i) => w.node === 'mid' ? [i] : []);
    assert.ok(indices.length >= 2);
    const [{localLayout, ...membership}] = graph.groups;
    assert.deepEqual(localLayout.terminals.map(t => t.direction), [[-1, 0], [0, 1]]);
    assert.ok(localLayout.wires.every(wire => wire.node === 'mid'));
    assert.deepEqual([membership], [{name: 'filter', components: ['R1', 'R2'], internalNodes: ['mid'],
        internalWires: indices, externalTerminals: ['R1.1', 'R2.2']}]);
    assert.equal(schematicSvg(drawing), schematicSvg({paths: [...lines, last, out]}));
    assert.equal(schematicSvg(network), schematicSvg(nP.nodal(...rows, end, out)));
});

test('shared nodes at a port or another group expose every attached member terminal', () => {
    const graph = schematicGraph({paths: [
        {branch: ['R1, R 1 2', 'R2, R 2 3']},
        {branch: ['R3, R 2 4', 'G1, Ground 4']}, ['out', 1, 3]
    ]});
    assert.deepEqual(graph.groups.map(g => g.externalTerminals),
        [['R1.1', 'R1.2', 'R2.1', 'R2.2'], ['R3.1']]);
    assert.deepEqual(graph.groups.map(g => g.internalNodes), [[], [4]]);
    const port = schematicGraph({paths: [{pair: ['R1, R 1 2', 'R2, R 2 3']}, ['out', 1, 2, 3]]});
    assert.deepEqual(port.groups[0].internalNodes, []);
});

test('a grouped three-section filter retains all rendered ground occurrences', () => {
    const section = nP.Tclin(), ground = nP.Ground();
    const rows = [['CL1', section, 1, 0, 2, 0], ['CL2', section, 2, 0, 3, 0],
        ['CL3', section, 3, 0, 4, 0], ['G1', ground, 0]];
    const out = ['out', 1, 4];
    const network = nP.nodal({filter: rows}, out);
    const graph = schematicGraph(network);
    assert.equal(graph.groups[0].components.length, 9);
    assert.deepEqual(graph.groups[0].externalTerminals, ['CL1.1', 'CL3.3']);
    assert.deepEqual(graph.groups[0].internalNodes, [0, 2, 3]);
    assert.deepEqual(groupedGeometry(network), schematicGraph(nP.nodal(...rows, out)));
    assert.equal(network._schematic.groups[0].components.length, 4);
});

test('path groups reject invalid children and keep designators unique across groups', () => {
    for (const bad of [{}, {' ': ['R1, R 1 2']}, {test: []}, {test: [['out']]},
        {test: ['alignY R1 R2']}, {test: [{nested: []}]}]) {
        assert.throws(() => schematicGraph({paths: [bad, ['out']]}), /Path line 1/);
    }
    assert.throws(() => schematicGraph({paths: [{a: ['R1, R 1 2']}, {b: ['R1, R 2 3']}, ['out']]}),
        /duplicate component/);
});

function assertLocalGeometry(local, standalone, boundaryNodes) {
    assert.equal(local.error, undefined);
    assert.equal(local.unresolvedNodes, undefined);
    const pivot = local.terminals[0].terminal;
    const [id, port] = pivot.split('.');
    const [x, y] = standalone.components.find(c => c.id === id).ports[port - 1].at;
    const relative = ([a, b]) => [a - x, b - y];
    for (const part of local.components) {
        const original = standalone.components.find(c => c.id === part.id);
        assert.equal(part.rotation, original.rotation);
        assert.deepEqual(part.ports.map(p => p.at), original.ports.map(p => relative(p.at)));
    }
    const internal = standalone.wires.filter(wire => !boundaryNodes.includes(wire.node));
    assert.deepEqual(local.wires, internal.map(w => ({node: w.node, points: w.points.map(relative)})));
    const [left, top, right, bottom] = local.bounds;
    for (const {at: [a, b]} of local.terminals) assert.ok(left <= a && a <= right && top <= b && b <= bottom);
}

test('local divider keeps its own alignments and ignores the external branch routes', () => {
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
    const standalone = schematicGraph(nP.nodal(...rows, ['out', 1, 2, 3], align));
    const first = ['R2', r, 2, 4, 'R2.1 down corner left T2.3'];
    const second = ['R3', r, 3, 5, 'R3.1 up corner left T3.3'];
    const out = ['out', 1, 4, 5];
    const graph = schematicGraph(nP.nodal({divider: rows}, first, second, out, align));
    const local = graph.groups[0].localLayout;
    assertLocalGeometry(local, standalone, [1, 2, 3]);
    assert.deepEqual(local.terminals.map(t => t.terminal), ['T1.1', 'T2.3', 'T3.3']);
    assert.deepEqual(local.terminals.map(t => t.direction), [[-1, 0], [1, 0], [1, 0]]);
    const reordered = schematicGraph(nP.nodal(first, {divider: rows.slice().reverse()}, second, out, align));
    assert.deepEqual(reordered.groups[0].localLayout.components, local.components);
    assert.deepEqual(groupedGeometry(nP.nodal({divider: rows}, first, second, out, align)),
        schematicGraph(nP.nodal(...rows, first, second, out, align)));
});

test('local coupled sections retain the six grounds, corners and original electrical labels', () => {
    const cl = nP.Tclin(), ground = nP.Ground(), resistor = nP.R(75);
    const rows = [
        ['CL1', cl, 1, 0, 2, 0, 'CL1.3 right CL2.1', 'CL1.2 right corner up G1.1', 'CL1.4 left corner down G1.1'],
        ['CL2', cl, 2, 0, 3, 0, 'CL2.3 right CL3.1', 'CL2.2 right corner up G1.1', 'CL2.4 left corner down G1.1'],
        ['CL3', cl, 3, 0, 4, 0, 'CL3.2 right corner up G1.1', 'CL3.4 left corner down G1.1'],
        ['G1', ground, 0]
    ];
    const standalone = schematicGraph(nP.nodal(...rows, ['out', 1, 4]));
    const net = nP.nodal(['R1', resistor, 10, 1], {filter: rows}, ['R2', resistor, 4, 20], ['out', 10, 20]);
    const local = schematicGraph(net).groups[0].localLayout;
    assertLocalGeometry(local, standalone, [1, 4]);
    assert.equal(local.components.length, 9);
    assert.deepEqual(local.terminals.map(t => t.node), [1, 4]);
    assert.equal(local.components.filter(c => c.ports.length === 1 && c.ports[0].node === 0).length, 6);
});
