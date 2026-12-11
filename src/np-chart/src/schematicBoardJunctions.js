// Modified: 2026-12-10
import {graphWireBoxes} from './schematicBoardGraph';

// Board bindings need an address for each branch of a junction. Split its
// shared node into temporary endpoints, with a degree-three or degree-four
// anchor supplying the orthogonal terminal geometry.
function bindSharedBoardNodes(root) {
    const incidence = new Map();
    root.components.forEach((entry, index) => entry.nodes.forEach((node, port) => {
        if (!incidence.has(node)) incidence.set(node, []);
        incidence.get(node).push({index, port});
    }));
    const external = new Set(root.externalNodes);
    const components = root.components.slice(), originalNodes = new Map();
    let nextNode = -1;
    for (const [node, terminals] of incidence) {
        const degree = terminals.length + Number(external.has(node));
        if (degree !== 3 && degree !== 4) continue;
        const nodes = external.has(node) ? [node] : [];
        for (const {index, port} of terminals) {
            while (incidence.has(nextNode)) nextNode--;
            const temporary = nextNode--;
            originalNodes.set(temporary, node);
            if (components[index] === root.components[index]) {
                components[index] = {...components[index], nodes: components[index].nodes.slice()};
            }
            components[index].nodes[port] = temporary;
            nodes.push(temporary);
        }
        components.push({part: {kind: 'component', symbol: degree === 3 ? 'tee' : 'tee4',
            junctionNode: node}, nodes});
    }
    return {root: originalNodes.size ? {...root, components} : root, originalNodes};
}

// Named boards can show two taps along one electrical node. Try the
// unordered two-and-two partitions of a four-way junction as connected taps.
export function* boardJunctionBindings(root, splitTaps) {
    const bound = bindSharedBoardNodes(root);
    yield bound;
    if (!splitTaps) return;
    const entries = bound.root.components;
    for (let index = root.components.length; index < entries.length; index++) {
        const entry = entries[index];
        if (entry.nodes.length !== 4) continue;
        let link = -1;
        while (bound.originalNodes.has(link) || entries.some(part => part.nodes.includes(link))) link--;
        const originalNodes = new Map([...bound.originalNodes, [link, entry.part.junctionNode]]);
        for (let partner = 1; partner < entry.nodes.length; partner++) {
            const first = [entry.nodes[0], entry.nodes[partner], link];
            const second = [...entry.nodes.filter((_, port) => port && port !== partner), link];
            const part = {...entry.part, symbol: 'tee'};
            const components = entries.slice();
            components[index] = {part, nodes: first};
            components.push({part, nodes: second});
            yield {root: {...bound.root, components}, originalNodes};
        }
    }
}

export function restoreSharedBoardNodes(result, originalNodes, board) {
    if (!result || !originalNodes.size) return result;
    const original = node => originalNodes.get(node) ?? node;
    const nodePoints = new Map([...result.nodePoints].map(([node, at]) => [original(node), at]));
    const wires = result.wires.map(wire => ({...wire, node: original(wire.node)}));
    const placements = [];
    for (const placement of result.placements) {
        const node = placement.part.junctionNode;
        if (node === undefined) {
            placements.push({...placement, ports: placement.ports.map(port => ({...port, node: original(port.node)}))});
            continue;
        }
        const points = placement.ports.map(port => port.at);
        const at = points[0].map((_, axis) => {
            const values = points.map(point => point[axis]).sort((a, b) => a - b);
            return (values[1] + values.at(-2)) / 2;
        });
        nodePoints.set(node, at);
        for (const {node: branch, at: point} of placement.ports) {
            const axis = point[0] === at[0] ? 1 : 0;
            const index = result.wires.findIndex((wire, index) => wire.node === branch &&
                wire.boardTile.kind === 'wire' && wires[index].points.every(end => end[1 - axis] === at[1 - axis]) &&
                wires[index].points.some(end => end[axis] === point[axis]));
            if (index < 0) {
                graphWireBoxes({wires}, node, [point, at], board, `junction:${wires.length}`);
                continue;
            }
            const wire = wires[index];
            const points = wire.points.map(end => end[axis] === point[axis] ? at : end);
            const length = Math.abs(points[1][axis] - points[0][axis]);
            wires[index] = {...wire, points, boardTile: {...wire.boardTile, length}};
        }
    }
    return {...result, placements, wires, nodePoints,
        byIndex: new Map(placements.map((placement, index) => [index, placement])),
        externalPorts: result.externalPorts.map(port => ({...port, node: original(port.node)}))};
}
