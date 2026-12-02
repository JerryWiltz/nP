// Modified: 2026-11-26
import {matchSchematicBoard} from './schematicBoardInterpreter';
import {detectionBoards, groupedSchematicShapes} from './schematicGroups';

function cascadeEntries(root, geometry) {
    const entries = [], pending = [root];
    while (pending.length) {
        const part = pending.pop();
        if (part?.kind === 'cascade') {
            pending.push(part.right, part.left);
        } else if (part && (part.kind === 'component' || part.kind === 'nodal')) {
            // An upstream nodal network is one block, never its internal parts.
            const count = part.kind === 'nodal' ? part.externalNodes.length :
                geometry.symbol({part, nodes: [0, 1]})?.ports.length;
            if (count !== 2) return null;
            entries.push({part, nodes: [entries.length, entries.length + 1]});
        } else return null;
    }
    return entries.length ? {kind: 'nodal', components: entries, externalNodes: [0, entries.length]} : null;
}

function hasMultipleLoops(root) {
    const byNode = new Map();
    let terminals = 0;
    root.components.forEach((entry, index) => entry.nodes.forEach(node => {
        terminals++;
        if (!byNode.has(node)) byNode.set(node, []);
        byNode.get(node).push(index);
    }));
    const neighbors = root.components.map(() => new Set());
    for (const indices of byNode.values()) for (const a of indices) for (const b of indices) {
        if (a !== b) neighbors[a].add(b);
    }
    const visited = new Set();
    let connected = 0;
    for (let start = 0; start < root.components.length; start++) {
        if (visited.has(start)) continue;
        connected++;
        const pending = [start];
        visited.add(start);
        while (pending.length) for (const next of neighbors[pending.pop()]) {
            if (visited.has(next)) continue;
            visited.add(next);
            pending.push(next);
        }
    }
    const cycleRank = terminals - root.components.length - byNode.size + connected;
    return cycleRank >= 2;
}

// Deliberately has no options argument: supplied shapes cannot influence detection.
// Boards opt in individually as their blind detection coverage is established.
export function detectSchematicShapes(circuit, boards, geometry) {
    const root = circuit?._schematic;
    if (!root) return null;
    if (root.kind === 'nodal' && root.groups?.length) return groupedSchematicShapes(root, boards, geometry);
    const network = root.kind === 'nodal' ? root : cascadeEntries(root, geometry);
    if (!network) return null;
    const candidates = detectionBoards(boards);
    for (const [name, definition] of candidates) {
        if (matchSchematicBoard(network, definition, {...geometry, boards})) return {shapes: [name]};
    }
    if (root.kind === 'nodal' && hasMultipleLoops(root)) return {shapes: ['mesh']};
    return null;
}
