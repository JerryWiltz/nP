// Modified: 2026-12-21
import test from 'node:test';
import {componentNodes, terminalsAt} from './fixtures/schematic-connectivity';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic';
import {parseSchematicInput} from '../src/np-chart/src/schematicInputParser';
import {captionBounds, PORT_DOT_RADIUS} from '../src/np-chart/src/schematicCaptions';

function authoringCases() {
    const cases = [];
    const code = readFileSync(new URL('../examples/schematicAuthoring.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(code, {nP: {schematic(input, options) { cases.push({input, options, name: options.mount}); return {}; }}});
    return cases;
}

function reversedComponents(paths) {
    const end = paths.findIndex(row => Array.isArray(row) && row[0] === 'out');
    return [...paths.slice(0, end).reverse(), ...paths.slice(end)];
}

function assertConnections(graph) {
    for (const node of graph.nodes) {
        const wires = graph.wires.filter(wire => wire.node === node.id), neighbors = new Map();
        for (const wire of wires) {
            const [a, b] = wire.points;
            assert.ok(a[0] === b[0] || a[1] === b[1]);
            assert.notDeepEqual(a, b);
            assert.ok(wire.points.flat().every(value => value % 10 === 0));
            for (const [from, to] of [[a, b], [b, a]]) {
                const key = from.join(',');
                neighbors.set(key, [...(neighbors.get(key) || []), to.join(',')]);
            }
        }
        const terminals = graph.components.flatMap(part => part.ports.filter(port => port.node === node.id));
        const pending = [terminals[0].at.join(',')], seen = new Set();
        while (pending.length) {
            const key = pending.pop(); if (seen.has(key)) continue;
            seen.add(key); pending.push(...(neighbors.get(key) || []));
        }
        assert.ok(terminals.every(terminal => seen.has(terminal.at.join(','))), `node ${node.id} has a disconnected terminal`);
        assert.equal(seen.size, neighbors.size, `node ${node.id} has detached wire fragments`);
    }
    assert.ok(graph.board.boxes.every(box => !Object.hasOwn(box, 'nodeDot')));
}

for (const {input, options, name} of authoringCases()) {
    test(`authored drawing ${name} has connected, grid-aligned wires and safe SVG`, () => {
        const before = JSON.stringify({input, options}), graph = schematicGraph(input, options), svg = schematicSvg(input, options);
        assert.equal(graph.kind, 'schematic-input');
        assertConnections(graph);
        assert.equal(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('parsererror').length, 0);
        assert.doesNotMatch(svg, /<(?:script|image|foreignObject)\b|\bon\w+\s*=|\b(?:href|src)\s*=/i);
        assert.equal(JSON.stringify({input, options}), before);
    });
}

test('two external ports on one wire can leave the same junction in opposite directions', () => {
    const {input, options} = authoringCases().find(({name}) => name === '#ladder');
    const graph = schematicGraph(input, options);
    const [left, right] = graph.externalPorts;
    const [junction] = graph.junctions;
    assert.equal(graph.junctions.length, 1);
    assert.equal(graph.components.length, 2);
    assert.equal(graph.unresolvedRoutes, undefined);
    for (const port of [left, right]) {
        assert.equal(port.node, junction.node);
        assert.equal(port.at[1], junction.at[1]);
    }
    assert.ok(left.at[0] < junction.at[0] && junction.at[0] < right.at[0]);
    const partial = {...input, paths: input.paths.map(line => typeof line === 'string' ? line.replace(', junction 10 right port 2', '') : line)};
    const preview = schematicGraph(partial, options);
    assert.deepEqual(preview.externalPorts.map(port => port.port), [1]);
    assert.deepEqual(preview.unresolvedRoutes, [{node: 10, terminals: ['port 2']}]);
});

test('Figure 1 preserves polarity, matching component heights, two inward arrows and return-node references', () => {
    const {input, options} = authoringCases()[0], graph = schematicGraph(input, options);
    const source = graph.components.find(part => part.id === 'Vin'), load = graph.components.find(part => part.id === 'R6');
    assert.equal(source.ports[0].node, 1);
    assert.equal(source.ports[1].node, 4);
    assert.ok(source.ports[0].at[1] < source.ports[1].at[1]);
    assert.equal(source.ports[0].at[1], load.ports[0].at[1]);
    assert.equal(graph.annotations.find(item => item.label === 'I1').end[0] > graph.annotations.find(item => item.label === 'I1').start[0], true);
    assert.equal(graph.annotations.find(item => item.label === 'I2').end[0] < graph.annotations.find(item => item.label === 'I2').start[0], true);
    assert.deepEqual(graph.externalPorts.map(port => [port.port, port.node, port.reference]), [[1, 2, 4], [2, 3, 4]]);
    assert.ok(graph.labels.find(label => label.text === 'Port 1').at[0] < graph.externalPorts[0].at[0]);
    assert.ok(graph.labels.find(label => label.text === 'Port 2').at[0] > graph.externalPorts[1].at[0]);
    const box = graph.annotations.find(item => item.type === 'rectangle');
    assert.ok(box.bounds[3] > Math.max(...graph.wires.filter(wire => wire.node === 4).flatMap(wire => wire.points.map(point => point[1]))));
    assert.ok(graph.labels.some(label => label.text === 'R5 = 75 Ω'));
});

test('annotation options reproduce the gallery DUT on a closed nodal network', () => {
    const {input: {paths}, options: {annotations}} = authoringCases()[0];
    const network = nP.nodal(
        ['R1', nP.R(50), 1, 2, 'R1.1 left corner down Vin.1'],
        ['R5', nP.R(75), 2, 3, 'R5.1 left R1.2'],
        ['R6', nP.R(50), 3, 4, 'R6.1 up corner left R5.2'],
        ['Vin', nP.V(1), 1, 4, 'Vin.2 down corner right corner up R6.2'],
        ['out']
    );
    const options = {annotations, boxClearance: 60, showBox: true};
    const originalNodes = componentNodes(schematicGraph(network));
    const graph = schematicGraph(network, options);
    const drawing = schematicGraph({paths}, options);
    assert.deepEqual(graph.externalPorts, drawing.externalPorts);
    assert.deepEqual(graph.annotations, drawing.annotations);
    assert.deepEqual(componentNodes(graph), originalNodes);
    assert.deepEqual(network._schematic.externalNodes, []);
});

test('drawing and nodal rows share display defaults, spacing, annotations and option checks', () => {
    const drawing = {paths: ['A, R(75 Ω) in mid', 'B, R(25 Ω) mid end', ['out', 'in', 'end']]};
    const network = nP.nodal(['A', nP.R(75), 'in', 'mid'], ['B', nP.R(25), 'mid', 'end'], ['out', 'in', 'end']);
    const options = Object.freeze({showBox: true, showLabels: false, showNodeNumbers: false,
        dots: Object.freeze({ports: false, nodes: false, terminals: true}), boxClearance: 80, wireClearance: 60,
        annotations: Object.freeze([{type: 'label', node: 'mid', label: 'Tap'}])});
    for (const settings of [{}, options]) {
        const paths = schematicGraph(drawing, settings), nodal = schematicGraph(network, settings);
        for (const key of ['wires', 'nodes', 'externalPorts', 'labels', 'annotations', 'viewBox']) {
            assert.deepEqual(paths[key], nodal[key]);
        }
    }
    for (const input of [drawing, network]) {
        const svg = schematicSvg(input, options);
        assert.match(svg, /data-box-kind="component"/);
        assert.match(svg, /data-schematic-dot="terminal"/);
        assert.doesNotMatch(svg, /data-schematic-dot="(node|port)"|>A<|>mid</);
        assert.match(svg, />Tap</);
        assert.match(svg, />Port 1</);
        for (const flipVertical of [true, false]) {
            assert.throws(() => schematicGraph(input, {flipVertical}), /retired flipVertical.*mirror.*route/);
        }
        for (const key of ['showBox', 'showNodeNumbers', 'showLabels']) {
            assert.throws(() => schematicGraph(input, {[key]: 'false'}), new RegExp(key + ' must be boolean'));
        }
    }
});

test('annotation options preserve declared port nodes and work on automatic layouts', () => {
    const network = nP.nodal(['A', nP.R(50), 7, 8], ['B', nP.L(5e-9), 8, 9], ['out', 7, 9]);
    const annotations = [{type: 'arrow', node: 8, toward: 'B.1', label: 'I'},
        {type: 'port', number: 1, node: 7, reference: 9, side: 'left'}];
    for (const input of [network, {paths: ['A, R 7 8', 'B, L 8 9', ['out', 7, 9]]}]) {
        const graph = schematicGraph(input, {annotations});
        assert.equal(graph.annotations[0].label, 'I');
        assert.equal(graph.externalPorts[0].reference, 9);
        assert.throws(() => schematicGraph(input, {annotations: [{type: 'port', number: 1, node: 8}]}), /connected to node 7/);
        assert.throws(() => schematicGraph(input, {annotations: [{type: 'label', node: 10, label: 'V'}]}), /unknown node/);
    }
});

test('related annotations keep shared baselines while clearing an asymmetric enclosure', () => {
    const {input, options} = authoringCases()[0];
    const graph = schematicGraph(input, options);
    for (const labels of [['V1', 'V2'], ['I1', 'I2']]) {
        const pair = labels.map(text => graph.annotations.find(item => item.label === text));
        assert.equal((pair[0].at || pair[0].start)[1], (pair[1].at || pair[1].start)[1]);
        if (pair[0].labelAt) assert.equal(pair[0].labelAt[1], pair[1].labelAt[1]);
    }
    assert.equal(graph.nodes.find(node => node.id === 2).numberAt[1], graph.nodes.find(node => node.id === 3).numberAt[1]);
    assert.equal(graph.labels.find(label => label.text === 'Port 1').at[1], graph.labels.find(label => label.text === 'Port 2').at[1]);
    const [x, y, right, bottom] = graph.annotations.find(item => item.type === 'rectangle').bounds;
    const enclosed = graph.board.boxes.filter(box => box.kind === 'component' &&
        box.bounds[0] < right && box.bounds[2] > x && box.bounds[1] < bottom && box.bounds[3] > y);
    assert.deepEqual(enclosed.map(box => box.id), ['R5']);
    const borders = [[x, y, right, y], [right, y, right, bottom], [x, bottom, right, bottom], [x, y, x, bottom]];
    const boxes = graph.annotations.filter(item => item.type !== 'rectangle').map(item => item.bounds)
        .concat(graph.nodes.map(node => [node.numberAt[0] - 12, node.numberAt[1] - 12, node.numberAt[0] + 12, node.numberAt[1] + 12]),
            graph.labels.map(label => [label.at[0] - Math.ceil(label.text.length * 9 / 2), label.at[1] - 16,
                label.at[0] + Math.ceil(label.text.length * 9 / 2), label.at[1] + 4]));
    for (const [index, box] of boxes.entries()) {
        for (const other of borders.concat(boxes.slice(index + 1))) {
            assert.ok(!(box[0] < other[2] + 8 && box[2] > other[0] - 8 && box[1] < other[3] + 8 && box[3] > other[1] - 8),
                'annotation overlaps another annotation or the enclosure boundary');
        }
    }
});

test('vertical rows align labels of different lengths and arrows without name-specific rules', () => {
    const input = {paths: ['1 down A=R 2', '2 down B=R 3', ['out', 1, 3]]};
    const options = {annotations: [
        {type: 'label', node: 1, label: 'First voltage', position: 'right'},
        {type: 'label', node: 2, label: 'V', position: 'right'},
        {type: 'arrow', node: 1, toward: 'A', label: 'Current A', position: 'left'},
        {type: 'arrow', node: 2, toward: 'B', label: 'I', position: 'left'},
        {type: 'port', number: 1, node: 1, side: 'top'},
        {type: 'port', number: 2, node: 3, side: 'bottom'}
    ]};
    const graph = schematicGraph(input, options);
    assertConnections(graph);
    const labels = graph.annotations.filter(item => item.type === 'label');
    const arrows = graph.annotations.filter(item => item.type === 'arrow');
    assert.equal(labels[0].at[0], labels[1].at[0]);
    assert.equal(arrows[0].start[0], arrows[1].start[0]);
    assert.equal(graph.labels.find(label => label.text === 'Port 1').at[0], graph.labels.find(label => label.text === 'Port 2').at[0]);
    assert.ok(graph.nodes.every(node => node.numberAt[0] === graph.nodes[0].numberAt[0]));
    assert.equal(schematicSvg(input, {annotations: [...options.annotations].reverse()}).includes('<svg'), true);
});

test('port labels are centered on the lead axis with 20 units of clearance', () => {
    nP.global.fList = [1e9];
    const resistor = nP.R(50);
    const cases = [
        [{paths: ['R1, R 11 6, R1.1 right', ['out', 11, 6]]}, ['left', 'right']],
        [nP.nodal(['R1', resistor, 11, 6, 'down'], ['out', 11, 6]), ['top', 'bottom']],
        [nP.nodal([resistor, 11, 6], ['out', 11, 6]), ['left', 'right']],
        [nP.cascade(resistor, resistor), ['left', 'right']]
    ];
    for (const [input, sides] of cases) {
        const {labels, externalPorts, viewBox} = schematicGraph(input);
        externalPorts.forEach(({port, at: [x, y]}, index) => {
            const label = labels.find(({text}) => text === `Port ${port}`);
            const [left, top, right, bottom] = captionBounds(label.text, ...label.at);
            const side = sides[index], horizontal = side === 'left' || side === 'right';
            const clearance = {left: x - right, right: left - x, top: y - bottom, bottom: top - y}[side];
            assert.equal(horizontal ? (top + bottom) / 2 : (left + right) / 2, horizontal ? y : x);
            assert.equal(clearance, 20 + PORT_DOT_RADIUS);
            const [viewX, viewY, width, height] = viewBox;
            assert.ok(viewX < left && viewY < top && viewX + width > right && viewY + height > bottom);
        });
    }
});

test('from-to paths and nodal rows draw the same three lanes and leave analysis unchanged', () => {
    nP.global.fList = [1e9];
    const tee = nP.Tee4(), r = nP.R(50), l = nP.L(5e-9), c = nP.C(1e-12);
    const rows = [
        ['X1', tee, 1, 4, 3, 2, 'X1.4 down corner right R1.1'],
        ['R1', r, 2, 5, 'R1.2 right corner up X2.2'],
        ['L1', l, 3, 6, 'L1.1 left X1.3', 'L1.2 right X2.3'],
        ['C1', c, 4, 7, 'C1.1 left corner down X1.2'],
        ['X2', tee, 8, 5, 6, 7, 'X2.4 up corner left C1.2'],
        ['out', 1, 8]
    ];
    const input = {paths: [
        'X1, Tee4 1 4 3 2, X1.4 down corner right R1.1',
        'R1, R(50 Ω) 2 5, R1.2 right corner up X2.2',
        'L1, L(5 nH) 3 6, L1.1 left X1.3, L1.2 right X2.3',
        'C1, C(1 pF) 4 7, C1.1 left corner down X1.2',
        'X2, Tee4 8 5 6 7, X2.4 up corner left C1.2',
        ['out', 1, 8]
    ]};
    const network = nP.nodal(rows);
    const bare = nP.nodal(...rows.map((row, index) => row.slice(0, [6, 4, 4, 4, 6, 3][index])));
    const graph = schematicGraph(input), nodalGraph = schematicGraph(network);
    const byNode = graph.wires.filter(wire => wire.node === 6);
    assert.equal(byNode.length, 1);
    assert.equal(byNode[0].points[0][1], byNode[0].points[1][1]);
    assert.deepEqual(graph.wires, nodalGraph.wires);
    assert.deepEqual(graph.externalPorts, nodalGraph.externalPorts);
    assert.deepEqual(graph.components.map(part => part.ports), nodalGraph.components.map(part => part.ports));
    assert.deepEqual(componentNodes(graph), componentNodes(nodalGraph));
    assert.deepEqual(network.spars, bare.spars);
    assertConnections(graph);
});

test('from-to wires accept a reversed duplicate and recover conflicting directions', () => {
    const paths = ['R1, R 1 2, R1.2 right corner down R2.1', 'R2, R 2 3', ['out', 1, 3]];
    const original = schematicGraph({paths});
    const duplicate = 'R2, R 2 3, R2.1 up corner left R1.2';
    assert.deepEqual(schematicGraph({paths: [duplicate, paths[0], paths[2]]}), original);
    const conflicting = schematicGraph({paths: [paths[0], duplicate.replace('up corner left', 'left'), paths[2]]});
    assertConnections(conflicting);
    assert.deepEqual([...new Set(conflicting.wires.filter(wire => wire.provisional).map(wire => wire.node))], [2]);
    assert.throws(() => schematicGraph({paths: [paths[0].replace('R2.1', 'R2.2'), paths[1], paths[2]]}),
        /same node/);
    const misplaced = schematicGraph({paths: [paths[0], 'R2, R 2 3, R1.2 right R2.1', paths[2]]});
    assertConnections(misplaced);
    assert.ok(misplaced.wires.some(wire => wire.node === 2 && wire.provisional));
    nP.global.fList = [1e9];
    const r = nP.R(50);
    const network = nP.nodal(['R1', r, 'in', 'join', 'R1.1 left port 1'], ['R2', r, 'join', 'out'], ['out', 'in', 'out']);
    assertConnections(schematicGraph(network));
});

test('illegal from-to turns draw provisional wires in paths and nodal rows', () => {
    const invalid = 'R2.2 left corner right R3.1';
    const paths = [
        'R1, R 1 2, R1.2 right corner down R2.1',
        `R2, R 2 3, ${invalid}`,
        'R3, R 3 4',
        ['out', 1, 4]
    ];
    const input = {paths};
    nP.global.fList = [1e9];
    const r = nP.R();
    const network = nP.nodal(['R1', r, 1, 2, 'R1.2 right corner down R2.1'],
        ['R2', r, 2, 3, invalid], ['R3', r, 3, 4], ['out', 1, 4]);
    const graph = schematicGraph(input);
    assert.deepEqual(schematicGraph(network).wires, graph.wires);
    assertConnections(graph);
    const recovered = graph.wires.filter(wire => wire.node === 3);
    assert.ok(recovered.length > 0 && recovered.every(wire => wire.provisional));
    assert.equal(graph.wires.find(wire => wire.node === 2).provisional, undefined);
    assert.match(schematicSvg(input), /data-provisional-route="true" stroke-dasharray=/);
    assert.equal(graph.unresolvedRoutes, undefined);
    assert.throws(() => schematicGraph({paths: paths.map(row => row === paths[1] ?
        row.replace('R3.1', 'R3.2') : row)}), /same node/);
    const bare = nP.nodal([r, 1, 2], [r, 2, 3], [r, 3, 4], ['out', 1, 4]);
    assert.deepEqual(network.spars, bare.spars);

    const bent = schematicGraph({paths: [
        'R1, R 1 2, R1.1 left port 1, R1.2 left corner right R2.1',
        'R2, R 2 3, R2.2 down port 2',
        ['out', 1, 3]
    ]});
    assertConnections(bent);
    assert.equal(bent.unresolvedRoutes, undefined);
    const segments = bent.wires.filter(wire => wire.node === 2);
    assert.ok(segments.some(wire => wire.points[0][0] === wire.points[1][0]));
    assert.ok(segments.some(wire => wire.points[0][1] === wire.points[1][1]));
    assert.ok(segments.every(wire => wire.provisional));
    assert.deepEqual(bent.crossings, []);
});

test('a dashed reversal preview shows the requested up leg before meeting the next terminal', () => {
    const paths = [
        'R1, R 1 2, R1.2 right corner down R2.1',
        'R2, R 2 3, R2.2 down corner up R3.1',
        'R3, R 3 4, R3.2 right corner up L1.1',
        'L1, L(5 nH) 4 5',
        ['out', 1, 5]
    ];
    const graph = schematicGraph({paths});
    const start = graph.components.find(part => part.id === 'R2').ports[1].at;
    const finish = graph.components.find(part => part.id === 'R3').ports[0].at;
    const wires = graph.wires.filter(wire => wire.node === 3);
    const next = new Map(wires.map(({points: [a, b]}) => [a.join(','), b]));
    let point = start;
    const steps = [];
    while (next.has(point.join(','))) {
        const key = point.join(','), end = next.get(key);
        next.delete(key);
        steps.push(end.map((value, axis) => value - point[axis]));
        point = end;
    }
    assert.deepEqual(point, finish);
    assert.equal(next.size, 0);
    assert.ok(steps[0][1] > 0);
    assert.ok(steps.some(([x, y]) => x === 0 && y < 0));
    assert.ok(steps.at(-1)[0] > 0);
    assert.ok(wires.every(wire => wire.provisional));
    assert.deepEqual(graph.crossings, []);
    assert.equal(graph.unresolvedRoutes, undefined);
    assertConnections(graph);
    const reversed = [paths[0], 'R2, R 2 3', `${paths[2]}, R3.1 down corner up R2.2`, ...paths.slice(3)];
    assert.deepEqual(schematicGraph({paths: reversed}).wires, graph.wires);
});

test('one explicit turn sets the direction for a straight continuation and both port leads', () => {
    const paths = [
        'R1, R(15 Ω) 1 2, R1.2 right corner down R2.1',
        'R2, R(15 Ω) 2 3',
        'L1, L(5 nH) 3 4',
        'C1, C(2 pF) 4 5',
        ['out', 1, 5]
    ];
    const graph = schematicGraph({paths});
    assertConnections(graph);
    assert.deepEqual(graph.externalPorts.map(({side}) => side), ['left', 'bottom']);
    assert.equal(graph.board.boxes.filter(box => box.kind === 'cornerWire').length, 1);
    const vertical = graph.components.filter(({id}) => id !== 'R1');
    assert.ok(vertical.every(({ports: [a, b]}) => a.at[0] === b.at[0] && a.at[1] < b.at[1]));
    assert.ok(vertical.every(({ports}) => ports[0].at[0] === vertical[0].ports[0].at[0]));
    assert.deepEqual(schematicGraph({paths: [...paths.slice(0, -1).reverse(), paths.at(-1)]}), graph);
});

test('preview keeps resolved routes and symbols when a branch still needs a turn', () => {
    const paths = [
        'R1, R 1 2, R1.2 right T1.2',
        'T1, Tee 3 2 4',
        'R2, R 3 5, R2.2 right port 2',
        'R3, R 4 6',
        ['out', 1, 5, 6]
    ];
    const input = {paths};
    const graph = schematicGraph(input);
    assert.deepEqual(graph.unresolvedRoutes, [{node: 3, terminals: ['R2.1', 'T1.1']}]);
    assert.deepEqual(graph.components.map(({id}) => id), ['R1', 'R2', 'R3', 'T1']);
    assert.ok(graph.wires.some(wire => wire.node === 2) && graph.wires.some(wire => wire.node === 4));
    assert.ok(graph.wires.every(wire => wire.node !== 3));
    assert.deepEqual(terminalsAt(graph, 3), ['R2.1', 'T1.1']);

    const tee = graph.components.find(({id}) => id === 'T1');
    const direction = tee.ports[0].at[1] < tee.ports[1].at[1] ? 'up' : 'down';
    const complete = schematicGraph({paths: paths.map(row => row === paths[1] ?
        `${row}, T1.1 ${direction} corner right R2.1` : row)});
    assert.equal(complete.unresolvedRoutes, undefined);
    assertConnections(complete);
});

test('an inferred wire that conflicts with an alignment remains open', () => {
    const graph = schematicGraph({paths: [
        'R1, R 1 2, R1.2 right R2.1',
        'R2, R 2 3',
        'R3, R 3 4, R3.2 right port 2',
        ['out', 1, 4],
        ['R2.2', 'R3.1', 'alignX']
    ]});
    assert.deepEqual(graph.unresolvedRoutes, [{node: 3, terminals: ['R2.2', 'R3.1']}]);
    const [, r2, r3] = graph.components;
    assert.equal(r2.ports[1].at[0], r3.ports[0].at[0]);
    assert.ok(graph.wires.some(wire => wire.node === 2));
    assert.ok(graph.wires.every(wire => wire.node !== 3));
});

test('corner markers follow numeric terminal order in both route spellings', () => {
    for (const [from, to, destinationPort] of [['R9', 'R10', 1], ['R09', 'R9', 2]]) {
        const first = `${from}, R(15 Ω) 1 2`;
        const second = destinationPort === 1 ? `${to}, C(1 pF) 2 3` : `${to}, C(1 pF) 3 2`;
        const forward = `${first}, ${from}.2 right corner down ${to}.${destinationPort}`;
        const reverse = `${second}, ${to}.${destinationPort} up corner left ${from}.2`;
        const output = ['out', 1, 3];
        const graph = schematicGraph({paths: [forward, second, output]});
        assert.deepEqual(schematicGraph({paths: [reverse, first, output]}), graph);
        const source = graph.components.find(part => part.id === from).ports[1].at;
        const marker = graph.nodes.find(node => node.id === 2).at;
        assert.equal(marker[1], source[1]);
        assert.ok(marker[0] > source[0], 'the dot belongs on the straight run before the corner');
    }
});

test('from-to port leads use the declared corner and mirror stays on the component row', () => {
    nP.global.fList = [1e9];
    const r = nP.R(50), routes = 'R1.1 left corner down port 1';
    const paths = {paths: [`R1, R 1 2, ${routes}`, ['out', 1, 2]]};
    const network = nP.nodal(['R1', r, 1, 2, routes], ['out', 1, 2]);
    const graph = schematicGraph(paths);
    assert.deepEqual(graph.wires, schematicGraph(network).wires);
    assert.equal(graph.externalPorts[0].side, 'bottom');
    assert.deepEqual(graph.board.boxes.filter(box => box.kind === 'cornerWire').map(box => box.node), [1]);
    assert.throws(() => schematicGraph({paths: [paths.paths[0].replace('port 1', 'port 2'), ['out', 1, 2]]}),
        /same node/);

    const declaration = 'CL1, Coupler180 1 2 3 4', output = ['out', 1, 2, 3, 4];
    const ordinary = schematicGraph({paths: [declaration, output]});
    const mirrored = schematicGraph({paths: [`${declaration}, CL1.1 mirror`, output]});
    assert.equal(mirrored.components[0].mirrorY, true);
    assert.notDeepEqual(mirrored.externalPorts[2].at, ordinary.externalPorts[2].at);
    assert.deepEqual(mirrored.components[0].ports.map(port => port.node), [1, 2, 3, 4]);
    const recovered = schematicGraph({paths: [`R1, R 1 2, ${routes}, R1.2 down port 2`, ['out', 1, 2]]});
    assert.equal(recovered.externalPorts[1].side, 'bottom');
    assert.ok(recovered.wires.some(wire => wire.node === 2 && wire.provisional));
});

test('from-to paths can end a drawn wire without a port or termination symbol', () => {
    const row = 'R1, R 1 2, R1.1 left open, R1.2 right corner down open';
    const graph = schematicGraph({paths: [row, ['out']]});
    assert.deepEqual(graph.externalPorts, []);
    assert.deepEqual(graph.components.map(part => part.id), ['R1']);
    assert.deepEqual(graph.board.boxes.filter(box => box.kind === 'cornerWire').map(box => box.node), [2]);
    const partial = schematicGraph({paths: ['R1, R 1 2, R1.1 left open', ['out']]});
    assert.deepEqual(partial.unresolvedRoutes, [{node: 2, terminals: ['R1.2']}]);
    assert.ok(partial.wires.every(wire => wire.node === 1));
    assert.throws(() => schematicGraph({paths: [row, ['out', 1]]}), /ends on a declared port/);
});

test('from-to recovery keeps free leads from touching other nets', () => {
    const input = {paths: [
        'CL1, Coupler180 1 2 4 5, CL1.2 right R1.1',
        'R1, R 2 3',
        'R2, R 6 7, R2.1 up open, R2.2 down open',
        ['out', 1, 3, 4, 5],
        ['R1.1', 'R2.1', 'alignX'],
        ['CL1.3', 'R2.1', 'alignY']
    ]};
    const graph = schematicGraph(input);
    assertConnections(graph);
    assert.equal(graph.unresolvedRoutes, undefined);
    assert.deepEqual(graph.crossings, []);
    const dot = graph.externalPorts.find(port => port.node === 4).at;
    const terminal = graph.components.find(part => part.id === 'R2').ports[0].at;
    const mainWireY = graph.components.find(part => part.id === 'R1').ports[0].at[1];
    assert.notDeepEqual(dot, terminal);
    const openLead = graph.wires.filter(wire => wire.node === 6);
    assert.ok(openLead.length > 0 && openLead.every(wire =>
        wire.provisional && wire.points.every(([, y]) => y > mainWireY)));
});

test('explicit series runs expand around inner turns without adding corners', () => {
    const examples = [
        {parts: Array(5).fill('R'), runs: [1, 1, 1, 1, 1]},
        {parts: ['R', 'R', 'C', 'R', 'Tlin', 'R', 'D', 'C'], runs: [2, 1, 2, 1, 2]},
        {parts: Array.from({length: 100}, (_, index) => ['R', 'L', 'C', 'D', 'Tlin'][index % 5]),
            runs: Array(100).fill(1)}
    ];
    nP.global.fList = [1e9];
    for (const [index, {parts, runs}] of examples.entries()) {
        const compass = index === 1 ? ['down', 'right', 'up', 'left'] : ['right', 'down', 'left', 'up'];
        const directions = runs.flatMap((length, turn) => Array(length).fill(compass[turn % compass.length]));
        const rows = parts.map((type, i) => {
            const name = `P${i + 1}`, firstNode = 100 + 3 * i, lastNode = firstNode + 3;
            const next = i + 1 < parts.length, heading = directions[i];
            const travel = next && heading !== directions[i + 1] ? `${heading} corner ${directions[i + 1]}` : heading;
            const destination = next ? `P${i + 2}.1` : 'port 2';
            return {name, type, firstNode, lastNode, route: `${name}.2 ${travel} ${destination}`};
        });
        const out = ['out', rows[0].firstNode, rows.at(-1).lastNode];
        const paths = rows.map(({name, type, firstNode, lastNode, route}) =>
            `${name}, ${type} ${firstNode} ${lastNode}, ${route}`).reverse();
        const graph = schematicGraph({paths: [...paths, out]});
        assertConnections(graph);
        assert.equal(graph.components.length, parts.length);
        assert.equal(graph.board.boxes.filter(box => box.kind === 'cornerWire').length, runs.length - 1);
        const segments = graph.wires.map(({node, points: [a, b]}) => ({node,
            lo: a.map((value, axis) => Math.min(value, b[axis])),
            hi: a.map((value, axis) => Math.max(value, b[axis]))}));
        for (const [i, first] of segments.entries()) for (const second of segments.slice(i + 1)) {
            if (first.node === second.node) continue;
            assert.ok(first.lo.some((value, axis) => value > second.hi[axis] || first.hi[axis] < second.lo[axis]),
                `wire ${first.node} touches or crosses wire ${second.node}`);
        }
        if (parts.length < 100) {
            const nodalRows = rows.map(({name, type, firstNode, lastNode, route}) =>
                [name, nP[type](), firstNode, lastNode, route]);
            const hinted = schematicGraph(nP.nodal(...nodalRows, out));
            assert.deepEqual(hinted.wires, graph.wires);
        }
    }
});

test('wireClearance separates parallel runs of an explicit open chain', () => {
    const paths = [
        'R1, R(50 Ω) 1 2, R1.2 right corner down L1.1',
        'L1, L(6 nH) 2 3, L1.2 down corner left C1.1',
        'C1, C(2 pF) 3 4, C1.2 left port 2',
        ['out', 1, 4]
    ];
    const input = {paths};
    const ordinary = schematicGraph(input);
    const options = {wireClearance: 225};
    const spaced = schematicGraph(input, options);
    const gap = ({board}) => {
        const first = board.boxes.find(box => box.id === 'R1');
        const last = board.boxes.find(box => box.id === 'C1');
        return last.bounds[1] - first.bounds[3];
    };
    assert.ok(gap(spaced) >= options.wireClearance && gap(spaced) > gap(ordinary));
    assert.equal(spaced.board.boxes.filter(box => box.kind === 'cornerWire').length, 2);
    assert.deepEqual(spaced.crossings, []);
    assert.deepEqual(schematicGraph(input, {...options, showLabels: false, showNodeNumbers: false}), spaced);
    assert.deepEqual(schematicGraph(input, {wireClearance: 0}), ordinary);
    assertConnections(spaced);

    nP.global.fList = [1e9];
    const resistor = nP.R(50), inductor = nP.L(6e-9), capacitor = nP.C(2e-12);
    const network = nP.nodal(
        ['R1', resistor, 1, 2, 'R1.2 right corner down L1.1'],
        ['L1', inductor, 2, 3, 'L1.2 down corner left C1.1'],
        ['C1', capacitor, 3, 4, 'C1.2 left port 2'],
        ['out', 1, 4]
    );
    assert.deepEqual(schematicGraph(network, options).wires, spaced.wires);
    assert.deepEqual(schematicGraph({paths: [paths[2], paths[1], paths[0], paths[3]]}, options), spaced);
    const straight = {paths: ['R1, R 1 2, R1.2 right port 2', ['out', 1, 2]]};
    assert.deepEqual(schematicGraph(straight, options), schematicGraph(straight));
    for (const wireClearance of [-1, NaN, Infinity, '60']) {
        assert.throws(() => schematicGraph(input, {wireClearance}), /wireClearance must be a finite, nonnegative number/);
    }
});

test('boxClearance separates routed symbol bodies while preserving topology and turns', () => {
    const paths = [
        'T1, Tee 1 11 12, T1.2 up corner right R1.1, T1.3 down corner right L1.1',
        'R1, R 11 21, R1.2 right corner down T2.2',
        'L1, L 12 22, L1.2 right corner up T2.3',
        'T2, Tee 2 21 22, T2.1 right port 2, T2.1 mirror',
        ['out', 1, 2]
    ];
    const source = readFileSync(new URL('../examples/trf5Port.html', import.meta.url), 'utf8')
        .match(/<script>([\s\S]*?)<\/script>/)[1];
    const context = {nP: {...nP, schematic() {}, lineTable() {}}};
    vm.runInNewContext(source, context);
    for (const drawing of [{paths}, context.splitterCombiner]) {
        const ordinary = schematicGraph(drawing);
        const clearance = 150;
        const spaced = schematicGraph(drawing, {boxClearance: clearance});
        const boxes = spaced.board.boxes.filter(box => box.kind === 'component');
        for (const [index, a] of boxes.entries()) for (const b of boxes.slice(index + 1)) {
            const [ax1, ay1, ax2, ay2] = a.bounds, [bx1, by1, bx2, by2] = b.bounds;
            assert.ok(Math.max(bx1 - ax2, ax1 - bx2, by1 - ay2, ay1 - by2) >= clearance,
                `${a.id} and ${b.id} are too close`);
        }
        const corners = graph => graph.board.boxes.filter(box => box.kind === 'cornerWire').length;
        assert.equal(corners(spaced), corners(ordinary));
        assert.deepEqual(spaced.crossings, ordinary.crossings);
        assert.ok(!spaced.wires.some(wire => wire.provisional));
        assert.deepEqual(componentNodes(spaced), componentNodes(ordinary));
        assert.deepEqual(schematicGraph(drawing, {boxClearance: 0}), ordinary);
        assertConnections(spaced);
    }
    const reordered = {paths: [...paths.slice(0, -1).reverse(), paths.at(-1)]};
    assert.deepEqual(schematicGraph(reordered, {boxClearance: 150}), schematicGraph({paths}, {boxClearance: 150}));
    const renamed = {paths: paths.map(line => Array.isArray(line) ? line :
        line.replace(/(?<![.\w])(11|12|21|22)(?=\b)/g, node => Number(node) + 100))};
    const wirePoints = drawing => schematicGraph(drawing, {boxClearance: 150}).wires
        .map(wire => JSON.stringify(wire.points)).sort();
    assert.deepEqual(wirePoints(renamed), wirePoints({paths}));
    for (const boxClearance of [-1, NaN, Infinity, '60']) {
        assert.throws(() => schematicGraph({paths}, {boxClearance}), /boxClearance must be a finite, nonnegative number/);
    }
});

test('increasing boxClearance keeps a routed load branch on its original side of its neighbor', () => {
    const source = readFileSync(new URL('../examples/schottkyDetector.html', import.meta.url), 'utf8')
        .match(/<script>([\s\S]*?)<\/script>/)[1];
    const context = {nP: {...nP, schematic() {}, lineChart() {}, lineTable() {}, log() {}}};
    vm.runInNewContext(source, context);
    const drawing = context.detector;
    const ordinary = schematicGraph(drawing);
    const cornerCount = graph => graph.board.boxes.filter(box => box.kind === 'cornerWire').length;
    const gap = graph => graph.board.boxes.find(box => box.id === 'R1').bounds[0] -
        graph.board.boxes.find(box => box.id === 'L1').bounds[2];
    let previousGap = gap(ordinary);
    for (const boxClearance of [20, 40, 50, 60, 65, 70, 75, 80, 100]) {
        const spaced = schematicGraph(drawing, {boxClearance});
        assert.ok(gap(spaced) >= Math.max(previousGap, boxClearance));
        assert.equal(cornerCount(spaced), cornerCount(ordinary));
        assert.ok(!spaced.wires.some(wire => wire.provisional));
        assertConnections(spaced);
        previousGap = gap(spaced);
    }
});

test('cross rows set the overpassing wire in both forms without changing the routes or analysis', () => {
    const source = readFileSync(new URL('../examples/parallelCompositionRouted.html', import.meta.url), 'utf8')
        .match(/<script>([\s\S]*?)<\/script>/)[1];
    const run = script => vm.runInNewContext(script + '\n({wilkinson, wilkinsonLayers})',
        {nP: {...nP, schematic() {}, lineTable() {}}});
    const {wilkinson, wilkinsonLayers} = run(source);
    const baseline = run(source.replace(/^\s*\[36, 21, 'cross'\],/gm, ''));
    const graph = schematicGraph(wilkinson);
    assert.deepEqual(graph.crossovers, schematicGraph(wilkinsonLayers).crossovers);
    assert.deepEqual(graph.wires, schematicGraph(baseline.wilkinson).wires);
    assert.deepEqual(wilkinson.spars, baseline.wilkinson.spars);
    const [at] = graph.crossings;
    assert.deepEqual(graph.crossovers, [{at, underNode: 36, overNode: 21, vertical: false}]);
    assert.equal(graph.nodes.some(node => node.at[0] === at[0] && node.at[1] === at[1]), false);
    const reverse = {paths: wilkinsonLayers.paths.map(row => row.at(-1) === 'cross' ? [21, 36, 'cross'] : row)};
    const svg = schematicSvg(reverse);
    const [x, y] = at;
    assert.ok(svg.includes(`<path d="M${x} ${y - 10} L${x} ${y + 10}"/>`));
    const duplicate = reverse.paths.slice();
    duplicate.splice(duplicate.findIndex(row => row.at(-1) === 'cross'), 0, [36, 21, 'cross']);
    assert.throws(() => schematicGraph({paths: duplicate}), /duplicates an existing crossover/);
    const centered = schematicGraph({paths: wilkinsonLayers.paths.filter(row => row.at(-1) !== 'cross')});
    const cleared = schematicGraph(wilkinsonLayers);
    assert.deepEqual(centered.nodes.find(node => node.id === 36).at, centered.crossings[0]);
    assert.notDeepEqual(cleared.nodes.find(node => node.id === 36).at, cleared.crossings[0]);
    const labeledSource = source.split('    var wilkinsonLayers')[0]
        .replaceAll('junction 21', 'junction center')
        .replace(/\b(21|36)\b/g, label => label === '21' ? "'center'" : "'lower'");
    const labeled = run(labeledSource + 'var wilkinsonLayers;');
    assert.deepEqual(schematicGraph(labeled.wilkinson).crossovers, [{at, underNode: 'lower', overNode: 'center', vertical: false}]);
    const namedPaths = wilkinsonLayers.paths.map(row => Array.isArray(row) ?
        row.map(value => value === 21 ? 'center rail' : value === 36 ? 'lower' : value) :
        row.replace(/\b21\b/g, '"center rail"').replace(/\b36\b/g, 'lower'));
    assert.deepEqual(schematicGraph({paths: namedPaths}).crossovers,
        [{at, underNode: 'lower', overNode: 'center rail', vertical: false}]);
});

test('cross rows reject equal nodes and routes with no intersection', () => {
    const paths = ['R1, R 1 2, right', 'R2, R 2 3, right', ['out', 1, 3]];
    assert.throws(() => schematicGraph({paths: [...paths, [1, 1, 'cross']]}), /Path line 4: a crossover needs two distinct node labels/);
    assert.throws(() => schematicGraph({paths: [...paths, [1, 2, 'cross']]}), /Path line 4:.*exactly one intersection; found 0/);
    nP.global.fList = [1e9];
    const resistor = nP.R(50);
    const network = nP.nodal([resistor, 'in', 'out1'], ['out', 'in', 'out1'], ['in', 'out1', 'cross']);
    assert.throws(() => schematicGraph(network), /exactly one intersection; found 0/);
});

test('declaration order does not change Figure 1 geometry or SVG', () => {
    const {input, options} = authoringCases()[0];
    const reordered = {...input, paths: reversedComponents(input.paths)};
    assert.equal(schematicSvg(reordered, options), schematicSvg(input, options));
});

test('exchanging coupled-line terminal assignments changes which line carries each node', () => {
    const [normal, exchanged] = authoringCases().slice(3, 5).map(({input, options}) => schematicGraph(input, options));
    const a = normal.components.find(part => part.id === 'CL1'), b = exchanged.components.find(part => part.id === 'CL1');
    assert.deepEqual(a.ports.map(port => port.node), [1, 10, 2, 11]);
    assert.deepEqual(b.ports.map(port => port.node), [11, 2, 10, 1]);
    const lineOffset = part => part.ports.find(port => port.node === 2).at[1] -
        part.ports.find(port => port.node === 1).at[1];
    assert.notEqual(lineOffset(a), 0);
    assert.equal(lineOffset(a), -lineOffset(b));
});

test('a branchline-style rectangular network follows only paths, terminal lists and mirrors', () => {
    const input = {paths: [
        '1 right T1=Tee[1,2,3] 5 1 2', '3 right T2=Tee[1,2,3] 6 3 4',
        '9 right T3=Tee[1,2,3] 7 9 10 mirror', '11 right T4=Tee[1,2,3] 8 11 12 mirror',
        '2 right L1=Tlin 3', '5 down L2=Tlin 7', '6 down L3=Tlin 8', '10 right L4=Tlin 11',
        ['out']
    ]};
    const graph = schematicGraph(input);
    assertConnections(graph);
    const part = id => graph.components.find(item => item.id === id);
    assert.equal(part('T1').at[1], part('T2').at[1]);
    assert.equal(part('T3').at[1], part('T4').at[1]);
    assert.equal(part('T1').at[0], part('T3').at[0]);
    assert.equal(part('T2').at[0], part('T4').at[0]);
});

test('raw wire junctions can join three component terminals without a tee symbol', () => {
    const graph = schematicGraph({paths: [
        '6 left corner up Vin=V[1,2] 1 6', '1 up corner right R1=R 2', '2 right R5=R 3',
        '3 right corner down R6=R 4', '4 down corner left R7=R 5', '5 left R3=R 6', '2 down R2=R 5',
        ['out']
    ]});
    assertConnections(graph);
    assert.equal(graph.nodes.length, 6);
    assert.deepEqual(graph.junctions.map(junction => junction.node).sort(), [2, 5]);
});

test('junction sentences place ordered taps on a rail in paths and nodal drawings', () => {
    nP.global.fList = [1e9];
    const r = nP.R(75), s = nP.Short();
    const rows = [
        ['R1', r, 1, 2, 'R1.2 right R4.1'],
        ['R2', r, 2, 4, 'junction 2 down R2.1', 'R2.2 down S1.1'],
        ['R3', r, 2, 4, 'junction 2 down R3.1', 'R3.2 down corner left junction 4'],
        ['R4', r, 2, 3],
        ['S1', s, 4],
        ['out', 1, 3]
    ];
    const network = nP.nodal(...rows);
    const input = {paths: rows.map(row => {
        if (row[0] === 'out') return row;
        const terminalCount = row[0] === 'S1' ? 1 : 2;
        const [name, , ...fields] = row;
        const symbol = terminalCount === 1 ? 'Short' : 'R(75 ohm)';
        return [name, `${symbol} ${fields.slice(0, terminalCount).join(' ')}`, ...fields.slice(terminalCount)].join(', ');
    })};
    const graph = schematicGraph(network), drawn = schematicGraph(input);
    assertConnections(graph);
    assert.deepEqual(graph.wires, drawn.wires);
    assert.deepEqual(graph.junctions, drawn.junctions);
    const boxes = graph.board.boxes.filter(box => box.kind === 'junction');
    assert.equal(boxes.length, 3);
    assert.match(schematicSvg(input, {showBox: true}), /data-box-kind="junction"/);
    const part = id => graph.components.find(component => component.id === id);
    const [first, second] = boxes.filter(box => box.node === 2);
    assert.ok(first.at[0] < second.at[0]);
    assert.equal(first.at[0], part('R2').ports[0].at[0]);
    assert.equal(second.at[0], part('R3').ports[0].at[0]);
    assert.ok(second.at[0] < part('R4').ports[0].at[0]);
    assert.equal(part('R2').ports[1].at[0], part('S1').ports[0].at[0]);
    assert.ok(graph.board.boxes.some(box => box.kind === 'wire' && box.node === 2 &&
        box.bounds[0] === first.bounds[2] && box.bounds[2] === second.bounds[0]));
    const partial = {paths: input.paths.map((line, index) => index === 2 ? 'R3, R(75 ohm) 2 4' : line)};
    const preview = schematicGraph(partial);
    assert.deepEqual(preview.unresolvedRoutes, [{node: 2, terminals: ['R3.1']}, {node: 4, terminals: ['R3.2']}]);
    assert.equal(preview.board.boxes.filter(box => box.kind === 'junction').length, 1);
    const wrong = {paths: input.paths.map(line => typeof line === 'string' ? line.replace('junction 2 down R3.1', 'junction 4 down R3.1') : line)};
    assert.throws(() => schematicGraph(wrong), /junction on the same node/);
});

test('a two-corner rail keeps ordered taps on its middle leg', () => {
    const paths = [
        'R1, R(15 ohm) 1 2, R1.2 up corner right corner down R4.1',
        'R2, R(50 ohm) 2 5, junction 2 up R2.1, R2.2 up S1.1',
        'R3, R(75 ohm) 2 6, junction 2 up R3.1, R3.2 up S2.1',
        'R4, R(100 ohm) 2 3',
        'S1, Short 5',
        'S2, Short 6',
        ['out', 1, 3]
    ];
    const graph = schematicGraph({paths});
    assertConnections(graph);
    const [first, second] = graph.junctions.filter(junction => junction.node === 2);
    const terminal = id => graph.components.find(part => part.id === id).ports[0].at;
    assert.ok(first.at[0] < second.at[0]);
    assert.equal(first.at[1], second.at[1]);
    assert.equal(first.at[0], terminal('R2')[0]);
    assert.equal(second.at[0], terminal('R3')[0]);
    assert.deepEqual(graph.unresolvedRoutes ?? [], []);
    assert.ok(graph.wires.every(wire => !wire.provisional));

    const rotation = {up: 'right', right: 'down', down: 'left', left: 'up'};
    const rotated = [paths[3], ...paths.slice(0, 3), ...paths.slice(4)].map(path => typeof path === 'string' ?
        path.replace(/\b(up|right|down|left)\b/g, direction => rotation[direction]).replace(/ 2(?=,| |$)/g, ' 20') : path);
    const vertical = schematicGraph({paths: rotated});
    assertConnections(vertical);
    const [top, bottom] = vertical.junctions.filter(junction => junction.node === 20);
    assert.equal(top.at[0], bottom.at[0]);
    assert.ok(top.at[1] < bottom.at[1]);
    assert.ok(vertical.wires.every(wire => !wire.provisional));

    const portPaths = paths.filter((_, index) => index !== 3);
    portPaths[0] = portPaths[0].replace('R4.1', 'port 2');
    portPaths[portPaths.length - 1] = ['out', 1, 2];
    const portGraph = schematicGraph({paths: portPaths});
    assertConnections(portGraph);
    assert.equal(portGraph.externalPorts.length, 2);
    assert.equal(portGraph.junctions.filter(junction => junction.node === 2).length, 2);
    assert.ok(portGraph.wires.every(wire => !wire.provisional));
});

test('a straight rail can end at an external port with a tap before the port', () => {
    nP.global.fList = [1e9];
    const r = nP.R(75);
    const short = nP.Short();
    const paths = [
        'R1, R(75 ohm) 1 2, R1.2 right port 2',
        'R2, R(75 ohm) 2 3, junction 2 down R2.1',
        'S1, Short 3, R2.2 down S1.1',
        ['out', 1, 2]
    ];
    const network = nP.nodal(
        ['R1', r, 1, 2, 'R1.2 right port 2'],
        ['R2', r, 2, 3, 'junction 2 down R2.1'],
        ['S1', short, 3, 'R2.2 down S1.1'],
        ['out', 1, 2]
    );
    for (const boxClearance of [0, 80]) {
        const graph = schematicGraph(network, {boxClearance});
        const drawing = schematicGraph({paths}, {boxClearance});
        assertConnections(graph);
        assert.deepEqual(graph.wires, drawing.wires);
        assert.deepEqual(graph.junctions, drawing.junctions);
        assert.equal(graph.unresolvedRoutes, undefined);
        const tap = graph.junctions.find(junction => junction.node === 2);
        const port = graph.externalPorts.find(external => external.port === 2);
        const r1 = graph.components.find(component => component.id === 'R1');
        assert.ok(r1.ports[1].at[0] < tap.at[0]);
        assert.ok(tap.at[0] < port.at[0]);
        assert.equal(tap.at[1], port.at[1]);
    }
});

test('three or four routed branches can meet at one junction without a straight rail', () => {
    const paths = [
        'R1, R(75 ohm) 1 7, R1.2 right junction 7',
        'R2, R(75 ohm) 7 2, junction 7 right R2.1',
        'R3, R(75 ohm) 7 3, junction 7 down R3.1',
        'R4, R(75 ohm) 7 4, R4.1 left corner down junction 7',
        ['out', 1, 2, 3, 4]
    ];
    for (const count of [3, 4]) {
        const graph = schematicGraph({paths: [...paths.slice(0, count), paths.at(-1).slice(0, count + 1)]});
        assertConnections(graph);
        assert.equal(graph.unresolvedRoutes, undefined);
        assert.equal(graph.junctions.filter(junction => junction.node === 7).length, 1);
        assert.equal(graph.board.boxes.filter(box => box.kind === 'junction' && box.node === 7).length, 1);
        assert.equal(graph.board.boxes.filter(box => box.kind === 'cornerWire').length, count - 3);
    }
    const invalid = {paths: paths.map((line, index) =>
        index === 2 ? line.replace('7 down R3.1', '7 right R3.1') : line)};
    assert.throws(() => schematicGraph(invalid), /distinct departure directions/);
});

test('captions are literal text, not evaluated JavaScript, and are XML escaped', () => {
    const input = {paths: ['1 right R1=R(<script>alert(1)</script>) 2', ['out']]};
    assert.match(schematicSvg(input), /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.equal(parseSchematicInput(input).parts[0].caption, '<script>alert(1)</script>');
});

test('long paths and optional terminal-targeted arrows use the same parser and layout', () => {
    const graph = schematicGraph({paths: ['1 right R1=R 2 R2=R 3', ['out']]}, {annotations: [
        {type: 'arrow', node: 2, toward: 'R2.1', label: 'I', position: 'below'}
    ]});
    assertConnections(graph);
    assert.equal(graph.components.length, 2);
    assert.ok(graph.annotations[0].end[0] > graph.annotations[0].start[0]);
});

test('open paths require neither sources, frequency rows nor implicit closure', () => {
    const frequencies = nP.global.fList; nP.global.fList = [];
    try {
        const graph = schematicGraph({paths: ['45 right R1=R 37', '37 right R2=R 1', ['out', 45, 1]]}, {annotations: [
            {type: 'port', number: 1, node: 45, side: 'left'}, {type: 'port', number: 2, node: 1, side: 'right'}
        ]});
        assert.equal(graph.components.length, 2);
        assert.deepEqual(graph.externalPorts.map(port => [port.port, port.node]), [[1, 45], [2, 1]]);
        assert.equal(schematicGraph({paths: ['1 right R1=R 2', ['out']]}).components.length, 1);
    } finally { nP.global.fList = frequencies; }
});

test('explicit corner statements produce straight wires and exactly the written turns', () => {
    const input = {paths: [
        '11 right corner down corner right R1=R 6',
        '6 right C1=C 9',
        ['out']
    ]};
    const graph = schematicGraph(input);
    assertConnections(graph);
    for (const [node, cornerCount] of [[11, 2], [6, 0], [9, 0]]) {
        const boxes = graph.board.boxes.filter(box => box.node === node);
        assert.equal(boxes.filter(box => box.kind === 'cornerWire').length, cornerCount);
        assert.equal(boxes.filter(box => box.kind === 'wire').length, cornerCount + 1);
    }
    const svg = new DOMParser().parseFromString(schematicSvg(input), 'image/svg+xml');
    const wireGroup = svg.documentElement.getElementsByTagName('g')[0];
    assert.equal(wireGroup.getElementsByTagName('line').length, graph.wires.length);
    assert.equal(wireGroup.getElementsByTagName('path').length, 0);
    assert.equal(schematicSvg({...input, paths: reversedComponents(input.paths)}), schematicSvg(input));
    const renamed = {...input, paths: ['51 right corner down corner right A=R 46', '46 right B=C 49', ['out']]};
    const renamedGraph = schematicGraph(renamed);
    assertConnections(renamedGraph);
    assert.equal(renamedGraph.board.boxes.filter(box => box.node === 51 && box.kind === 'cornerWire').length, 2);
});

test('parallel path captions use open space beyond crowded junction captions', () => {
    const graph = schematicGraph({paths: [
        '20 left corner up T1=Tee[1,2,3] 1 10 20',
        '10 up corner right A1=Amp(10 dB) 30',
        '40 down corner left R2=R(75 Ω)[1,2] 20 40',
        '30 right corner down T2=Tee[1,2,3] 2 30 40 mirror',
        ['out'],
        'alignY T1.1 T2.1'
    ]});
    const amplifier = graph.board.boxes.find(box => box.id === 'A1');
    assert.equal(amplifier.bounds[3] - amplifier.bounds[1], 80);
    const resistor = graph.board.boxes.find(box => box.id === 'R2');
    const caption = graph.labels.find(label => label.lines?.[0] === 'R2');
    assert.ok(caption.at[1] > resistor.bounds[3]);
});

test('explicit routing rejects implicit turns and terminal conflicts', () => {
    for (const [approach, message] of [
        ['right down', /use "corner" between wire directions/],
        ['right corner', /"corner" must connect perpendicular directions/],
        ['right corner left', /"corner" must connect perpendicular directions/]
    ]) {
        assert.throws(() => schematicGraph({paths: [`1 ${approach} R1=R 2`, ['out']]}),
            error => /Path line 1/.test(error.message) && message.test(error.message));
    }
    const paths = ['1 up C1=C 2', '2 right R1=R 3', ['out']];
    assert.throws(() => schematicGraph({paths}),
        /Path line 2.*wire 2 must leave C1.2 going up and enter R1.1 going right/);
    const explicit = schematicGraph({paths: [paths[0], '2 up corner right R1=R 3', ['out']]});
    assertConnections(explicit);
    assert.equal(explicit.board.boxes.filter(box => box.node === 2 && box.kind === 'cornerWire').length, 1);
    assert.throws(() => schematicGraph({routing: 'explicit', paths}), /unknown drawing-input property/);

    assert.throws(() => schematicGraph({paths: [
        '11 left corner up corner left corner down corner right R1=R 6',
        ['out']
    ]}), /Path line 1.*wire 11 intersects a symbol/);
});

test('drawing objects and hinted networks reject collinear runs of separate nets', () => {
    nP.global.fList = [1e9];
    const coupledLine = nP.Tclin(), open = nP.Open();
    const overlap = /wire (2 overlaps or touches wire 5|5 overlaps or touches wire 2) on the same line/;
    const paths = [
        '1 right CL1=Tclin[1,2,3,4] 1 2 3 4',
        '3 right CL2=Tclin[1,2,3,4] 3 5 6 7',
        '6 right CL3=Tclin[1,2,3,4] 6 8 9 10',
        '2 right corner up corner right corner up O1=Open',
        '4 left corner down O2=Open',
        '5 right corner up corner left corner up O3=Open',
        '7 left corner down O4=Open',
        '8 right corner up O5=Open',
        '10 left corner down O6=Open',
        ['out']
    ];
    assert.throws(() => schematicGraph({paths}), overlap);
    assert.throws(() => schematicGraph({paths: reversedComponents(paths)}), overlap);
    const sections = [
        ['CL1', coupledLine, 1, 2, 3, 4, 'CL1.1 right'],
        ['CL2', coupledLine, 3, 5, 6, 7, 'CL2.1 right'],
        ['CL3', coupledLine, 6, 8, 9, 10, 'CL3.1 right'],
        ['O2', open, 4, 'left corner down'],
        ['O4', open, 7, 'left corner down'],
        ['O5', open, 8, 'right corner up'],
        ['O6', open, 10, 'left corner down']
    ];
    const circuit = nP.nodal(...sections, ['O1', open, 2, 'right corner up corner right corner up'],
        ['O3', open, 5, 'right corner up corner left corner up'], ['out', 1, 9]);
    assert.throws(() => schematicGraph(circuit), overlap);
    const clear = schematicGraph({paths: paths.map(path =>
        Array.isArray(path) ? path : path.replace(/ corner (left|right) corner up/, ''))});
    assertConnections(clear);
    assert.equal(clear.board.boxes.filter(box => box.kind === 'cornerWire').length, 6);
    assert.ok(clear.nodes.every(({at, numberAt}) =>
        Math.hypot(at[0] - numberAt[0], at[1] - numberAt[1]) <= 90),
    'a shared baseline must yield when it would pull numbers away from their own dots');
});

test('opposed approaches on the same node meet along one straight wire', () => {
    const paths = ['4 right V1=V[1,2] 3 4', '4 left S1=Short', ['out']];
    const graph = schematicGraph({paths});
    assertConnections(graph);
    assert.deepEqual(graph.board.boxes.filter(box => box.node === 4).map(box => box.kind), ['wire']);
    assert.throws(() => schematicGraph({paths: [paths[0], '4 down S1=Short', ['out']]}),
        /Path line .*two approaches on wire 4 must meet along a straight line/);
});

test('unconstrained bent terminations stay local and annotations leave the geometry fixed', () => {
    const paths = [
        '1 right A=Tclin[1,2,3,4] 1 2 3 4',
        '3 right B=mclin[1,2,3,4] 3 5 6 7',
        '2 right corner up U=Open', '4 left corner down L=Short',
        '5 right corner up V=Load', '7 left corner down M=Open'
    ];
    const measure = graph => graph.board.boxes.filter(box => box.kind === 'cornerWire').map(box => {
        const corner = box.points[1];
        return graph.components.flatMap(part => part.ports.filter(port => port.node === box.node))
            .map(({at}) => Math.abs(at[0] - corner[0]) + Math.abs(at[1] - corner[1]));
    });
    for (const mirrored of [false, true]) {
        const arrangement = mirrored ? paths.map((path, index) => index < 2 ? path + ' mirror' :
            path.replace(/\b(up|down)\b/, direction => direction === 'up' ? 'down' : 'up')) : paths;
        const plain = schematicGraph({paths: [...arrangement, ['out']]});
        const decorated = schematicGraph({
            paths: arrangement.map(path => path.replace('B=mclin',
                'B=mclin(A very long caption that competes with the nearby circled node numbers)')).reverse().concat([['out']])
        }, {
            annotations: [
                {type: 'label', node: 2, label: 'Termination voltage'},
                {type: 'arrow', node: 3, toward: 'B.1', label: 'Interstage current'},
                {type: 'port', number: 1, node: 1, side: 'left'}
            ]
        });
        assertConnections(decorated);
        assert.deepEqual(measure(plain), Array.from({length: 4}, () => [40, 40]));
        assert.deepEqual(decorated.wires, plain.wires);
        assert.deepEqual(decorated.components.map(part => part.ports), plain.components.map(part => part.ports));
        assert.deepEqual(decorated.nodes, plain.nodes);
        assert.notDeepEqual(decorated.labels[1].at, plain.labels[1].at);
        assert.deepEqual(decorated.crossings, []);
    }
});

test('drawing objects and hinted networks share geometry, captions and node-number placement', () => {
    nP.global.fList = [1e9];
    const tee = nP.Tee(), resistor = nP.R(4821), open = nP.Open();
    const input = {
        paths: ['4 down corner right O1=Open', '2 right R1=R(4.821 kΩ) 3', '1 right T1=Tee[1,2,3] 4 1 2', ['out', 1, 3]]
    };
    const options = {
        annotations: [
            {type: 'port', number: 1, node: 1, side: 'left'},
            {type: 'port', number: 2, node: 3, side: 'right'}
        ]
    };
    const make = directions => nP.nodal(
        ['T1', tee, 4, 1, 2, 'T1.2 right'],
        ['R1', resistor, 2, 3, 'right'],
        ['O1', open, 4, directions],
        ['out', 1, 3]
    );
    const network = make('down corner right');
    const electrical = nP.nodal([tee, 4, 1, 2], [resistor, 2, 3], [open, 4], ['out', 1, 3]);
    const objectGraph = schematicGraph(input, options), hintedGraph = schematicGraph(network, options);
    assert.deepEqual(hintedGraph.components.map(part => part.ports), objectGraph.components.map(part => part.ports));
    assert.deepEqual(hintedGraph.wires, objectGraph.wires);
    assert.deepEqual(hintedGraph.externalPorts, objectGraph.externalPorts);
    const nodes = graph => Object.fromEntries(graph.nodes.map(node => [node.id, node]));
    const labels = graph => graph.labels.map(({text, lines, at}) => ({lines: lines ?? [text], at}));
    assert.deepEqual(nodes(hintedGraph), nodes(objectGraph));
    assert.deepEqual(labels(hintedGraph), labels(objectGraph));
    assert.deepEqual(labels(hintedGraph).find(label => label.lines[0] === 'R1').lines, ['R1', '4.82K']);
    const renamed = schematicGraph({...input, paths: input.paths.map(path => Array.isArray(path) ? path : path.replace('R1=', 'R8='))}, options);
    assert.deepEqual(nodes(renamed), nodes(objectGraph));
    assert.deepEqual(renamed.labels.find(label => label.lines?.[0] === 'R8').at,
        objectGraph.labels.find(label => label.lines?.[0] === 'R1').at);
    assert.match(schematicSvg(network), /<line x1=/);
    assert.deepEqual(network.spars, electrical.spars);
    assert.throws(() => make('down right'), /use "corner" between wire directions/);
    assert.throws(() => make('down corner up'), /perpendicular directions/);
    assert.throws(() => schematicGraph(make('right')), /wire 4 must leave T1.1 going down/);
});

test('comma-form paths share terminal geometry and port numbering with nodal hints', () => {
    nP.global.fList = [1e9];
    const tee = nP.Tee(), short = nP.Short();
    const network = nP.nodal(
        ['T1', tee, 10, 1, 2, 'T1.2 right mirror'],
        ['S1', short, 10, 'S1.1 up'],
        ['out', 2, 1]
    );
    const drawing = {paths: ['S1, Short 10, S1.1 up', 'T1, Tee 10 1 2, T1.2 right mirror', ['out', 2, 1]]};
    const actual = schematicGraph(drawing), expected = schematicGraph(network);
    assertConnections(actual);
    assert.deepEqual(actual.components.map(part => part.ports), expected.components.map(part => part.ports));
    assert.deepEqual(actual.wires, expected.wires);
    assert.deepEqual(actual.externalPorts, expected.externalPorts);
    assert.deepEqual(actual.externalPorts.map(({port, node, side}) => [port, node, side]),
        [[1, 2, 'right'], [2, 1, 'left']]);

});

test('named path nodes share placement, port order and annotations with nodal', () => {
    const r = nP.R(75);
    const out = ['out', 'input', 'RF out'];
    const paths = [
        'R1, R(75 ohm) input bias-1, R1.2 right corner down R2.1',
        'R2, R(75 ohm) bias-1 "RF out"', out
    ];
    const network = nP.nodal(['R1', r, 'input', 'bias-1', 'R1.2 right corner down R2.1'],
        ['R2', r, 'bias-1', 'RF out'], out);
    const options = {annotations: [{type: 'label', node: 'bias-1', label: 'Bias'}]};
    const drawn = schematicGraph({paths}, options), computed = schematicGraph(network, options);
    assertConnections(drawn);
    assert.deepEqual(drawn.wires, computed.wires);
    assert.deepEqual(drawn.externalPorts, computed.externalPorts);
    assert.deepEqual(drawn.annotations, computed.annotations);
    assert.deepEqual(drawn.nodes.map(node => node.id), ['input', 'bias-1', 'RF out']);
    assert.match(schematicSvg({paths}), />RF out</);
    const legacy = parseSchematicInput({paths: ['input right T1=Tee[1,2,3] bias input output', ['out']]});
    assert.deepEqual(legacy.parts[0].nodes, ['bias', 'input', 'output']);
});

test('numeric nodes stay distinct from quoted names and malformed node labels fail', () => {
    const paths = ['R1, R 2 "2"', ['out', 2, '2']];
    const graph = schematicGraph({paths});
    assert.deepEqual(graph.externalPorts.map(p => p.node), [2, '2']);
    assert.equal(graph.nodes.length, 2);
    assert.deepEqual(parseSchematicInput({paths: ['R1, R "a, b" "a(b)"', ['out']]}).parts[0].nodes, ['a, b', 'a(b)']);
    for (const token of ['9007199254740992', '1.5', '""', '"  "', '"bad']) {
        assert.throws(() => parseSchematicInput({paths: ['R1, R input ' + token, ['out']]}), /Path line 1/);
    }
    for (const label of ['', ' ', null, 1.5, Number.MAX_SAFE_INTEGER + 1, {}, false]) {
        assert.throws(() => parseSchematicInput({paths: [paths[0], ['out', label]]}), /Path line 2/);
    }
    assert.throws(() => parseSchematicInput({paths: ['R1, R a b', ['out', 'b', 'b']]}), /distinct/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R a b', ['out', 'A']]}), /unknown port node/);
});

test('an empty out row describes a portless drawing with named and numbered nodes', () => {
    const paths = ['R1, R(75 ohm) supply 0', 'V1, V(75 V) supply 0'];
    const input = {paths: [...paths, ['out']]};
    const graph = schematicGraph(input);
    assertConnections(graph);
    assert.deepEqual(graph.externalPorts, []);
    assert.throws(() => schematicGraph({paths}), /requires an "out" row/);
    assert.throws(() => schematicGraph({paths}, {annotations: [{type: 'port', node: 0, number: 1}]}),
        /requires an "out" row/);
    assert.doesNotMatch(schematicSvg(input), />Port \d/);
    assert.throws(() => parseSchematicInput({paths: [...input.paths, ['out']]}), /only one "out"/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R a b, R1.1 left port 1', ['out']]}),
        /unknown external port/);
});

test('out rows follow wire directions and validate terminal and port declarations', () => {
    const part = 'R1, R(50 ohm, 1%) 9 7, R1.1 down';
    const input = {paths: [part, ['out', 9, 7]]};
    const graph = schematicGraph(input);
    assert.deepEqual(graph.externalPorts.map(({port, node, side}) => [port, node, side]),
        [[1, 9, 'top'], [2, 7, 'bottom']]);
    assert.equal(parseSchematicInput(input).parts[0].caption, '50 ohm, 1%');
    assert.throws(() => parseSchematicInput({paths: [part, ['out', 0]]}), /unknown port node 0/);
    assert.throws(() => parseSchematicInput({paths: [part, ['out', 9, 9]]}), /nodes must be distinct/);
    assert.throws(() => parseSchematicInput({paths: [part, ['out', 9], ['out', 7]]}), /only one "out" row/);
    assert.throws(() => parseSchematicInput({paths: [part, ['out', '9']]}), /unknown port node 9/);
    assert.throws(() => schematicGraph({...input, annotations: [{type: 'port', number: 1, node: 9}]}),
        /move annotations to the second argument/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9, R1.1 right', ['out']]}), /requires 2 terminal nodes/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9 7, R2.1 right', ['out']]}), /its own component row/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9 7, R1.1 up right', ['out']]}), /use "corner"/);
});

test('one-corner series branches stay near the junction while honoring both alignment axes', () => {
    const paths = [
        '1 right R1=R 2',
        '2 right R2=R 3',
        '3 right corner down T1=Tee[1,2,3] 3 4 5',
        '4 right corner down R3=R 7',
        '7 down S1=Short',
        '5 left corner down C1=C 6',
        '6 down S2=Short',
        ['out'],
        'alignY R3.1 C1.1',
        'alignY S1.1 S2.1'
    ];
    const pin = (graph, id, port = 1) => graph.components.find(part => part.id === id).ports[port - 1].at;
    for (const [lines, direction] of [[paths, -1], [reversedComponents(paths.map(path => Array.isArray(path) ? path : path
        .replace('3 4 5', '3 4 5 mirror')
        .replace('4 right corner', '4 left corner')
        .replace('5 left corner', '5 right corner'))), 1]]) {
        const graph = schematicGraph({paths: lines});
        assertConnections(graph);
        assert.equal(pin(graph, 'C1')[0] - pin(graph, 'T1', 3)[0], direction * 40);
        assert.equal(pin(graph, 'C1')[1], pin(graph, 'R3')[1]);
        assert.equal(pin(graph, 'S2')[0], pin(graph, 'C1')[0]);
        assert.equal(pin(graph, 'S1')[1], pin(graph, 'S2')[1]);
        assert.equal(graph.board.boxes.filter(box => box.kind === 'cornerWire' && box.node === 5).length, 1);
    }
    const aligned = schematicGraph({paths: paths.concat('alignX R2.1 C1.1')});
    assert.equal(pin(aligned, 'C1')[0], pin(aligned, 'R2')[0]);
    assert.ok(pin(aligned, 'T1', 3)[0] - pin(aligned, 'C1')[0] > 40);
    const withObstacle = schematicGraph({paths: [
        '8 down R4=R 9', ...paths, 'alignX R2.1 R4.1', 'alignY T1.1 R4.1'
    ]});
    assertConnections(withObstacle);
    assert.equal(pin(withObstacle, 'T1', 3)[0] - pin(withObstacle, 'C1')[0], 40);
    assert.equal(pin(withObstacle, 'C1')[1], pin(withObstacle, 'R3')[1]);
    assert.ok(pin(withObstacle, 'R4')[0] < pin(withObstacle, 'C1')[0]);

    nP.global.fList = [1e9];
    const r = nP.R(50), c = nP.C(1e-12), tee = nP.Tee(), short = nP.Short();
    const network = nP.nodal(
        ['R1', r, 1, 2, 'right'],
        ['R2', r, 2, 3, 'right'],
        ['T1', tee, 3, 4, 5, 'T1.1 right corner down'],
        ['R3', r, 4, 7, 'right corner down'],
        ['S1', short, 7, 'down'],
        ['C1', c, 5, 6, 'left corner down'],
        ['S2', short, 6, 'down'],
        ['out', 1],
        ['R3.1', 'C1.1', 'alignY'],
        ['S1.1', 'S2.1', 'alignY']
    );
    const hinted = schematicGraph(network);
    assert.deepEqual(hinted.wires, schematicGraph({paths}).wires);
    const alignedPaths = paths.slice(0, -2).concat([
        ['R3.1', 'C1.1', 'alignY'],
        ['S1.1', 'S2.1', 'alignY']
    ]);
    assert.deepEqual(schematicGraph({paths: alignedPaths}), schematicGraph({paths}));
});

test('alignment rows in paths and nodal hints accept the same centers and terminals', () => {
    nP.global.fList = [1e9];
    const r = nP.R(50);
    const align = ['R1', 'R2.1', 'alignY'];
    const out = ['out', 1, 3];
    const network = nP.nodal(
        ['R1', r, 1, 2, 'R1.1 right'],
        ['R2', r, 2, 3, 'R2.1 right'],
        out,
        align
    );
    const paths = ['R1, R(50 Ω) 1 2, R1.1 right', 'R2, R(50 Ω) 2 3, R2.1 right', out, align];
    const object = schematicGraph({paths}), hinted = schematicGraph(network);
    assert.deepEqual(object.wires, hinted.wires);
    assert.deepEqual(object.externalPorts, hinted.externalPorts);
    assert.throws(() => parseSchematicInput({paths: paths.slice(0, -1).concat([['R1', 'alignX']])}),
        /Path line 4.*at least two/);
    assert.throws(() => parseSchematicInput({paths: paths.slice(0, -1).concat([['R1', 'Missing', 'alignX']])}),
        /Path line 4.*unknown component "Missing"/);
});

test('invalid declarations, references, annotations and geometric conflicts produce useful errors', () => {
    for (const [input, pattern] of [
        [{paths: ['1 right R1=Unknown 2', ['out']]}, /Path line 1.*unknown symbol/],
        [{paths: ['1 right R1=R 2', '2 right R1=R 3', ['out']]}, /Path line 2.*duplicate/],
        [{paths: ['1 right T1=Tee4[1,2,3,4] 1 2 3', ['out']]}, /Path line 1.*requires 4.*received 3/],
        [{paths: ['1 right T1=Tee[1,1,3] 1 2 3', ['out']]}, /distinct terminal/],
        [{paths: ['1 right R1=R 2', ['out'], 'alignY R1.1 Missing.1']}, /Path line 3.*unknown component terminal/],
        [{paths: ['1 right R1=R 2', ['out'], 'alignX R1.1 R1.2']}, /conflicting alignment/],
        [{paths: ['1 right R1=R 2'], annotations: []}, /move annotations to the second argument/]
    ]) assert.throws(() => schematicGraph(input), pattern);
    const drawing = {paths: ['1 right R1=R 2', ['out']]};
    assert.throws(() => schematicGraph(drawing, {annotations: [
        {type: 'arrow', node: 1, toward: 'missing', label: 'I'}
    ]}), /arrow target/);
    assert.throws(() => schematicGraph(drawing, {annotations: [
        {type: 'label', node: 9, label: 'V'}
    ]}), /unknown node/);
});

test('a multi-part DUT supports incoming and outgoing waves on each port wire', () => {
    const input = {paths: [
        'Rs, R 1 2, Rs.1 left corner down Vin.1',
        'A, R 2 5, A.1 left Rs.2',
        'B, R 5 3, B.1 left A.2',
        'RL, R 3 4, RL.1 up corner left B.2',
        'Vin, V 1 4, Vin.2 down corner right corner up RL.2',
        ['out']
    ]};
    const annotations = [{type: 'rectangle', around: ['A', 'B'], style: 'dotted'}];
    for (const [node, inside, outside] of [[2, 'A', 'Rs'], [3, 'B', 'RL']]) {
        for (const [label, toward] of [['I', inside], ['a', inside], ['b', outside]]) {
            annotations.push({type: 'arrow', node, label, toward, position: 'below'});
        }
    }
    const graph = schematicGraph(input, {annotations, boxClearance: 160});
    const [left, , right] = graph.annotations[0].bounds;
    for (const id of ['A', 'B']) {
        const part = graph.components.find(component => component.id === id);
        assert.ok(part.at[0] >= left && part.at[0] <= right);
    }
    for (const node of [2, 3]) {
        const arrows = graph.annotations.filter(item => item.node === node);
        assert.equal(new Set(arrows.map(item => item.start[1])).size, 3);
        for (const arrow of arrows) {
            assert.equal(arrow.start[1], arrow.end[1]);
            assert.equal(arrow.end[0] > arrow.start[0], (node === 2) !== (arrow.label === 'b'));
        }
    }
    assert.throws(() => schematicGraph(input, {annotations: [{type: 'rectangle', around: ['A', 'C']}]}),
        /unknown enclosing component/);
});

test('opposing rails balance component leads on either axis with or without alignment', () => {
    for (const axis of [0, 1]) for (const aligned of [false, true]) {
        const [left, right, up, down] = axis ? ['left', 'right', 'up', 'down'] : ['up', 'down', 'left', 'right'];
        const paths = [
            `Feed, R 11 12, Feed.1 ${left} corner ${down} Source.1`,
            `Series, R 12 13, Series.1 ${left} Feed.2`,
            `Load, R 13 14, Load.1 ${up} corner ${left} Series.2`,
            `Source, V 11 14, Source.2 ${down} corner ${right} corner ${up} Load.2`,
            ['out']
        ];
        const rows = aligned ? [...reversedComponents(paths), ['Source', 'Load', axis ? 'alignY' : 'alignX']] : paths;
        const graph = schematicGraph({paths: rows}, {boxClearance: 160});
        assertConnections(graph);
        const rails = graph.wires.flatMap(wire => wire.points.map(point => point[axis]));
        const low = Math.min(...rails), high = Math.max(...rails);
        for (const id of ['Source', 'Load']) {
            const part = graph.components.find(component => component.id === id);
            const [start, end] = part.ports.map(port => port.at[axis]).sort((a, b) => a - b);
            assert.equal(start - low, high - end);
            assert.ok(start - low >= 40);
        }
    }
});

test('stacked arrows stay between the signal and return wires on compact two-ports', () => {
    const paths = [
        'Load, R(50) 12 14, Load.1 up corner right Device.1',
        'Device, R(75) 12 13, Device.2 right SourceR.2',
        'SourceR, R(50) 11 13, SourceR.1 right corner down Supply.1',
        'Supply, V(1 V) 11 14, Supply.2 down corner left corner up Load.2',
        ['out']
    ];
    const annotations = [{type: 'rectangle', around: 'Device', extendTo: {node: 14, segment: 'bottom'}}];
    for (const [node, outside] of [[12, 'Load'], [13, 'SourceR']]) {
        for (const [label, toward] of [['I', 'Device'], ['a=0', 'Device'], ['b', outside]]) {
            annotations.push({type: 'arrow', node, toward, label, position: 'below'});
        }
    }
    for (const rows of [paths, reversedComponents(paths)]) {
        const graph = schematicGraph({paths: rows}, {annotations, boxClearance: 80});
        const bottom = Math.max(...graph.wires.filter(wire => wire.node === 14).flatMap(wire => wire.points.map(p => p[1])));
        for (const node of [12, 13]) {
            const arrows = graph.annotations.filter(item => item.node === node);
            assert.equal(arrows.length, 3);
            assert.equal(new Set(arrows.map(item => item.labelAt[0])).size, 1);
            assert.ok(arrows.every(item => item.bounds[3] < bottom));
        }
    }
});

test('flat nodal rows and path lines share placement and wiring from the first preview', () => {
    const r = nP.R(75);
    const chain = [['R3', 32, 5], ['R1', 8, 17], ['R2', 17, 32]];
    const branch = [['R1', 8, 17], ['R2', 17, 32], ['R3', 17, 32], ['R4', 32, 5]];
    const loop = [['R1', 8, 17], ['R2', 17, 5], ['R3', 5, 8]];
    const closed = [['R1', 8, 17], ['R2', 17, 8]];
    for (const [rows, route] of [[chain], [chain, 'R1.2 right R2.1'],
        [chain, 'R1.2 right corner down R2.1'], [branch], [loop], [closed]]) {
        const out = rows === closed ? ['out'] : ['out', 8, 5];
        const sentences = id => route && id === 'R1' ? [route] : [];
        const network = nP.nodal(...rows.map(([id, a, b]) => [id, r, a, b, ...sentences(id)]), out);
        const paths = rows.map(([id, a, b]) => [id, 'R(75 ohm) ' + a + ' ' + b, ...sentences(id)].join(', '));
        const before = JSON.stringify(network.spars);
        for (const boxClearance of [0, 80, 180]) {
            const options = {boxClearance, showBox: true};
            const drawn = schematicGraph({paths: [...paths, out]}, options);
            const computed = schematicGraph(network, options);
            for (const graph of [drawn, computed]) {
                assert.equal(graph.board.interpreter, 'paths');
                assert.equal(graph.unresolvedRoutes, undefined);
                assertConnections(graph);
            }
            assert.deepEqual(drawn.wires, computed.wires);
            assert.deepEqual(drawn.externalPorts, computed.externalPorts);
            assert.deepEqual(drawn.components.map(p => p.ports), computed.components.map(p => p.ports));
        }
        assert.equal(JSON.stringify(network.spars), before);
    }
});

test('unfinished sentences keep the same wire geometry in paths and nodal drawings', () => {
    nP.global.fList = [1e9];
    const r = nP.R(15);
    const turn = 'R1.2 right corner down';
    const draw = sentence => {
        const paths = ['R1, R 1 mid, ' + sentence, 'R2, R mid 3', ['out', 1, 3]];
        const network = nP.nodal(['R1', r, 1, 'mid', sentence], ['R2', r, 'mid', 3], ['out', 1, 3]);
        const graph = schematicGraph({paths});
        assert.deepEqual(schematicGraph(network).wires, graph.wires);
        assertConnections(graph);
        return graph.wires.filter(wire => wire.node === 'mid');
    };
    assert.ok(draw('').every(wire => !wire.provisional));
    const complete = draw(turn + ' R2.1');
    assert.deepEqual(draw(turn), complete);
    assert.deepEqual(draw('R1.2 right'), draw('R1.2 right R2.1'));
    for (const sentence of ['R1.2', 'R1.2 right corner', 'R1.2 right corner dow', turn + ' R2.']) {
        const wires = draw(sentence);
        assert.ok(wires.length && wires.every(wire => wire.provisional));
        if (sentence.endsWith('R2.')) assert.deepEqual(wires.map(w => w.points), complete.map(w => w.points));
    }
    assert.throws(() => draw(turn + ' R2.2'), /same node/);
    assert.throws(() => draw(turn + ' RX.1'), /RX/);
});

test('a missing destination never selects a rail on a shared node', () => {
    const paths = ['R1, R 1 2, R1.2 right', 'R2, R 2 3', 'R3, R 2 4', ['out', 1, 3, 4]];
    const parsed = parseSchematicInput({paths});
    assert.equal(parsed.junctionPlans.size, 0);
    assert.equal(parsed.fromTo.size, 0);
    const graph = schematicGraph({paths});
    assert.ok(graph.wires.some(w => w.node === 2 && w.provisional));
    assert.ok(graph.wires.every(w => w.node === 2 || !w.provisional));
});

test('a partial lead counts the port and leaves a completed reverse route intact', () => {
    const paths = ['R1, R 1 2, R1.1 left port, R1.2 right corner', 'R2, R 2 3, R2.1 left R1.2', ['out', 1, 3]];
    const graph = schematicGraph({paths});
    assert.ok(graph.wires.some(w => w.node === 1 && w.provisional));
    assert.ok(graph.wires.every(w => w.node === 1 || !w.provisional));
    assertConnections(graph);
});

test('paths require components, out, crossovers, alignments and operations in order', () => {
    const a = 'R1, R 1 2', b = 'R2, R 2 3', out = ['out', 1, 3];
    const align = ['R1', 'R2', 'alignY'], cross = [1, 2, 'cross'];
    const parse = (...paths) => parseSchematicInput({paths});
    assert.throws(() => parse(a, out, b), /components before/);
    assert.throws(() => parse(a, b, align, out), /alignments after/);
    assert.throws(() => parse(a, b, 'alignY R1.1 R2.1', out), /alignments after/);
    assert.throws(() => parse(a, b, cross, out), /crossovers after/);
    assert.throws(() => parse(a, b, out, align, cross), /before alignments/);
    assert.doesNotThrow(() => parse(a, b, out, cross, align));
});

test('closed networks and paths can route to a measurement port without changing analysis', () => {
    nP.global.fList = [1e9];
    const r = nP.R(75), route = 'R1.1 left port 1';
    const input = {paths: ['R1, R(75 ohm) 1 2, ' + route, 'R2, R(75 ohm) 2 1', ['out']]};
    const network = nP.nodal(['R1', r, 1, 2, route], ['R2', r, 2, 1], ['out']);
    const before = JSON.stringify(network);
    const options = {annotations: [{type: 'port', number: 1, node: 1, reference: 2}]};
    const actual = schematicGraph(network, options);
    const expected = schematicGraph(input, options);
    assert.deepEqual(actual.externalPorts, expected.externalPorts);
    assert.equal(actual.externalPorts[0].reference, 2);
    assert.deepEqual(actual.wires, expected.wires);
    assert.equal(JSON.stringify(network), before);
    assert.throws(() => schematicGraph(network), /unknown external port/);
});
