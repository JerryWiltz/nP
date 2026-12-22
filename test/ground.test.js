// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic';

nP.global.fList = [1e9];

test('Ground and Short share electrical behavior and have independent symbols', () => {
    const options = {fList: [0, 1e9]};
    const ground = nP.Ground(options), short = nP.Short(options);
    assert.deepEqual(ground.spars, short.spars);
    assert.deepEqual(ground.noise, short.noise);
    assert.deepEqual(ground._dcModel.definition, short._dcModel.definition);
    assert.equal(ground._dcModel.constructorName, 'Ground');
    assert.equal(ground._schematic.symbol, 'ground');
    assert.equal(short._schematic.symbol, 'short');
    const resistor = nP.R(75), reference = nP.Ground();
    const loop = nP.nodal([resistor, 1, 0], [nP.V(75), 1, 0], [reference, 0], ['out'], {analysis: {dc: true}});
    const chain = nP.cascade(resistor, reference, {analysis: {dc: {port: 1, voltage: 75}}});
    for (const network of [loop, chain]) {
        assert.equal(network.out('i1', {component: resistor})[1][1], 1);
        assert.equal(schematicGraph(network).externalPorts.length, network === loop ? 0 : 1);
    }
});

test('shared reference draws separate leads and preserves one electrical junction', () => {
    for (const node of [0, 'return', 'G1_2']) {
        const r = nP.R(75), g = nP.Ground();
        const rows = [['R1', r, 1, node], ['R2', r, 2, node], ['R3', r, 3, node], ['G1', g, node]];
        const ports = ['out', 1, 2, 3];
        const network = nP.nodal(...rows, ports);
        const original = JSON.stringify(network._schematic);
        for (const input of [network, nP.nodal(...rows.slice().reverse(), ports),
            {paths: [`R1, R 1 ${node}, R1.2 down G1.1`, `R2, R 2 ${node}, R2.2 down G1.1`,
                `R3, R 3 ${node}`, `G1, Ground ${node}`, ports]}]) {
            const graph = schematicGraph(input);
            const grounds = graph.components.filter(component => component.symbol === 'ground');
            assert.equal(grounds.length, 3);
            assert.equal(new Set(grounds.map(c => c.at[0])).size, 3);
            assert.ok(grounds.every(c => c.rotation === 0 && c.ports[0].node === node));
            assert.equal(graph.unresolvedRoutes, undefined);
            assert.equal(graph.nodes.length, 4);
            assert.equal(graph.wires.filter(w => w.node === node).length, 3);
            assert.doesNotMatch(schematicSvg(input), />G1(?:_\d+)?</);
        }
        assert.equal(JSON.stringify(network._schematic), original);
        assert.equal(network._schematic.components.length, 4);
        network.spars[0].slice(1).forEach((value, index) =>
            assert.ok(Math.abs(value.x - (index % 4 === 0 ? 0.2 : 0)) < 1e-12));
    }
});

test('grounding checks cover both terminals, shared and grouped nodes, and cascade termination', () => {
    const g = nP.Ground(), short = nP.Short(), r = nP.R();
    for (const name of ['paR', 'paL', 'paC', 'paV', 'paSeRL', 'paSeRC', 'paSeLC', 'paSeRLC',
        'paPaRL', 'paPaRC', 'paPaLC', 'paPaRLC', 'trf']) {
        const part = nP[name]();
        const message = new RegExp('Ground.*' + name);
        assert.throws(() => nP.nodal([part, 0, 1], [g, 0], ['out', 1]), message);
        assert.throws(() => nP.nodal({branch: [[g, 'g'], [part, 1, 'g'], [r, 2, 'g']]}, ['out', 1, 2]), message);
        assert.throws(() => nP.cascade(part, g), message);
        assert.doesNotThrow(() => nP.cascade(part, short));
        assert.doesNotThrow(() => nP.cascade(part, r, g));
    }
    assert.doesNotThrow(() => nP.nodal([nP.trfAuto(), 0, 1, 2], [g, 0], ['out', 1, 2]));
    assert.doesNotThrow(() => nP.nodal([nP.trf4Port(), 1, 2, 0, 0], [g, 0], ['out', 1, 2]));
});
