// Modified: 2026-12-21
import test from 'node:test';
import {componentNodes} from './fixtures/schematic-connectivity';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic.js';
import {schematicSymbols} from '../src/np-chart/src/schematicSymbols.js';
import {nodalBlockSymbol} from '../src/np-chart/src/nodalBlockSymbol.js';

test('hiding schematic captions and node numbers retains ports and dots', () => {
    const path = {paths: ['R1, R(15 Ω) 1 2, R1.2 right port 2', ['out', 1, 2]]};
    for (const circuit of [path, nP.cascade(nP.R(15), nP.R(25))]) {
        const dots = {ports: true, nodes: true, terminals: true};
        const defaults = schematicSvg(circuit, {dots});
        assert.match(defaults, />1<\/text>/);
        assert.match(defaults, />Port 1<\/text>/);
        assert.match(schematicSvg(circuit, {dots, showNodeNumbers: false}), />Port 1<\/text>/);
        assert.match(schematicSvg(circuit, {dots, showLabels: false}), />1<\/text>/);
        const options = {dots, showNodeNumbers: false, showLabels: false};
        const hidden = schematicSvg(circuit, options);
        const text = new DOMParser().parseFromString(hidden, 'image/svg+xml').getElementsByTagName('text');
        assert.deepEqual(Array.from(text, label => label.textContent), ['Port 1', 'Port 2']);
        assert.deepEqual(hidden.match(/data-schematic-dot="[^"]+"/g), defaults.match(/data-schematic-dot="[^"]+"/g));
        assert.deepEqual(schematicGraph(circuit, options), schematicGraph(circuit));
    }
});

test('completed multiport nodal circuits render as blocks inside another circuit', () => {
    nP.global.fList = [2e9];
    for (const [portCount, part] of [[3, nP.Tee()], [4, nP.Tee4()], [5, nP.Tee5()]]) {
        const nodes = Array.from({length: portCount}, (_, index) => index + 1);
        const inner = nP.nodal([part, ...nodes], ['out', ...nodes]);
        const outer = nP.nodal([inner, ...nodes], ['out', ...nodes]);
        const graph = schematicGraph(outer);
        const svg = schematicSvg(outer);

        assert.equal(graph.components.length, 1);
        assert.equal(graph.components[0].symbol, 'nodal');
        assert.equal(graph.components[0].ports.length, nodes.length);
        assert.match(svg, />nodal<\/text>/);
        assert.equal(new DOMParser().parseFromString(svg, 'image/svg+xml')
            .getElementsByTagName('parsererror').length, 0);
        assert.equal(inner._schematic.kind, 'nodal');
    }
});

test('a cascade terminates its last wire at the one-port symbol in detail and block views', () => {
    nP.global.fList = [2e9];
    const line = nP.R(75), bend = nP.mbend(), short = nP.Short();
    const customLoad = nP.nodal([line, 7, 9], [short, 9], ['out', 7]);
    const wrapped = nP.cascade(customLoad);
    assert.deepEqual(schematicGraph(wrapped), schematicGraph(customLoad));
    for (const termination of [short, nP.Open(), nP.Load(), customLoad, wrapped, nP.cascade(line, short)]) {
        const chain = nP.cascade(line, bend, termination);
        const visible = schematicGraph(chain);
        assert.equal(visible.components.length, 3);
        assert.equal(visible.components.at(-1).ports.length, 1);
        if (termination._schematic.kind === 'cascade') assert.equal(visible.components.at(-1).symbol, 'cascade');
        for (const view of ['detail', 'blocks']) {
            const graph = schematicGraph(chain, {view});
            const last = graph.components.at(-1);
            assert.equal(graph.externalPorts.length, 1);
            assert.equal(last.ports.length, 1);
            if (termination === customLoad || termination === wrapped) assert.equal(last.symbol, 'nodal');
            assert.ok(graph.wires.some(wire => wire.node === last.ports[0].node &&
                wire.points.some(point => point.every((value, axis) => value === last.ports[0].at[axis]))));
            assert.doesNotMatch(schematicSvg(chain, {view}), />Port 2</);
        }
    }
});

