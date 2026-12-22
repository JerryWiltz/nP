// Modified: 2026-12-20
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertElectricalDrawing, assertNetworkDrawing} from './fixtures/schematic-connectivity';
import {schematicGraph} from '../src/np-chart/src/schematic';
import vm from 'node:vm';
import * as nP from '../src/index.js';
function element(tagName) {
    const result = {tagName, style: {}, dataset: {}, children: [], attributes: {},
        appendChild(child) { this.children.push(child); },
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener() {}, querySelector(name) { return name === 'svg' ? this.svg : null; }};
    Object.defineProperty(result, 'innerHTML', {set(value) {
        const match = /<svg[^>]*viewBox="([^"]+)"/.exec(value);
        if (match) {
            const [x, y, width, height] = match[1].split(' ').map(Number);
            this.svg = {style: {}, viewBox: {baseVal: {x, y, width, height}}};
        }
    }});
    return result;
}

function withDocument(callback) {
    const original = globalThis.document, originalError = console.error;
    globalThis.document = {body: element('body'), createElement: element};
    console.error = () => {};
    try { callback(); }
    finally { globalThis.document = original; console.error = originalError; }
}

function resistorPath(count) {
    nP.global.fList = [2e9];
    const r1 = nP.R(50), rows = Array.from({length: count}, (_, index) => [r1, 45 + 3 * index, 48 + 3 * index]);
    return nP.nodal(...rows.reverse(), ['out', 45, 45 + 3 * count]);
}

for (const count of [1, 2, 13]) {
    test(`automatic layout preserves ${count} reversed resistor rows`, () => {
        const circuit = resistorPath(count), before = JSON.stringify(circuit._schematic);
        withDocument(() => {
            const result = nP.schematic(circuit);
            assert.equal(result.error, null);
            assert.deepEqual(Object.keys(result).sort(), ['error', 'graph', 'svg', 'svgText']);
            assert.equal(result.graph.layout, 'nodal-paths');
            assert.equal(result.graph.components.length, count);
            assert.deepEqual(result.graph.externalPorts.map(port => port.node), [45, 45 + 3 * count]);
            for (const shapes of [['series'], [{name: 'series', from: 45, to: 45 + 3 * count}]]) {
                assert.match(nP.schematic(circuit, {shapes}).error.message, /retired.*route sentences/);
            }
        });
        assert.equal(JSON.stringify(circuit._schematic), before);
    });
}

test('cascade and outer nodal networks both retain a completed nodal block', () => {
    const r = nP.R(50), inner = resistorPath(2);
    const cascade = r.cas(inner).cas(nP.mbend());
    const outer = nP.nodal([inner, 1, 2], [r, 2, 3], ['out', 1, 3]);
    withDocument(() => {
        for (const circuit of [cascade, outer]) {
            const drawing = nP.schematic(circuit);
            assert.equal(drawing.error, null);
            assert.deepEqual(Object.keys(drawing).sort(), ['error', 'graph', 'svg', 'svgText']);
            assert.equal(drawing.graph.components.filter(part => part.symbol === 'nodal').length, 1);
        }
    });
});

function harnessNetworks(name) {
    const cases = [];
    const api = {...nP, schematic(circuit, options = {}) { cases.push({circuit, options}); return {}; },
        log() {}, lineTable() {}, lineChart() {}};
    const file = name === 'edgeCoupledFilter' ? 'edgeCoupledFilterShape' : name;
    const html = readFileSync(new URL(`../examples/${file}.html`, import.meta.url), 'utf8');
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {nP: api, document: {getElementById: element, querySelector: element}});
    return cases;
}

test('mirroring coupled sections reverses the staircase and preserves the RF response', () => {
    const cases = harnessNetworks('edgeCoupledFilter');
    const [down, up] = ['#ideal-filter', '#flipped-filter'].map(mount =>
        cases.find(item => item.options.mount === mount).circuit);
    assert.deepEqual(up.spars, down.spars);
    for (const [circuit, sign] of [[down, 1], [up, -1]]) {
        const graph = assertNetworkDrawing(circuit);
        const points = ['CL1', 'CL2', 'CL3'].map(id => graph.components.find(part => part.id === id).ports[0].at);
        for (let i = 1; i < points.length; i++) {
            assert.ok(points[i][0] > points[i - 1][0]);
            assert.equal(Math.sign(points[i][1] - points[i - 1][1]), sign);
        }
        assert.throws(() => assertNetworkDrawing(circuit, {flipVertical: true}), /retired flipVertical/);
    }
});

for (const name of ['branchline', 'bridgedT', 'commonEmitter', 'commonSource', 'edgeCoupledFilter',
    'hemtCommonSource', 'hemtDieCommonSource', 'ladder', 'mesfetCommonSource', 'mesfetNe760',
    'mosfetCommonSource', 'npnBias', 'parallelComposition', 'powerCombiner', 'powerDivider',
    'series', 'groupedNetworks', 'groupedNetworksRouted']) {
    test(name + ' example preserves every routed terminal without a preset', () => {
        const cases = harnessNetworks(name);
        assert.ok(cases.length);
        for (const {circuit, options} of cases) {
            assert.equal(options.shapes, undefined);
            const graph = circuit.paths ? schematicGraph(circuit, options) : assertNetworkDrawing(circuit, options);
            if (circuit.paths) {
                assert.equal(graph.layout, 'drawing-input');
                assert.equal(graph.unresolvedRoutes, undefined);
                const output = circuit.paths.find(row => Array.isArray(row) && row[0] === 'out');
                assert.deepEqual(graph.externalPorts.map(port => port.node), Array.from(output).slice(1));
                assertElectricalDrawing(graph);
            } else assert.equal(graph.layout, 'nodal-paths');
            assert.equal(graph.wires.some(wire => wire.provisional), false);
        }
    });
}
