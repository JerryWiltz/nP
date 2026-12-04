// Modified: 2026-12-03
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {schematicGraph, schematicSvg, schematicTopology} from '../src/np-chart/src/schematic';
import {parseSchematicInput} from '../src/np-chart/src/schematicInputParser';
import {captionBounds, PORT_DOT_RADIUS} from '../src/np-chart/src/schematicCaptions';

function authoringCases() {
    const cases = [];
    const code = readFileSync(new URL('../dev/schematicAuthoring.html', import.meta.url), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(code, {nP: {schematic(input, options) { cases.push({input, name: options.mount}); return {}; }}});
    return cases;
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

for (const {input, name} of authoringCases()) {
    test(`authored drawing ${name} has connected, grid-aligned wires and safe SVG`, () => {
        const before = JSON.stringify(input), graph = schematicGraph(input), svg = schematicSvg(input);
        assert.equal(graph.kind, 'schematic-input');
        assertConnections(graph);
        assert.equal(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('parsererror').length, 0);
        assert.doesNotMatch(svg, /<(?:script|image|foreignObject)\b|\bon\w+\s*=|\b(?:href|src)\s*=/i);
        assert.equal(JSON.stringify(input), before);
    });
}

test('Figure 1 preserves polarity, matching component heights, two inward arrows and return-node references', () => {
    const {input} = authoringCases()[0], graph = schematicGraph(input);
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

test('related annotations keep shared baselines while clearing an asymmetric enclosure', () => {
    const {input} = authoringCases()[0];
    const graph = schematicGraph(input);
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
    const input = {paths: ['1 down A=R 2', '2 down B=R 3'], annotations: [
        {type: 'label', node: 1, label: 'First voltage', position: 'right'},
        {type: 'label', node: 2, label: 'V', position: 'right'},
        {type: 'arrow', node: 1, toward: 'A', label: 'Current A', position: 'left'},
        {type: 'arrow', node: 2, toward: 'B', label: 'I', position: 'left'},
        {type: 'port', number: 1, node: 1, side: 'top'},
        {type: 'port', number: 2, node: 3, side: 'bottom'}
    ]};
    const graph = schematicGraph(input);
    assertConnections(graph);
    const labels = graph.annotations.filter(item => item.type === 'label');
    const arrows = graph.annotations.filter(item => item.type === 'arrow');
    assert.equal(labels[0].at[0], labels[1].at[0]);
    assert.equal(arrows[0].start[0], arrows[1].start[0]);
    assert.equal(graph.labels.find(label => label.text === 'Port 1').at[0], graph.labels.find(label => label.text === 'Port 2').at[0]);
    assert.ok(graph.nodes.every(node => node.numberAt[0] === graph.nodes[0].numberAt[0]));
    assert.equal(schematicSvg({...input, annotations: [...input.annotations].reverse()}).includes('<svg'), true);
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
    const connectionsByNode = circuit => schematicTopology(circuit).connections.sort((a, b) => a.node - b.node);
    assert.deepEqual(connectionsByNode(input), connectionsByNode(network));
    assert.deepEqual(network.spars, bare.spars);
    assertConnections(graph);
});

test('from-to wires accept a reversed duplicate and flag omissions or conflicts', () => {
    const paths = ['R1, R 1 2, R1.2 right corner down R2.1', 'R2, R 2 3', ['out', 1, 3]];
    const original = schematicGraph({paths});
    const duplicate = 'R2, R 2 3, R2.1 up corner left R1.2';
    assert.deepEqual(schematicGraph({paths: [duplicate, paths[0], paths[2]]}), original);
    assert.throws(() => schematicGraph({paths: [paths[0], duplicate.replace('up corner left', 'left'), paths[2]]}),
        /conflicting routes for node 2.*R1.2 right corner down R2.1.*R2.1 left R1.2/);
    assert.throws(() => schematicGraph({paths: ['R1, R 1 2', paths[1], paths[2]]}),
        /missing route for node 2 between R1.2 and R2.1/);
    assert.throws(() => schematicGraph({paths: [paths[0].replace('R2.1', 'R2.2'), paths[1], paths[2]]}),
        /same node/);
    assert.throws(() => schematicGraph({paths: [paths[0], 'R2, R 2 3, R1.2 right R2.1', paths[2]]}),
        /start at a terminal on its own component row/);
    nP.global.fList = [1e9];
    const r = nP.R(50);
    const network = nP.nodal(['R1', r, 'in', 'join', 'R1.1 left port 1'], ['R2', r, 'join', 'out'], ['out', 'in', 'out']);
    assert.throws(() => schematicGraph(network), /missing route for node join between R1.2 and R2.1/);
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
    assert.throws(() => schematicGraph({paths: [`R1, R 1 2, ${routes}, R1.2 down port 2`, ['out', 1, 2]]}),
        /R1.2 to face down/);
});

test('from-to paths can end a drawn wire without a port or termination symbol', () => {
    const row = 'R1, R 1 2, R1.1 left open, R1.2 right corner down open';
    const graph = schematicGraph({paths: [row]});
    assert.deepEqual(graph.externalPorts, []);
    assert.deepEqual(graph.components.map(part => part.id), ['R1']);
    assert.deepEqual(graph.board.boxes.filter(box => box.kind === 'cornerWire').map(box => box.node), [2]);
    assert.throws(() => schematicGraph({paths: ['R1, R 1 2, R1.1 left open']}),
        /missing route for node 2 from R1.2 to its open end/);
    assert.throws(() => schematicGraph({paths: [row, ['out', 1]]}), /ends on a declared port/);
});

test('from-to routing rejects a wire endpoint touching another net', () => {
    const input = {paths: [
        'CL1, Coupler180 1 2 4 5, CL1.2 right R1.1',
        'R1, R 2 3',
        'R2, R 6 7, R2.1 up open, R2.2 down open',
        ['out', 1, 3, 4, 5],
        ['R1.1', 'R2.1', 'alignX'],
        ['CL1.3', 'R2.1', 'alignY']
    ]};
    assert.throws(() => schematicGraph(input), /wire 6 touches wire 2 at an endpoint/);
});

test('cross rows set the overpassing wire in both forms without changing the routes or analysis', () => {
    const source = readFileSync(new URL('../engineeringTest/shapesTest/parallelComposition.html', import.meta.url), 'utf8')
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
    assert.throws(() => schematicGraph({paths: [...reverse.paths, [36, 21, 'cross']]}), /duplicates an existing crossover/);
    const centeredPaths = wilkinsonLayers.paths.map(row => row[0] === 'R3.1' ? ['R3.1', 'R2.2', 'alignY'] : row);
    const centered = schematicGraph({paths: centeredPaths.filter(row => row.at(-1) !== 'cross')});
    const cleared = schematicGraph({paths: centeredPaths});
    assert.deepEqual(centered.nodes.find(node => node.id === 36).at, centered.crossings[0]);
    assert.notDeepEqual(cleared.nodes.find(node => node.id === 36).at, cleared.crossings[0]);
    const labeled = run(source.replace(/\b(21|36)\b/g, label => label === '21' ? "'center'" : "'lower'").split('    var wilkinsonLayers')[0] +
        'var wilkinsonLayers;');
    assert.deepEqual(schematicGraph(labeled.wilkinson).crossovers, [{at, underNode: 'lower', overNode: 'center', vertical: false}]);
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
    const {input} = authoringCases()[0];
    const reordered = {...input, paths: [...input.paths].reverse()};
    assert.equal(schematicSvg(reordered), schematicSvg(input));
});

test('exchanging coupled-line terminal assignments changes which line carries each node', () => {
    const normal = schematicGraph(authoringCases()[3].input), exchanged = schematicGraph(authoringCases()[4].input);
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
        '2 right L1=Tlin 3', '5 down L2=Tlin 7', '6 down L3=Tlin 8', '10 right L4=Tlin 11'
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
        '3 right corner down R6=R 4', '4 down corner left R7=R 5', '5 left R3=R 6', '2 down R2=R 5'
    ]});
    assertConnections(graph);
    assert.equal(graph.nodes.length, 6);
    assert.deepEqual(graph.junctions.map(junction => junction.node).sort(), [2, 5]);
});

test('captions are literal text, not evaluated JavaScript, and are XML escaped', () => {
    const input = {paths: ['1 right R1=R(<script>alert(1)</script>) 2']};
    assert.match(schematicSvg(input), /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.equal(parseSchematicInput(input).parts[0].caption, '<script>alert(1)</script>');
});

test('long paths and optional terminal-targeted arrows use the same parser and layout', () => {
    const graph = schematicGraph({paths: ['1 right R1=R 2 R2=R 3'], annotations: [
        {type: 'arrow', node: 2, toward: 'R2.1', label: 'I', position: 'below'}
    ]});
    assertConnections(graph);
    assert.equal(graph.components.length, 2);
    assert.ok(graph.annotations[0].end[0] > graph.annotations[0].start[0]);
});

test('open paths require neither sources, frequency rows nor implicit closure', () => {
    const frequencies = nP.global.fList; nP.global.fList = [];
    try {
        const graph = schematicGraph({paths: ['45 right R1=R 37', '37 right R2=R 1'], annotations: [
            {type: 'port', number: 1, node: 45, side: 'left'}, {type: 'port', number: 2, node: 1, side: 'right'}
        ]});
        assert.equal(graph.components.length, 2);
        assert.deepEqual(graph.externalPorts.map(port => [port.port, port.node]), [[1, 45], [2, 1]]);
        assert.equal(schematicTopology({paths: ['1 right R1=R 2']}).parts.length, 1);
    } finally { nP.global.fList = frequencies; }
});

test('explicit corner statements produce straight wires and exactly the written turns', () => {
    const input = {paths: [
        '11 right corner down corner right R1=R 6',
        '6 right C1=C 9'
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
    assert.equal(schematicSvg({...input, paths: input.paths.slice().reverse()}), schematicSvg(input));
    const renamed = {...input, paths: ['51 right corner down corner right A=R 46', '46 right B=C 49']};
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
        assert.throws(() => schematicGraph({paths: [`1 ${approach} R1=R 2`]}),
            error => /Path line 1/.test(error.message) && message.test(error.message));
    }
    const paths = ['1 up C1=C 2', '2 right R1=R 3'];
    assert.throws(() => schematicGraph({paths}),
        /Path line 2.*wire 2 must leave C1.2 going up and enter R1.1 going right/);
    const explicit = schematicGraph({paths: [paths[0], '2 up corner right R1=R 3']});
    assertConnections(explicit);
    assert.equal(explicit.board.boxes.filter(box => box.node === 2 && box.kind === 'cornerWire').length, 1);
    assert.throws(() => schematicGraph({routing: 'explicit', paths}), /unknown drawing-input property/);

    assert.throws(() => schematicGraph({paths: [
        '11 left corner up corner left corner down corner right R1=R 6'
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
        '10 left corner down O6=Open'
    ];
    assert.throws(() => schematicGraph({paths}), overlap);
    assert.throws(() => schematicGraph({paths: paths.slice().reverse()}), overlap);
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
        path.replace(/ corner (left|right) corner up/, ''))});
    assertConnections(clear);
    assert.equal(clear.board.boxes.filter(box => box.kind === 'cornerWire').length, 6);
    assert.ok(clear.nodes.every(({at, numberAt}) =>
        Math.hypot(at[0] - numberAt[0], at[1] - numberAt[1]) <= 90),
    'a shared baseline must yield when it would pull numbers away from their own dots');
});

test('opposed approaches on the same node meet along one straight wire', () => {
    const paths = ['4 right V1=V[1,2] 3 4', '4 left S1=Short'];
    const graph = schematicGraph({paths});
    assertConnections(graph);
    assert.deepEqual(graph.board.boxes.filter(box => box.node === 4).map(box => box.kind), ['wire']);
    assert.throws(() => schematicGraph({paths: [paths[0], '4 down S1=Short']}),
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
        const plain = schematicGraph({paths: arrangement});
        const decorated = schematicGraph({
            paths: arrangement.map(path => path.replace('B=mclin',
                'B=mclin(A very long caption that competes with the nearby circled node numbers)')).reverse(),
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
        paths: ['4 down corner right O1=Open', '2 right R1=R(4.821 kΩ) 3', '1 right T1=Tee[1,2,3] 4 1 2'],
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
    const objectGraph = schematicGraph(input), hintedGraph = schematicGraph(network);
    assert.deepEqual(hintedGraph.components.map(part => part.ports), objectGraph.components.map(part => part.ports));
    assert.deepEqual(hintedGraph.wires, objectGraph.wires);
    assert.deepEqual(hintedGraph.externalPorts, objectGraph.externalPorts);
    const nodes = graph => Object.fromEntries(graph.nodes.map(node => [node.id, node]));
    const labels = graph => graph.labels.map(({text, lines, at}) => ({lines: lines ?? [text], at}));
    assert.deepEqual(nodes(hintedGraph), nodes(objectGraph));
    assert.deepEqual(labels(hintedGraph), labels(objectGraph));
    assert.deepEqual(labels(hintedGraph).find(label => label.lines[0] === 'R1').lines, ['R1', '4.82K']);
    const renamed = schematicGraph({...input, paths: input.paths.map(path => path.replace('R1=', 'R8='))});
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
    assert.throws(() => parseSchematicInput({paths: [part, ['out', '9']]}), /integer node numbers/);
    assert.throws(() => parseSchematicInput({...input, annotations: [{type: 'port', number: 1, node: 9}]}),
        /use either an "out" row or port annotations/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9, R1.1 right']}), /requires 2 terminal nodes/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9 7, R2.1 right']}), /its own component row/);
    assert.throws(() => parseSchematicInput({paths: ['R1, R 9 7, R1.1 up right']}), /use "corner"/);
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
        'alignY R3.1 C1.1',
        'alignY S1.1 S2.1'
    ];
    const pin = (graph, id, port = 1) => graph.components.find(part => part.id === id).ports[port - 1].at;
    for (const [lines, direction] of [[paths, -1], [paths.map(path => path
        .replace('3 4 5', '3 4 5 mirror')
        .replace('4 right corner', '4 left corner')
        .replace('5 left corner', '5 right corner')).reverse(), 1]]) {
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
    const withObstacle = schematicGraph({paths: paths.concat(
        '8 down R4=R 9', 'alignX R2.1 R4.1', 'alignY T1.1 R4.1'
    )});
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
        [{paths: ['1 right R1=Unknown 2']}, /Path line 1.*unknown symbol/],
        [{paths: ['1 right R1=R 2', '2 right R1=R 3']}, /Path line 2.*duplicate/],
        [{paths: ['1 right T1=Tee4[1,2,3,4] 1 2 3']}, /Path line 1.*requires 4.*received 3/],
        [{paths: ['1 right T1=Tee[1,1,3] 1 2 3']}, /distinct terminal/],
        [{paths: ['1 right R1=R 2', 'alignY R1.1 Missing.1']}, /Path line 2.*unknown component terminal/],
        [{paths: ['1 right R1=R 2', 'alignX R1.1 R1.2']}, /conflicting alignment/],
        [{paths: ['1 right R1=R 2'], annotations: [{type: 'arrow', node: 1, toward: 'missing', label: 'I'}]}, /arrow target/],
        [{paths: ['1 right R1=R 2'], annotations: [{type: 'label', node: 9, label: 'V'}]}, /unknown node/]
    ]) assert.throws(() => schematicGraph(input), pattern);
});