test('a nodal block can keep four numbered terminals on four different sides', () => {
    const symbol = nodalBlockSymbol(4, ['left', 'top', 'right', 'bottom']);
    assert.equal(symbol.ports.length, 4);
    assert.equal(new Set(symbol.ports.map(point => point.join(','))).size, 4);
    assert.ok(symbol.ports.every(point => point.every(value => value % 10 === 0)));
    assert.deepEqual(symbol.ports, [[80, 100], [140, 40], [200, 100], [140, 160]]);
    assert.match(symbol.geometry, />nodal<\/text>/);
});

test('a cascaded resistor pair and right bend retains its parts and renders one SVG', () => {
    nP.global.fList = [2e9];
    const r1 = nP.R(25);
    const r2 = nP.R(5670);
    const bend = nP.mbend();
    const circuit = r1.cas(r2).cas(bend);

    assert.equal(circuit._schematic.kind, 'cascade');
    assert.equal(circuit._schematic.left.kind, 'cascade');
    const svg = schematicSvg(circuit);
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const text = Array.from(document.getElementsByTagName('text'), element => element.textContent);

    assert.equal(document.documentElement.tagName, 'svg');
    assert.equal(document.getElementsByTagName('parsererror').length, 0);
    const caption = Array.from(document.getElementsByTagName('text'))
        .find(element => element.getAttribute('aria-label') === 'R2 = 5.67 kΩ');
    assert.equal(caption.getAttribute('text-anchor'), 'middle');
    const [designator, value] = Array.from(caption.getElementsByTagName('tspan'));
    assert.equal(designator.textContent, 'R2');
    assert.equal(value.textContent, '5.67K');
    assert.equal(designator.getAttribute('x'), value.getAttribute('x'));
    assert.ok(Number(designator.getAttribute('y')) < Number(value.getAttribute('y')));
    assert.ok(text.includes('MB1'));
    assert.ok(text.includes('Port 1'));
    assert.ok(text.includes('Port 2'));
    assert.equal(document.getElementsByTagName('rect').length, 1);
    const graph = schematicGraph(circuit);
    assertCascadeWires(graph, svg);
    assert.equal(graph.kind, 'rf-cascade');
    assert.ok(graph.viewBox.every(value => value % 10 === 0));
    assert.ok(graph.viewBox[2] > 0 && graph.viewBox[3] > 0);
    assert.deepEqual(graph.components.map(component => component.id), ['R1', 'R2', 'MB1']);
    assert.equal(graph.components[2].ports[1].node, 4);
    assert.deepEqual(graph.connections, [
        {node: 2, from: {component: 'R1', port: 2}, to: {component: 'R2', port: 1}},
        {node: 3, from: {component: 'R2', port: 2}, to: {component: 'MB1', port: 1}}
    ]);
    assert.deepEqual(graph.externalPorts.map(port => port.node), [1, 4]);
    assert.equal(graph.construction.left.kind, 'cascade');
    assert.equal(graph.construction.right.id, 'MB1');

    assert.deepEqual(graph.components.map(part => part.value), [25, 5670, null]);
    assert.deepEqual(componentNodes(graph), [['R1', 1, 2], ['R2', 2, 3], ['MB1', 3, 4]]);
    assert.deepEqual(JSON.parse(JSON.stringify(graph)), graph);
});

