// Modified: 2026-12-14
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
    test(`generic and explicit series layouts preserve ${count} reversed resistor rows`, () => {
        const circuit = resistorPath(count), before = JSON.stringify(circuit._schematic);
        withDocument(() => {
            for (const shape of ['generic', 'series']) {
                const result = nP.schematic(circuit, shape === 'generic' ? {} : {shapes: [shape]});
                assert.equal(result.error, null);
                assert.equal(result.detected, null);
                assert.equal(result.graph.layout, shape);
                assert.equal(result.graph.components.length, count);
                assert.deepEqual(result.graph.externalPorts.map(port => port.node), [45, 45 + 3 * count]);
            }
            assert.match(nP.schematic(circuit, {shapes: ['ladder']}).error.message, /does not match/);
        });
        assert.equal(JSON.stringify(circuit._schematic), before);
    });
}

test('cascade detail expands a nodal stage while outer nodal networks retain the block', () => {
    const r = nP.R(50), inner = resistorPath(2);
    const cascade = r.cas(inner).cas(nP.mbend());
    const outer = nP.nodal([inner, 1, 2], [r, 2, 3], ['out', 1, 3]);
    withDocument(() => {
        for (const [circuit, blocks] of [[cascade, 0], [outer, 1]]) {
            const drawing = nP.schematic(circuit);
            assert.equal(drawing.error, null);
            assert.equal(drawing.detected, null);
            assert.equal(drawing.graph.components.filter(part => part.symbol === 'nodal').length, blocks);
        }
    });
});

function harnessNetworks(name) {
    const cases = [];
    const api = {...nP, schematic(circuit, options = {}) { cases.push({circuit, options}); return {detected: null}; },
        log() {}, lineTable() {}, lineChart() {}};
    const file = name === 'edgeCoupledFilter' ? 'edgeCoupledFilterShape' : name;
    const html = readFileSync(new URL(`../examples/${file}.html`, import.meta.url), 'utf8');
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {nP: api});
    return cases;
}

test('shared-node transistor boards keep their matched shape and real terminals after row and node changes', () => {
    for (const name of ['commonEmitter', 'commonSource', 'mosfetCommonSource']) {
        const {circuit} = harnessNetworks(name)[0], root = circuit._schematic;
        const shape = name === 'commonEmitter' ? name : 'commonSource';
        const rename = node => `node-${node}`;
        const alternate = {...circuit, _schematic: {...root,
            components: root.components.slice().reverse().map(entry => ({...entry, nodes: entry.nodes.map(rename)})),
            externalNodes: root.externalNodes.map(rename)}};
        withDocument(() => {
            for (const input of [circuit, alternate]) {
                const drawing = nP.schematic(input, {shapes: [shape]});
                assert.equal(drawing.error, null, name);
                assert.equal(drawing.detected, null);
                assert.equal(drawing.graph.layout, shape);
                assert.deepEqual(drawing.graph.components.map(part => JSON.stringify(part.ports.map(port => port.node))).sort(),
                    input._schematic.components.map(entry => JSON.stringify(entry.nodes)).sort());
                assert.ok(drawing.graph.components.every(part => !['tee', 'tee4'].includes(part.symbol)));
                assert.ok(drawing.graph.board.boxes.some(box => box.kind === 'junction'));
            }
        });
    }
});

for (const name of ['ladder', 'bridgedT', 'branchline', 'edgeCoupledFilter', 'powerDivider', 'powerCombiner']) {
    test(`${name} examples retain terminal connectivity with explicit shapes or route sentences`, () => {
        const cases = harnessNetworks(name);
        assert.ok(cases.length);
        for (const {circuit, options} of cases) {
            const root = circuit._schematic, before = JSON.stringify(root);
            const {mount, ...layout} = options;
            const routed = root.components.some(entry => entry.wireSentences || entry.approach);
            withDocument(() => {
                const drawing = nP.schematic(circuit, layout);
                assert.equal(drawing.error, null, mount);
                assert.equal(drawing.detected, null);
                if (routed) {
                    assert.equal(drawing.graph.layout, 'nodal-paths');
                    assert.match(nP.schematic(circuit, {shapes: [name]}).error.message, /Nodal drawing rows/);
                } else {
                    assert.deepEqual(Array.from(layout.shapes), [name]);
                    assert.equal(drawing.graph.shape, name);
                }
                assert.deepEqual(drawing.graph.components.map(part => JSON.stringify(part.ports.map(port => port.node))).sort(),
                    root.components.map(entry => JSON.stringify(entry.nodes)).sort());
            });
            assert.equal(JSON.stringify(root), before);
        }
    });
}

test('explicit divider and combiner views use the same electrical topology', () => {
    const {circuit} = harnessNetworks('powerCombiner').find(item => item.options.mount === '#microstrip-combiner');
    withDocument(() => {
        for (const name of ['powerDivider', 'powerCombiner']) {
            const drawing = nP.schematic(circuit, {shapes: [name]});
            assert.equal(drawing.error, null);
            assert.equal(drawing.graph.shape, name);
        }
    });
});
