// Modified: 2026-12-19
import assert from 'node:assert/strict';
import {schematicGraph} from '../../src/np-chart/src/schematic';

export function assertNetworkDrawing(network, options) {
    const before = JSON.stringify(network._schematic);
    const graph = schematicGraph(network, options);
    assert.equal(graph.unresolvedRoutes, undefined);
    assert.deepEqual(graph.externalPorts.map(port => port.node), Array.from(network._schematic.externalNodes));
    const entries = network._schematic.components;
    assert.equal(graph.components.length, entries.length);
    const byName = new Map(graph.components.map(part => [part.id, part]));
    entries.forEach(({designator, nodes}, index) => {
        const part = designator ? byName.get(designator) : graph.components[index];
        assert.deepEqual(part.ports.map(port => port.node), Array.from(nodes), designator);
    });
    assertElectricalDrawing(graph);
    assert.equal(JSON.stringify(network._schematic), before);
    return graph;
}

export function assertElectricalDrawing(graph) {
    const terminals = graph.components.flatMap(part => part.ports).concat(graph.externalPorts);
    const nodeGraphs = new Map();
    for (const wire of graph.wires) {
        assert.equal(wire.points.length, 2);
        const [a, b] = wire.points;
        assert.ok(a[0] === b[0] || a[1] === b[1]);
        assert.notDeepEqual(a, b);
        assert.ok(wire.points.flat().every(value => value % 10 === 0));
        if (!nodeGraphs.has(wire.node)) nodeGraphs.set(wire.node, new Map());
        const adjacency = nodeGraphs.get(wire.node);
        const length = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
        for (let step = 0; step < length; step += 10) {
            const p = a.map((value, axis) => value + Math.sign(b[axis] - value) * step);
            const q = a.map((value, axis) => value + Math.sign(b[axis] - value) * (step + 10));
            for (const [from, to] of [[p, q], [q, p]]) {
                if (!adjacency.has(from.join(','))) adjacency.set(from.join(','), new Set());
                adjacency.get(from.join(',')).add(to.join(','));
            }
        }
    }
    for (const [node, adjacency] of nodeGraphs) {
        const ends = terminals.filter(port => port.node === node);
        const pending = [ends[0].at.join(',')], visited = new Set();
        while (pending.length) {
            const key = pending.pop();
            if (visited.has(key)) continue;
            visited.add(key);
            assert.ok(adjacency.has(key), `node ${node} misses a terminal`);
            pending.push(...adjacency.get(key));
        }
        assert.equal(visited.size, adjacency.size, `node ${node} has disconnected wire fragments`);
        assert.ok(ends.every(port => visited.has(port.at.join(','))));
    }
    assert.ok(terminals.every(port => nodeGraphs.has(port.node)));
    for (let i = 0; i < graph.wires.length; i++) {
        const a = graph.wires[i];
        for (const b of graph.wires.slice(i + 1)) {
            if (a.node === b.node) continue;
            const horizontal = a.points[0][1] === a.points[1][1];
            if (horizontal !== (b.points[0][1] === b.points[1][1])) continue;
            const fixed = horizontal ? 1 : 0, along = 1 - fixed;
            if (a.points[0][fixed] !== b.points[0][fixed]) continue;
            const overlap = Math.min(Math.max(...a.points.map(p => p[along])), Math.max(...b.points.map(p => p[along]))) -
                Math.max(Math.min(...a.points.map(p => p[along])), Math.min(...b.points.map(p => p[along])));
            assert.ok(overlap <= 0, `different nodes ${a.node}/${b.node} share a wire segment`);
        }
    }
}

export function componentNodes(graph) {
    return graph.components.map(({id, ports}) => [id, ...ports.map(port => port.node)]);
}

export function terminalsAt(graph, node) {
    return graph.components.flatMap(({id, ports}) => ports.filter(port => port.node === node)
        .map(({port}) => id + '.' + port)).sort();
}