test('the bundled paths match their canonical RF symbols', () => {
    const cascade = readFileSync(new URL('../schematics/symbols/cascade.svg', import.meta.url), 'utf8');
    const resistor = readFileSync(new URL('../schematics/symbols/resistor.svg', import.meta.url), 'utf8');
    const bend = readFileSync(new URL('../schematics/symbols/microstrip-right-bend.svg', import.meta.url), 'utf8');
    const leftBend = readFileSync(new URL('../schematics/symbols/microstrip-left-bend.svg', import.meta.url), 'utf8');
    const tee = readFileSync(new URL('../schematics/symbols/tee.svg', import.meta.url), 'utf8');
    const line = readFileSync(new URL('../schematics/symbols/transmission-line.svg', import.meta.url), 'utf8');
    assert.ok(cascade.includes('M80 80 H100 M180 80 H200'));
    assert.ok(cascade.includes('<rect x="100" y="60" width="80" height="40"/>'));
    assert.ok(cascade.includes('>cascade</text>'));
    assert.ok(resistor.includes(schematicSymbols.resistor.geometry));
    assert.ok(bend.includes('M40 67 H53 V80 H67 V60 L60 53 H40 Z'));
    assert.ok(bend.includes('M0 60 H20 M60 100 V120'));
    assert.ok(leftBend.includes('M40 53 H53 V40 H67 V60 L60 67 H40 Z'));
    assert.ok(leftBend.includes('M0 60 H20 M60 0 V20'));
    assert.ok(tee.includes(schematicSymbols.tee.geometry));
    assert.ok(line.includes('<path d="M80 90 H100 M180 90 H200"/>'));
});

test('two uses of a completed cascade render as separate two-port blocks', () => {
    nP.global.fList = [2e9];
    const r1 = nP.R(25);
    const circuit = r1.cas(nP.R(50)).cas(nP.mbend({turn: 'left'})).cas(r1);
    const detailedSvg = schematicSvg(circuit);
    const doubled = circuit.cas(circuit);
    const options = {view: 'blocks'};
    const graph = schematicGraph(doubled, options);
    assert.deepEqual(schematicGraph(doubled), graph);
    const svg = schematicSvg(doubled, options);

    assert.deepEqual(graph.components.map(component => component.id), ['CAS1', 'CAS2']);
    assert.deepEqual(graph.components.map(component => component.symbol), ['cascade', 'cascade']);
    assert.deepEqual(graph.components.map(component => component.rotation), [0, 0]);
    assertCascadeWires(graph, svg);
    assert.deepEqual(graph.construction, {
        kind: 'cascade', left: {kind: 'component', id: 'CAS1'},
        right: {kind: 'component', id: 'CAS2'}
    });
    assert.deepEqual(componentNodes(graph), [['CAS1', 1, 2], ['CAS2', 2, 3]]);
    assert.deepEqual(graph.externalPorts.map(port => port.node), [1, 3]);
    assert.equal((svg.match(/>cascade<\/text>/g) || []).length, 2);
    assert.equal(schematicSvg(circuit), detailedSvg);
    assert.throws(() => schematicSvg(doubled, {view: 'nodal'}), /view must be/);
});

test('a bend between reused cascade blocks rotates the second block', () => {
    nP.global.fList = [2e9];
    const r1 = nP.R(25);
    const block = r1.cas(nP.R(50)).cas(nP.mbend({turn: 'left'})).cas(r1);
    const circuit = block.cas(nP.mbend({turn: 'left'})).cas(block);
    const graph = schematicGraph(circuit, {view: 'blocks'});
    assert.deepEqual(graph.components.map(component => component.symbol),
        ['cascade', 'microstrip-left-bend', 'cascade']);
    assert.deepEqual(graph.components.map(component => component.rotation), [0, 0, 270]);
    assertCascadeWires(graph, schematicSvg(circuit, {view: 'blocks'}));
});

