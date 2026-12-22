// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import * as nP from '../src/index.js';
import {buildSchematicStressCases} from '../dev/schematicStressCases.js';
import {schematicGraph, schematicSvg} from '../src/np-chart/src/schematic.js';

const cases = new Map(buildSchematicStressCases(nP).map(item => [item.id, item.circuit]));

for (const name of ['branch-series-top', 'branch-series-opposite', 'branch-reordered']) {
    test(`branchline layout preserves ${name}`, () => {
        const circuit = cases.get(name);
        const graph = schematicGraph(circuit);
        assert.deepEqual(graph.externalPorts.map(port => port.node), circuit._schematic.externalNodes);
        graph.components.forEach((part, index) => {
            assert.deepEqual(part.ports.map(port => port.node), circuit._schematic.components[index].nodes);
        });
        assert.deepEqual(new Set(graph.nodes.map(node => node.id)),
            new Set(circuit._schematic.components.flatMap(entry => entry.nodes)));
        assert.equal(graph.board.regions.length, 1);
        assert.equal(new DOMParser().parseFromString(schematicSvg(circuit),
            'image/svg+xml').getElementsByTagName('parsererror').length, 0);
    });
}