test('a left bend turns the drawing upward without changing the RF model', () => {
    nP.global.fList = [2e9];
    const right = nP.mbend();
    const left = nP.mbend({turn: 'left'});
    assert.deepEqual(left.spars, right.spars);
    assert.equal(left.microstrip.turn, 'left');
    assert.equal(right.microstrip.turn, 'right');
    assert.throws(() => nP.mbend({turn: 'up'}), /turn must be/);

    const r1 = nP.R(25);
    const circuit = r1.cas(nP.R(50)).cas(left).cas(r1);
    const graph = schematicGraph(circuit);
    assert.equal(graph.components[2].symbol, 'microstrip-left-bend');
    assert.equal(graph.components[3].rotation, 270);
    assertCascadeWires(graph, schematicSvg(circuit));
    assert.ok(graph.components[3].ports[1].at[1] < graph.components[3].ports[0].at[1]);
    assert.deepEqual(graph.nodeNumbers.slice(0, 3).map(number => number.at[1]),
        Array(3).fill(graph.nodeNumbers[0].at[1]));
    assert.ok(graph.nodeNumbers[0].at[1] < graph.nodes[0].at[1]);
    graph.nodeNumbers.slice(0, 3).forEach((number, index) =>
        assert.equal(number.at[0], graph.nodes[index].at[0]));
    assert.equal(graph.nodes[0].at[1] - graph.nodeNumbers[0].at[1], 40);
    assert.equal(graph.nodeNumbers[3].at[0], graph.nodeNumbers[4].at[0]);
    assert.ok(graph.nodeNumbers[3].at[0] > graph.nodes[3].at[0]);
    graph.nodeNumbers.slice(3).forEach((number, index) =>
        assert.equal(number.at[1], graph.nodes[index + 3].at[1]));
    assert.ok(schematicSvg(circuit).includes(schematicSymbols['microstrip-left-bend'].geometry));
    assert.equal(graph.components[2].symbol, 'microstrip-left-bend');
});

test('reusing a resistor after a bend creates a rotated second placement', () => {
    nP.global.fList = [2e9];
    const r1 = nP.R(25);
    const r2 = nP.R(50);
    const bend = nP.mbend();
    const circuit = r1.cas(r2).cas(bend).cas(r1);
    const graph = schematicGraph(circuit);

    assert.deepEqual(graph.components.map(component => component.id), ['R1', 'R2', 'MB1', 'R3']);
    assert.equal(graph.components[3].value, 25);
    assert.equal(graph.components[3].rotation, 90);
    assert.ok(graph.components[3].ports[1].at[1] > graph.components[3].ports[0].at[1]);
    assert.equal(graph.construction.right.id, 'R3');
    assert.equal(graph.components[3].symbol, 'resistor');
    assert.deepEqual(graph.connections.at(-1), {
        node: 4, from: {component: 'MB1', port: 2}, to: {component: 'R3', port: 1}
    });
    assert.equal(graph.externalPorts[1].node, graph.components[3].ports[1].node);
    const svg = schematicSvg(circuit);
    assert.match(svg, /R3 = 25 Ω/);
    assert.equal(graph.nodeNumbers.length, graph.nodes.length);
    assert.ok(graph.nodeNumbers.every(number => number.at.every(value => value % 10 === 0)));
});

function overlaps(a, b, clearance = 0) {
    return a[0] < b[2] + clearance && a[2] > b[0] - clearance &&
        a[1] < b[3] + clearance && a[3] > b[1] - clearance;
}

function boundsGap(a, b) {
    return Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]),
        Math.max(0, b[1] - a[3], a[1] - b[3]));
}

function assertCascadeWires(graph, svg) {
    assert.equal(graph.wires.length, graph.components.length + 1);
    for (const [index, {from, to, node}] of graph.wires.entries()) {
        const start = index ? graph.components[index - 1].ports[1] : graph.externalPorts[0];
        const end = index < graph.components.length ? graph.components[index].ports[0] : graph.externalPorts[1];
        assert.deepEqual(from, start.at);
        assert.deepEqual(to, end.at);
        assert.equal(node, start.node);
        assert.equal(node, end.node);
        assert.ok(from[0] === to[0] || from[1] === to[1]);
        assert.ok(Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) >= 40);
        const grid = graph.board.grid;
        assert.deepEqual(graph.nodes[index].at, from.map((value, axis) =>
            Math.round((value + to[axis]) / (2 * grid)) * grid));
        assert.ok(svg.includes(`<line x1="${from[0]}" y1="${from[1]}" x2="${to[0]}" y2="${to[1]}"/>`));
    }
}

test('cascade boxes outline the same straight wires and component bodies as the drawing', () => {
    nP.global.fList = [2e9];
    const circuit = nP.cascade(nP.R(25), nP.L(5e-9), nP.C(1e-12));
    const graph = schematicGraph(circuit);
    const svg = schematicSvg(circuit, {showBox: true});
    assertCascadeWires(graph, svg);
    const boxes = graph.board.boxes;
    assert.deepEqual(boxes.filter(box => box.kind === 'wire').map(box => box.points),
        graph.wires.map(wire => wire.points));
    assert.deepEqual(boxes.filter(box => box.kind === 'component').map(box => box.bounds),
        graph.components.map(component => component.bodyBounds));
    assert.equal((svg.match(/data-box-kind=/g) || []).length, boxes.length);
    assert.ok(!schematicSvg(circuit).includes('data-box-kind'));
    assert.deepEqual(schematicGraph(circuit, {showBox: true}), graph);
});

test('default drawings preserve the operands supplied to cascade()', () => {
    nP.global.fList = [2e9];
    const resistor = nP.R(25), inductor = nP.L(5e-9), capacitor = nP.C(1e-12);
    const stage1 = nP.cascade(resistor, inductor);
    const stage2 = nP.cascade(inductor, capacitor);
    const stage3 = nP.nodal([resistor, 20, 10], ['out', 20, 10]);
    const stage4 = nP.cascade(capacitor, resistor);
    const options = {view: 'blocks'};
    for (const [stages, symbols] of [
        [[resistor, inductor, capacitor], ['resistor', 'inductor', 'capacitor']],
        [[stage1, stage2, stage4], ['cascade', 'cascade', 'cascade']],
        [[stage1, stage2, stage1], ['cascade', 'cascade', 'cascade']],
        [[stage1, nP.mbend(), stage3, stage2], ['cascade', 'microstrip-right-bend', 'nodal', 'cascade']],
        [[nP.cascade(stage1, stage2), stage3, stage2], ['cascade', 'nodal', 'cascade']]
    ]) {
        const circuit = nP.cascade(...stages);
        const graph = schematicGraph(circuit, options);
        const detail = schematicGraph(circuit, {view: 'detail'});
        assert.deepEqual(schematicGraph(circuit), graph);
        assertCascadeWires(graph, schematicSvg(circuit));
        assert.deepEqual(graph.components.map(component => component.symbol), symbols);
        const chained = schematicGraph(stages.reduce((chain, stage) => chain.cas(stage)));
        assert.deepEqual(componentNodes(graph), componentNodes(chained));
        assert.deepEqual(graph.connections, chained.connections);
        assertCascadeWires(graph, schematicSvg(circuit, options));
        assert.equal(detail.components.filter(part => part.symbol === 'nodal').length,
            stages.filter(stage => stage === stage3).length);
        assertCascadeWires(detail, schematicSvg(circuit, {view: 'detail'}));
    }
});

test('nodal internals stay private in both cascade views and remain drawable separately', () => {
    nP.global.fList = [2e9];
    const resistor = nP.R(25), capacitor = nP.C(1e-12);
    const stage = nP.nodal(
        ['R1', resistor, 'in', 'middle', 'R1.2 right corner down C2.1'],
        ['C2', capacitor, 'middle', 'out', 'C2.2 down port 2'],
        ['out', 'in', 'out']
    );
    const original = schematicGraph(stage);
    // A single-stage analysis wrapper has no interstage connection.
    assert.deepEqual(schematicGraph(nP.cascade(stage)), original);
    assert.equal(original.wires.filter(wire => wire.boardTile.kind === 'cornerWire').length, 2);
    for (const turn of ['left', 'right']) {
        const bend = nP.mbend({turn});
        const circuit = nP.cascade(stage, bend, stage, resistor);
        const before = circuit.out('s21mag');
        for (const view of ['detail', 'blocks']) {
            const options = {view, showBox: true};
            const graph = schematicGraph(circuit, options);
            assert.deepEqual(graph.components.map(part => part.id), ['NODAL1', 'MB1', 'NODAL2', 'R1']);
            assert.deepEqual(graph.components.map(part => part.rotation),
                [0, 0, turn === 'left' ? 270 : 90, turn === 'left' ? 270 : 90]);
            assert.deepEqual(graph.nodes.map(node => node.id), [1, 2, 3, 4, 5]);
            assert.deepEqual(componentNodes(graph), [
                ['NODAL1', 1, 2], ['MB1', 2, 3], ['NODAL2', 3, 4], ['R1', 4, 5]
            ]);
            assert.deepEqual(graph.externalPorts.map(port => port.node), [1, 5]);
            const svg = schematicSvg(circuit, options);
            assertCascadeWires(graph, svg);
            assert.equal((svg.match(/data-box-kind=/g) || []).length, graph.board.boxes.length);
            assert.doesNotMatch(svg, />(C2|middle)</);
        }
        assert.deepEqual(circuit.out('s21mag'), before);
        assert.deepEqual(schematicGraph(stage), original);
    }
});

test('a folded cascade keeps its output lead clear of the drawing before it', () => {
    nP.global.fList = [2e9];
    const resistor = nP.R(25);
    const thru = nP.Thru();
    for (const turn of ['right', 'left']) {
        const bend = nP.mbend({turn});
        for (const middle of [resistor, thru]) {
            const circuit = nP.cascade(bend, bend, middle, bend, bend);
            const table = circuit.out('s21mag');
            const graph = schematicGraph(circuit);
            const leadBounds = ({from, to}, radius = 2) => [
                Math.min(from[0], to[0]) - radius, Math.min(from[1], to[1]) - radius,
                Math.max(from[0], to[0]) + radius, Math.max(from[1], to[1]) + radius
            ];
            const outputWire = graph.wires.at(-1);
            const outputPort = graph.externalPorts.at(-1);
            const lastComponent = graph.components.at(-1);
            const obstacles = graph.wires.slice(0, -1).map(wire => leadBounds(wire))
                .concat(graph.components.slice(0, -1).flatMap(component => component.inkBounds));
            assert.ok(obstacles.every(bounds => !overlaps(leadBounds(outputWire, 4), bounds)));
            assert.deepEqual(outputWire.from, lastComponent.ports[1].at);
            assert.deepEqual(outputWire.to, outputPort.at);
            assert.equal(outputWire.node, outputPort.node);
            assert.notEqual(outputPort.node, graph.externalPorts[0].node);
            assert.equal(lastComponent.ports[1].node, outputPort.node);
            assert.deepEqual(circuit.out('s21mag'), table);
        }
    }
});

test('folded cascades keep blocked port captions beside their own dots', () => {
    nP.global.fList = [2e9];
    for (const turn of ['left', 'right']) {
        const bend = nP.mbend({turn});
        for (const middle of [nP.R(25), nP.C(1e-12)]) {
            const circuit = nP.cascade(bend, bend, middle, bend, bend);
            const graph = schematicGraph(circuit);
            const [first, last] = graph.externalPorts;
            const midpointBlocked = Math.abs(first.at[0] - last.at[0]) < 2 * 24 +
                graph.labels.at(-1).bounds[2] - graph.labels.at(-1).bounds[0];
            const labels = graph.externalPorts.map(port => {
                const label = graph.labels.find(item => item.text === `Port ${port.port}`);
                const point = [...port.at, ...port.at];
                const gap = boundsGap(label.bounds, point);
                assert.ok(gap >= 24 && gap <= 64, 'caption remains near its port dot');
                // With shorter leads the wider part can leave room on the port axis.
                if (midpointBlocked) assert.equal(label.at[0], port.at[0], 'blocked labels align vertically with their own ports');
                return label;
            });
            assert.ok(!overlaps(labels[0].bounds, labels[1].bounds, 8));
            assertCascadeWires(graph, schematicSvg(circuit));
        }
    }
});

test('annotations remain clear and inside the viewBox for longer cascades and turns', () => {
    nP.global.fList = [2e9];
    const resistor = nP.R(50);
    const bend = nP.mbend();
    const leftBend = nP.mbend({turn: 'left'});
    const scenarios = [
        [resistor, bend, resistor, bend, resistor, bend, resistor],
        [resistor, leftBend, resistor, bend, resistor],
        Array.from({length: 10}, () => resistor)
    ];
    for (const parts of scenarios) {
        const circuit = parts.slice(1).reduce((network, part) => network.cas(part), parts[0]);
        const graph = schematicGraph(circuit);
        const [left, top, width, height] = graph.viewBox;
        const annotations = graph.nodeNumbers.concat(graph.labels);
        const ink = graph.components.flatMap(component => component.inkBounds);
        const wires = graph.wires.map(wire => [
            Math.min(wire.from[0], wire.to[0]) - 2,
            Math.min(wire.from[1], wire.to[1]) - 2,
            Math.max(wire.from[0], wire.to[0]) + 2,
            Math.max(wire.from[1], wire.to[1]) + 2
        ]);
        for (const annotation of annotations) {
            const bounds = annotation.bounds;
            assert.ok(bounds[0] >= left + 40 && bounds[1] >= top + 40);
            assert.ok(bounds[2] <= left + width - 40 && bounds[3] <= top + height - 40);
            assert.ok(!ink.concat(wires).some(box => overlaps(bounds, box, 8)));
        }
        for (const component of graph.components) {
            const label = graph.labels.find(item => item.text === component.id ||
                item.text.startsWith(`${component.id} =`));
            assert.ok(label, `missing label for ${component.id}`);
            assert.ok(boundsGap(label.bounds, component.bounds) <= 40,
                `${component.id} label is too far from its symbol`);
        }
        for (let index = 0; index < annotations.length; index++) {
            for (let other = index + 1; other < annotations.length; other++) {
                assert.ok(!overlaps(annotations[index].bounds, annotations[other].bounds, 8));
            }
        }
        assert.equal(new DOMParser().parseFromString(schematicSvg(circuit), 'image/svg+xml')
            .getElementsByTagName('parsererror').length, 0);
    }
});

test('component labels stay with their symbols when nodes compete for space', () => {
    nP.global.fList = [2e9];
    const r1 = nP.R(25);
    const graph = schematicGraph(r1.cas(nP.R(50)).cas(nP.mbend()).cas(r1));
    for (const component of graph.components) {
        const label = graph.labels.find(item => item.text === component.id ||
            item.text.startsWith(`${component.id} =`));
        assert.ok(boundsGap(label.bounds, component.bounds) <= 40);
    }
});

test('separate horizontal and vertical runs keep their own aligned number groups', () => {
    nP.global.fList = [2e9];
    const resistor = nP.R(50);
    const circuit = resistor.cas(nP.mbend({turn: 'left'})).cas(resistor)
        .cas(nP.mbend()).cas(resistor);
    const graph = schematicGraph(circuit);
    const numbers = graph.nodeNumbers;
    assert.equal(numbers[0].at[1], numbers[1].at[1]);
    assert.equal(numbers[2].at[0], numbers[3].at[0]);
    assert.equal(numbers[4].at[1], numbers[5].at[1]);
    graph.nodes.forEach((node, index) => {
        const isVertical = index === 2 || index === 3;
        assert.equal(numbers[index].at[isVertical ? 1 : 0], node.at[isVertical ? 1 : 0]);
    });
});

test('unsupported nPorts report missing drawing metadata', () => {
    nP.global.fList = [2e9];
    assert.throws(() => schematicSvg({}), /schematic metadata/);
});

test('schematic labels default to three significant digits without changing circuit values', () => {
    nP.global.fList = [2e9];
    const inductor = nP.L(4.565360855435164e-8);
    const defaultGraph = schematicGraph(inductor);
    const detailedGraph = schematicGraph(inductor, {significantDigits: 5});

    assert.ok(defaultGraph.labels.some(label => label.text === 'L1 = 45.7 nH'));
    assert.ok(detailedGraph.labels.some(label => label.text === 'L1 = 45.654 nH'));
    assert.equal(defaultGraph.components[0].value, 4.565360855435164e-8);
    assert.throws(() => schematicSvg(inductor, {significantDigits: 0}), /significantDigits/);
});

test('cascade, nodal and paths share series terminals and wire spacing', () => {
    nP.global.fList = [2e9];
    const r = nP.R(75), b = nP.mbend();
    const chain = nP.cascade(r, b, r, b, r);
    const before = JSON.stringify(chain);
    const nodal = nP.nodal(['R1', r, 1, 2], ['MB1', b, 2, 3], ['R2', r, 3, 4],
        ['MB2', b, 4, 5], ['R3', r, 5, 6], ['out', 1, 6]);
    const paths = ['R1, R(75 ohm) 1 2', 'MB1, mbend 2 3', 'R2, R(75 ohm) 3 4',
        'MB2, mbend 4 5', 'R3, R(75 ohm) 5 6', ['out', 1, 6]];
    for (const options of [{}, {boxClearance: 150}, {wireClearance: 400}]) {
        const graph = schematicGraph(chain, options);
        for (const input of [nodal, {paths}]) {
            const other = schematicGraph(input, options);
            assert.deepEqual(graph.components.map(c => c.ports), other.components.map(c => c.ports));
            assert.deepEqual(graph.externalPorts, other.externalPorts);
            assert.deepEqual(graph.nodes.map(n => n.at), other.nodes.map(n => n.at));
        }
        assertCascadeWires(graph, schematicSvg(chain, options));
        if (options.wireClearance) {
            assert.ok(Math.abs(graph.externalPorts[1].at[1] - graph.externalPorts[0].at[1]) >= options.wireClearance);
        }
        if (options.boxClearance) {
            for (const [i, part] of graph.components.entries()) {
                for (const other of graph.components.slice(i + 1)) {
                    assert.ok(boundsGap(part.bodyBounds, other.bodyBounds) >= options.boxClearance);
                }
            }
        }
    }
    assert.equal(JSON.stringify(chain), before);
});

test('cascade annotations use visible stage nodes without changing electrical ports', () => {
    nP.global.fList = [2e9];
    const r = nP.R(50), pair = nP.nodal([r, 11, 12], [r, 12, 13], ['out', 11, 13]);
    for (const network of [nP.cascade(r), r.cas(r), nP.cascade(pair, r), nP.cascade(r, nP.Short())]) {
        const before = JSON.stringify(network);
        for (const view of ['detail', 'blocks']) {
            const options = {view, boxClearance: 140, annotations: [
                {type: 'label', node: 2, label: 'Test point'}, {type: 'port', number: 3, node: 2}
            ]};
            const graph = schematicGraph(network, options);
            assert.equal(graph.externalPorts.at(-1).node, 2);
            assert.match(schematicSvg(network, options), /Test point/);
            assert.deepEqual(componentNodes(graph), componentNodes(schematicGraph(network, {view})));
            assert.throws(() => schematicGraph(network, {annotations: [{type: 'port', number: 1, node: 2}]}),
                /Port 1 is connected/);
        }
        assert.equal(JSON.stringify(network), before);
    }
});

test('equivalent inputs share node dots, measured frames and drawing records', () => {
    nP.global.fList = [1e9];
    const r = nP.R(75), out = ['out', 1, 3];
    const input = {paths: ['R1, R(75 ohm) 1 2', 'R2, R(75 ohm) 2 3', out]};
    const nodal = nP.nodal(['R1', r, 1, 2], ['R2', r, 2, 3], out);
    const cascade = nP.cascade(r, r);
    for (const options of [{}, {boxClearance: 80}, {annotations: [{type: 'label', node: 2, label: 'Test point'}]}]) {
        const expected = schematicGraph(input, options);
        for (const network of [nodal, cascade]) {
            const actual = schematicGraph(network, options);
            for (const key of ['viewBox', 'nodes', 'nodeNumbers', 'labels', 'annotations', 'externalPorts']) {
                assert.deepEqual(actual[key], expected[key], key);
            }
            for (const c of actual.components) {
                assert.equal(c.portCount, c.ports.length);
                assert.equal(c.part.symbol, c.symbol);
                assert.ok(c.bodyBounds && c.bounds && c.inkBounds);
            }
            for (const w of actual.wires) {
                assert.deepEqual(w.from, w.points[0]);
                assert.deepEqual(w.to, w.points.at(-1));
            }
        }
    }
    for (const c of [input, nodal, cascade]) {
        assert.throws(() => schematicGraph(c, {boxClearence: 80}), /unknown option "boxClearence"/);
        assert.throws(() => schematicGraph(c, {view: false}), /view/);
    }
});
