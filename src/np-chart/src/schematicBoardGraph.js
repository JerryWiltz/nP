// Modified: 2026-12-05
// General graph operations for ORI's automatic board. No RF circuit patterns.
import {matchesTerminalOrientation, terminalLeadPoint} from './schematicTerminalGeometry';
import {separateComponents, compactComponents} from './schematicPlacementConstraints';
const AXES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const MIN_MESH_JUNCTIONS = 3;

function snap(value, grid) {
    return Math.round(value / grid) * grid;
}

function same(a, b) {
    return a[0] === b[0] && a[1] === b[1];
}

function rotate(vector, angle, mirrorX, mirrorY) {
    const x = vector[0] * (mirrorX ? -1 : 1), y = vector[1] * (mirrorY ? -1 : 1);
    return angle === 0 ? [x, y] : angle === 90 ? [-y, x] : angle === 180 ? [-x, -y] : [y, -x];
}

function graphIncidence(root) {
    const adjacency = new Map(), byNode = new Map(), edges = [];
    root.components.forEach((entry, index) => entry.nodes.forEach((node, port) => {
        if (!byNode.has(node)) byNode.set(node, []);
        byNode.get(node).push({index, port: port + 1});
    }));
    let nextNode = root.components.length;
    for (const [node, terminals] of byNode) {
        const vertex = nextNode++;
        for (const terminal of terminals) {
            const edge = {a: terminal.index, b: vertex, node, port: terminal.port, id: edges.length};
            edges.push(edge);
            for (const endpoint of [edge.a, edge.b]) {
                if (!adjacency.has(endpoint)) adjacency.set(endpoint, []);
                adjacency.get(endpoint).push(edge);
            }
        }
    }
    return {adjacency, byNode, edges};
}

// Iterative Tarjan decomposition on the component/node incidence graph. A node
// shared by many ports is a junction, rather than a clique of artificial loops.
function graphBlocks(graph) {
    const depth = new Map(), low = new Map(), edgeStack = [], blocks = [];
    let serial = 0;
    for (const start of graph.adjacency.keys()) {
        if (depth.has(start)) continue;
        depth.set(start, ++serial);
        low.set(start, serial);
        const stack = [{vertex: start, parent: null, edge: null, position: 0}];
        while (stack.length) {
            const frame = stack.at(-1), neighbors = graph.adjacency.get(frame.vertex);
            if (frame.position < neighbors.length) {
                const edge = neighbors[frame.position++];
                if (edge.id === frame.edge?.id) continue;
                const next = edge.a === frame.vertex ? edge.b : edge.a;
                if (!depth.has(next)) {
                    edgeStack.push(edge);
                    depth.set(next, ++serial);
                    low.set(next, serial);
                    stack.push({vertex: next, parent: frame.vertex, edge, position: 0});
                } else if (depth.get(next) < depth.get(frame.vertex)) {
                    edgeStack.push(edge);
                    low.set(frame.vertex, Math.min(low.get(frame.vertex), depth.get(next)));
                }
            } else {
                stack.pop();
                if (frame.parent === null) continue;
                low.set(frame.parent, Math.min(low.get(frame.parent), low.get(frame.vertex)));
                if (low.get(frame.vertex) >= depth.get(frame.parent)) {
                    const block = [];
                    let edge;
                    do { edge = edgeStack.pop(); block.push(edge); } while (edge.id !== frame.edge.id);
                    blocks.push(block);
                }
            }
        }
    }
    return blocks;
}

function meshJunctions(root) {
    return root.components.flatMap((entry, index) => entry.nodes.length > 2 ? [index] : []);
}

export function hasMeshCore(root, graph, junctions = meshJunctions(root)) {
    if (junctions.length < MIN_MESH_JUNCTIONS) return false;
    return graphBlocks(graph ?? graphIncidence(root)).some(edges => {
        const vertices = new Set(edges.flatMap(({a, b}) => [a, b]));
        // External two-terminal leads can attach to the mesh. A junction in
        // a separate region needs its own placement, outside this board.
        return edges.length - vertices.size + 1 >= 2 && junctions.every(index => vertices.has(index));
    });
}

function automaticRegions(root, graph) {
    const groups = [];
    for (const edges of graphBlocks(graph)) {
        const vertices = new Set(edges.flatMap(edge => [edge.a, edge.b]));
        if (edges.length < vertices.size) continue;
        const members = new Set([...vertices].filter(vertex => vertex < root.components.length));
        // Regions sharing an articulation component must place that component once.
        for (let index = groups.length - 1; index >= 0; index--) {
            if ([...groups[index]].some(part => members.has(part))) {
                groups[index].forEach(part => members.add(part));
                groups.splice(index, 1);
            }
        }
        groups.push(members);
    }
    const loopGroupCount = groups.length;
    const used = new Set(groups.flatMap(group => [...group]));
    for (let index = 0; index < root.components.length; index++) {
        if (!used.has(index)) groups.push(new Set([index]));
    }
    return groups.map((members, index) => ({members: [...members], cyclic: index < loopGroupCount,
        neighbors: new Set()}));
}

function regionOrder(region, graph) {
    const members = new Set(region.members), seen = new Set(), order = [];
    const pending = [region.members[0]];
    while (pending.length) {
        const index = pending.pop();
        if (seen.has(index)) continue;
        seen.add(index);
        order.push(index);
        for (const terminals of graph.byNode.values()) {
            if (!terminals.some(terminal => terminal.index === index)) continue;
            for (const terminal of terminals) {
                if (members.has(terminal.index) && !seen.has(terminal.index)) pending.push(terminal.index);
            }
        }
    }
    return order;
}

function rectanglePoint(distance, side) {
    const d = distance % (4 * side);
    return d < side ? [0, side - d] : d < 2 * side ? [d - side, 0] :
        d < 3 * side ? [side, d - 2 * side] : [4 * side - d, side];
}

function automaticDirections(board) {
    const names = ['right', 'down', 'left', 'up'];
    const flow = AXES[names.indexOf(board.flow)], branch = AXES[names.indexOf(board.branches)];
    if (!flow || !branch || flow[0] * branch[0] + flow[1] * branch[1] !== 0 ||
        board.loopArrangement !== 'rectangular') {
        throw new TypeError('ORI automatic board needs perpendicular flow/branch directions and rectangular loop arrangement.');
    }
    return {flow, branch};
}

function automaticPositions(root, board, graph, geometry) {
    const regions = automaticRegions(root, graph), membership = new Map();
    regions.forEach((region, index) => region.members.forEach(part => membership.set(part, index)));
    for (const terminals of graph.byNode.values()) {
        const indices = [...new Set(terminals.map(terminal => membership.get(terminal.index)))];
        for (const a of indices) for (const b of indices) if (a !== b) regions[a].neighbors.add(b);
    }
    const source = membership.get(graph.byNode.get(root.externalNodes[0])?.[0]?.index) ?? 0;
    const levels = new Map(), queue = [source];
    levels.set(source, 0);
    for (let position = 0; position < queue.length; position++) {
        const index = queue[position];
        for (const next of regions[index].neighbors) {
            if (levels.has(next)) continue;
            levels.set(next, levels.get(index) + 1);
            queue.push(next);
        }
    }
    for (let index = 0; index < regions.length; index++) {
        if (!levels.has(index)) { levels.set(index, 0); queue.push(index); }
    }
    const sizes = regions.map(region => {
        const extent = Math.max(...region.members.map(index => {
            const entry = root.components[index];
            const b = geometry.packingBounds && geometry.preview ?
                geometry.packingBounds(geometry.preview(entry, 1, [0, 0], 0)) : geometry.symbol(entry).bounds;
            return Math.max(b[2] - b[0], b[3] - b[1]);
        }));
        const pitch = Math.ceil((extent + board.componentGap) / board.grid) * board.grid;
        const side = region.cyclic ? Math.ceil(region.members.length / 4) * pitch * 2 : 0;
        return {pitch, side, width: side + pitch, height: side + pitch};
    });
    const positions = new Map();
    let x = board.origin[0];
    const maxLevel = Math.max(...levels.values());
    for (let level = 0; level <= maxLevel; level++) {
        const indices = queue.filter(index => levels.get(index) === level);
        let y = board.origin[1];
        for (const index of indices) {
            const region = regions[index], size = sizes[index], order = regionOrder(region, graph);
            order.forEach((part, position) => {
                const point = region.cyclic ? rectanglePoint(size.side / 2 +
                    position * 4 * size.side / order.length, size.side) : [0, 0];
                positions.set(part, [snap(x + size.pitch / 2 + point[0], board.grid),
                    snap(y + size.pitch / 2 + point[1], board.grid)]);
            });
            y += size.height + board.branchGap;
        }
        x += Math.max(...indices.map(index => sizes[index].width), 0) + board.componentGap;
    }
    const {flow, branch} = automaticDirections(board);
    for (const [index, at] of positions) {
        const x = at[0] - board.origin[0], y = at[1] - board.origin[1];
        positions.set(index, [board.origin[0] + x * flow[0] + y * branch[0],
            board.origin[1] + x * flow[1] + y * branch[1]]);
    }
    regions.forEach((region, index) => { region.level = levels.get(index); });
    return {positions, regions};
}

function meshFaces(junctions, edges, root, geometry, mirrored) {
    const rotations = new Map();
    for (const index of junctions) {
        const symbol = geometry.symbol(root.components[index]);
        const center = [(symbol.bodyBounds[0] + symbol.bodyBounds[2]) / 2,
            (symbol.bodyBounds[1] + symbol.bodyBounds[3]) / 2];
        const incident = edges.filter(edge => edge.a === index || edge.b === index).sort((a, b) => {
            const portA = a.a === index ? a.portA : a.portB;
            const portB = b.a === index ? b.portA : b.portB;
            const pointA = symbol.ports[portA - 1], pointB = symbol.ports[portB - 1];
            return Math.atan2(pointA[1] - center[1], pointA[0] - center[0]) -
                Math.atan2(pointB[1] - center[1], pointB[0] - center[0]);
        });
        if (mirrored.has(index)) incident.reverse();
        rotations.set(index, incident.map(edge => edge.id));
    }
    const from = halfEdge => halfEdge % 2 ? edges[Math.floor(halfEdge / 2)].b : edges[Math.floor(halfEdge / 2)].a;
    const to = halfEdge => halfEdge % 2 ? edges[Math.floor(halfEdge / 2)].a : edges[Math.floor(halfEdge / 2)].b;
    const directedEdge = (edge, vertex) => edge.a === vertex ? edge.id * 2 : edge.id * 2 + 1;
    const visited = new Set(), faces = [];
    for (let halfEdge = 0; halfEdge < edges.length * 2; halfEdge++) {
        if (visited.has(halfEdge)) continue;
        const vertices = [], faceEdges = [];
        let current = halfEdge;
        while (!visited.has(current)) {
            visited.add(current);
            vertices.push(from(current));
            const edge = edges[Math.floor(current / 2)], vertex = to(current), order = rotations.get(vertex);
            faceEdges.push(edge.id);
            const next = order[(order.indexOf(edge.id) + 1) % order.length];
            current = directedEdge(edges[next], vertex);
        }
        if (current === halfEdge) faces.push({vertices, edges: faceEdges});
    }
    return faces;
}

function outranks(candidate, current) {
    const first = candidate.findIndex((value, index) => value !== current[index]);
    return first !== -1 && candidate[first] > current[first];
}

function meshBoundary(junctions, edges, root, geometry) {
    const candidates = [...junctions].filter(index => edges.filter(edge => edge.a === index || edge.b === index).length > 2);
    const externalNode = root.externalNodes[0];
    const externalOwner = externalNode === undefined ? null : root.components
        .flatMap((entry, index) => entry.nodes.map((node, port) => ({node, index, port: port + 1})))
        .find(terminal => terminal.node === externalNode && junctions.has(terminal.index));
    const touchesExternalPort = (face, mirrored) => {
        if (!externalOwner) return false;
        const symbol = geometry.symbol(root.components[externalOwner.index]);
        const center = [(symbol.bodyBounds[0] + symbol.bodyBounds[2]) / 2,
            (symbol.bodyBounds[1] + symbol.bodyBounds[3]) / 2];
        const order = symbol.ports.map((point, port) => ({port: port + 1,
            angle: Math.atan2(point[1] - center[1], point[0] - center[0])}))
            .sort((a, b) => a.angle - b.angle).map(item => item.port);
        if (mirrored.has(externalOwner.index)) order.reverse();
        for (let position = 0; position < face.vertices.length; position++) {
            if (face.vertices[position] !== externalOwner.index) continue;
            const incoming = edges[face.edges[(position + face.edges.length - 1) % face.edges.length]];
            const outgoing = edges[face.edges[position]];
            const portAt = edge => edge.a === externalOwner.index ? edge.portA : edge.portB;
            let index = order.indexOf(portAt(incoming));
            const end = order.indexOf(portAt(outgoing));
            while (index !== end) {
                index = (index + 1) % order.length;
                if (order[index] === externalOwner.port) return true;
            }
        }
        return false;
    };
    const score = mirrored => {
        const faces = meshFaces(junctions, edges, root, geometry, mirrored);
        let outer = null, rank = [faces.length, 0, 0, 0];
        for (const face of faces) {
            const count = face.vertices.length;
            if (count < MIN_MESH_JUNCTIONS || new Set(face.vertices).size !== count) continue;
            const weight = face.edges.reduce((sum, edge) => sum + edges[edge].parts.length + 1, 0);
            // A port bordering a smaller interior face cannot make that face the mesh boundary.
            const candidate = [faces.length, count, Number(touchesExternalPort(face, mirrored)), weight];
            if (outranks(candidate, rank)) {
                outer = face;
                rank = candidate;
            }
        }
        return {outer, rank};
    };
    let selected = new Set(), best = score(selected);
    const consider = mirrored => {
        const next = score(mirrored);
        if (!outranks(next.rank, best.rank)) return false;
        selected = mirrored;
        best = next;
        return true;
    };
    if (candidates.length <= 12) {
        for (let mask = 1; mask < 2 ** candidates.length; mask++) {
            consider(new Set(candidates.filter((_, index) => mask & 1 << index)));
        }
    } else {
        let changed = true;
        while (changed) {
            changed = false;
            for (const index of candidates) {
                const mirrored = new Set(selected);
                if (mirrored.has(index)) mirrored.delete(index);
                else mirrored.add(index);
                if (consider(mirrored)) changed = true;
            }
        }
    }
    return best.outer;
}

function meshPositions(root, board, graph, geometry) {
    const junctionIndices = meshJunctions(root);
    if (!hasMeshCore(root, graph, junctionIndices)) return null;
    const regions = automaticRegions(root, graph), junctions = new Set(junctionIndices);
    const extents = root.components.map(entry => {
        const preview = geometry.preview?.(entry, 1, [0, 0], 0);
        const bounds = preview && geometry.packingBounds ? geometry.packingBounds(preview) : geometry.symbol(entry).bounds;
        return Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
    });
    const pitch = Math.ceil((Math.max(...extents) + board.componentGap + 2 * board.wireBoxLength) /
        board.grid) * board.grid;
    const edges = [], seen = new Set();
    for (const start of junctions) for (let startPort = 0; startPort < root.components[start].nodes.length; startPort++) {
        let node = root.components[start].nodes[startPort];
        let terminal = graph.byNode.get(node)?.find(item => item.index !== start);
        const chain = [];
        while (terminal) {
            if (junctions.has(terminal.index)) {
                const forward = `${start}:${startPort}|${chain.join(',')}|${terminal.index}:${terminal.port - 1}`;
                const reverse = `${terminal.index}:${terminal.port - 1}|${chain.slice().reverse().join(',')}|${start}:${startPort}`;
                const key = forward < reverse ? forward : reverse;
                if (!seen.has(key)) {
                    seen.add(key);
                    edges.push({a: start, b: terminal.index, portA: startPort + 1, portB: terminal.port,
                        parts: chain.slice()});
                }
                break;
            }
            const entry = root.components[terminal.index];
            if (entry.nodes.length !== 2 || chain.includes(terminal.index)) break;
            chain.push(terminal.index);
            node = entry.nodes[terminal.port === 1 ? 1 : 0];
            terminal = graph.byNode.get(node)?.find(item => item.index !== terminal.index);
        }
    }
    if (!edges.length) return null;
    const adjacent = new Map([...junctions].map(index => [index, []]));
    edges.forEach((edge, index) => {
        edge.id = index;
        adjacent.get(edge.a).push(edge);
        adjacent.get(edge.b).push(edge);
    });
    const positions = new Map(), outer = meshBoundary(junctions, edges, root, geometry);
    if (!outer) return null;
    const cycle = {...outer, edges: outer.edges.map(id => edges[id])};
    const externalOwner = graph.byNode.get(root.externalNodes[0])?.find(item => junctions.has(item.index));
    if (externalOwner) {
        const start = cycle.vertices.indexOf(externalOwner.index);
        if (start >= 0) {
            cycle.vertices = cycle.vertices.slice(start).concat(cycle.vertices.slice(0, start));
            cycle.edges = cycle.edges.slice(start).concat(cycle.edges.slice(0, start));
        }
    }
    const weights = cycle.edges.map(edge => edge.parts.length + 1);
    const perimeter = weights.reduce((sum, value) => sum + value * pitch, 0);
    const width = perimeter * 0.3, height = perimeter * 0.2, boundary = new Set(cycle.vertices);
    const pointOnRectangle = distance => {
        const d = distance % perimeter;
        if (d <= width) return [board.origin[0] + d, board.origin[1]];
        if (d <= width + height) return [board.origin[0] + width, board.origin[1] + d - width];
        if (d <= 2 * width + height) return [board.origin[0] + 2 * width + height - d,
            board.origin[1] + height];
        return [board.origin[0], board.origin[1] + perimeter - d];
    };
    let distance = 0;
    cycle.vertices.forEach((index, position) => {
        positions.set(index, pointOnRectangle(distance).map(value => snap(value, board.grid)));
        distance += weights[position] * pitch;
    });
    const interior = [...junctions].filter(index => !boundary.has(index));
    const center = [board.origin[0] + width / 2, board.origin[1] + height / 2];
    interior.forEach(index => positions.set(index, center.slice()));
    for (let iteration = 0; iteration < 500; iteration++) {
        let change = 0;
        for (const index of interior) {
            const neighbors = adjacent.get(index).map(edge => positions.get(edge.a === index ? edge.b : edge.a))
                .filter(Boolean);
            if (!neighbors.length) continue;
            const next = [0, 1].map(axis => neighbors.reduce((sum, point) => sum + point[axis], 0) / neighbors.length);
            change = Math.max(change, Math.hypot(next[0] - positions.get(index)[0], next[1] - positions.get(index)[1]));
            positions.set(index, next);
        }
        if (change < 0.1) break;
    }
    for (const edge of edges) {
        const a = positions.get(edge.a), b = positions.get(edge.b);
        if (!a || !b) continue;
        edge.parts.forEach((part, index) => {
            const fraction = (index + 1) / (edge.parts.length + 1);
            positions.set(part, [snap(a[0] + (b[0] - a[0]) * fraction, board.grid),
                snap(a[1] + (b[1] - a[1]) * fraction, board.grid)]);
        });
    }
    for (let index = 0; index < root.components.length; index++) {
        if (positions.has(index)) continue;
        const neighbor = root.components[index].nodes.flatMap(node => graph.byNode.get(node) || [])
            .find(terminal => terminal.index !== index && positions.has(terminal.index));
        if (neighbor) positions.set(index, [positions.get(neighbor.index)[0] + pitch,
            positions.get(neighbor.index)[1] + pitch]);
    }
    if (positions.size !== root.components.length) return null;
    return {positions, regions};
}

function terminalDirection(symbol, port) {
    const point = symbol.ports[port - 1], inside = terminalLeadPoint(symbol, port);
    if (inside) return [Math.sign(point[0] - inside[0]), Math.sign(point[1] - inside[1])];
    const center = [(symbol.bodyBounds[0] + symbol.bodyBounds[2]) / 2,
        (symbol.bodyBounds[1] + symbol.bodyBounds[3]) / 2];
    const delta = [point[0] - center[0], point[1] - center[1]];
    return Math.abs(delta[0]) >= Math.abs(delta[1]) ? [Math.sign(delta[0]) || 1, 0] : [0, Math.sign(delta[1])];
}

function automaticPlacement(root, index, positions, graph, board, geometry) {
    const entry = root.components[index], symbol = geometry.symbol(entry), center = positions.get(index);
    const bodyCenter = [(symbol.bodyBounds[0] + symbol.bodyBounds[2]) / 2,
        (symbol.bodyBounds[1] + symbol.bodyBounds[3]) / 2];
    let best = null;
    const preference = symbol.automatic;
    const horizontalMirrors = preference?.mirrorX === false ? [false] : [false, true];
    const verticalMirrors = preference?.mirrorY === false ? [false] : [false, true];
    const lead = terminalDirection(symbol, 1);
    for (const mirrorX of horizontalMirrors) for (const mirrorY of verticalMirrors) {
        for (const angle of preference?.rotations || [0, 90, 180, 270]) {
            if (!matchesTerminalOrientation(entry, rotate(lead, angle, mirrorX, mirrorY))) continue;
            let score = 0;
            entry.nodes.forEach((node, port) => {
                const outward = rotate(terminalDirection(symbol, port + 1), angle, mirrorX, mirrorY);
                const neighbors = graph.byNode.get(node).filter(terminal => terminal.index !== index);
                for (const neighbor of neighbors) {
                    const target = positions.get(neighbor.index);
                    const delta = [target[0] - center[0], target[1] - center[1]], length = Math.hypot(...delta);
                    if (length) score += (outward[0] * delta[0] + outward[1] * delta[1]) / length;
                }
                const external = root.externalNodes.indexOf(node);
                if (external !== -1) {
                    const flow = automaticDirections(board).flow;
                    score += (external === 0 ? -1 : 1) * (outward[0] * flow[0] + outward[1] * flow[1]) * 3;
                }
            });
            if (best && best.score >= score) continue;
            const delta = rotate([symbol.ports[0][0] - bodyCenter[0], symbol.ports[0][1] - bodyCenter[1]],
                angle, mirrorX, mirrorY);
            best = {score, angle, mirrorX, mirrorY,
                at: [snap(center[0] + delta[0], board.grid), snap(center[1] + delta[1], board.grid)]};
        }
    }
    if (!best) throw new RangeError('ORI cannot satisfy the orientation constraint for ' + entry.part.symbol + '.');
    const placement = geometry.placement(entry, 1, best.at, best.angle, best.mirrorY, best.mirrorX);
    placement.boardTile = {kind: 'component', role: 'automaticPart', id: `part:${index}`};
    return placement;
}

function placementBounds(placement, symbol) {
    const source = symbol.ports[placement.sourcePort - 1];
    const [x1, y1, x2, y2] = symbol.bounds;
    const corners = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(point => {
        const v = rotate([point[0] - source[0], point[1] - source[1]], placement.rotation,
            placement.mirrorX, placement.mirrorY);
        return [v[0] + placement.at[0], v[1] + placement.at[1]];
    });
    return [Math.min(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1])),
        Math.max(...corners.map(p => p[0])), Math.max(...corners.map(p => p[1]))];
}

function boundsOverlap(a, b, clearance) {
    return a[0] < b[2] + clearance && a[2] > b[0] - clearance &&
        a[1] < b[3] + clearance && a[3] > b[1] - clearance;
}

function placedTerminalDirection(placement, symbol, port) {
    return rotate(terminalDirection(symbol, port), placement.rotation, placement.mirrorX, placement.mirrorY);
}

// Packing supplies initial ordering and orientation. Connected, uniquely opposed
// terminals supply electrical axes; their label widths cannot break those axes.
function alignAutomaticRuns(root, placements, graph, board, geometry, regions) {
    const entries = placements.map((placement, index) => ({part: root.components[index].part,
        preview: {...placement, at: [0, 0], ports: placement.ports.map(port => ({...port,
            at: port.at.map((value, axis) => value - placement.at[axis])}))}}));
    const anchor = entries.length;
    const state = {count: anchor + 1, equalities: [[], []], minima: [[], []]};
    const bounds = entries.map(entry => geometry.bounds(entry.preview));
    let aligned = false;
    for (const terminals of graph.byNode.values()) {
        const ends = terminals.map(terminal => ({...terminal,
            direction: placedTerminalDirection(placements[terminal.index], geometry.symbol(root.components[terminal.index]), terminal.port)}));
        for (const axis of [0, 1]) {
            const forward = ends.filter(end => end.direction[axis] === 1);
            const backward = ends.filter(end => end.direction[axis] === -1);
            // Multiple leads leaving in the same direction describe a fanout,
            // not a unique straight run. Perpendicular branches remain free.
            if (forward.length !== 1 || backward.length !== 1) continue;
            const a = forward[0], b = backward[0];
            if (a.index === b.index) continue;
            const pa = placements[a.index].ports[a.port - 1], pb = placements[b.index].ports[b.port - 1];
            if (pb.at[axis] <= pa.at[axis]) continue; // Preserve genuine returns/turns.
            const across = 1 - axis;
            const la = entries[a.index].preview.ports[a.port - 1].at;
            const lb = entries[b.index].preview.ports[b.port - 1].at;
            state.equalities[across].push({a: a.index, b: b.index, gap: la[across] - lb[across]});
            state.minima[axis].push({a: a.index, b: b.index, gap: Math.ceil(Math.max(
                bounds[a.index][axis + 2] - bounds[b.index][axis] + board.clearance,
                la[axis] - lb[axis] + 2 * board.wireBoxLength) / board.grid) * board.grid});
            aligned = true;
        }
    }
    if (!aligned) return placements;
    const initial = {...state, minima: state.minima.map((rows, axis) => rows.concat(
        placements.map((part, index) => ({a: anchor, b: index, gap: part.at[axis]}))))};
    const separated = separateComponents(initial, entries, geometry).placements;
    // A loop is a previously arranged biconnected region, not free whitespace.
    // Compact between regions while retaining each loop's internal embedding.
    const membership = new Map();
    for (const region of regions) {
        region.members.forEach(index => membership.set(index, region));
        if (!region.cyclic) continue;
        const a = region.members[0];
        for (const b of region.members.slice(1)) for (const axis of [0, 1]) {
            state.equalities[axis].push({a, b, gap: separated[b].at[axis] - separated[a].at[axis]});
        }
    }
    const flow = automaticDirections(board).flow, axis = flow[0] ? 0 : 1;
    for (const terminals of graph.byNode.values()) for (const a of terminals) for (const b of terminals) {
        if (membership.get(a.index).level >= membership.get(b.index).level) continue;
        const [from, to] = flow[axis] > 0 ? [a.index, b.index] : [b.index, a.index];
        state.minima[axis].push({a: from, b: to,
            gap: Math.ceil((bounds[from][axis + 2] - bounds[to][axis] + board.clearance) / board.grid) * board.grid});
    }
    return compactComponents(state, entries, geometry, separated, board.origin, board.grid);
}

// A terminal attachment is a local relation, not the next signal-flow column.
// Use canonical lead vectors and bounds, independent of device or node names.
function placeLocalTerminations(root, placements, graph, board, geometry) {
    const moved = new Set();
    for (let index = 0; index < root.components.length; index++) {
        const entry = root.components[index], symbol = geometry.symbol(entry);
        if (entry.nodes.length < 2) continue;
        const parent = placements[index];
        for (const port of parent.ports) {
            const terminals = graph.byNode.get(port.node);
            if (root.externalNodes.includes(port.node) || terminals.length !== 2) continue;
            const other = terminals.find(terminal => terminal.index !== index);
            if (!other || moved.has(other.index) || root.components[other.index].nodes.length !== 1) continue;
            const childEntry = root.components[other.index], childSymbol = geometry.symbol(childEntry);
            const direction = rotate(terminalDirection(symbol, port.port), parent.rotation, parent.mirrorX, parent.mirrorY);
            const envelopes = geometry.clearanceEnvelopes || (part => [(geometry.packingBounds || geometry.bounds)(part)]);
            const obstacles = placements.flatMap((placement, obstacle) => obstacle === other.index ? [] : envelopes(placement));
            let selected = null;
            for (let distance = 2 * board.wireBoxLength; distance <= board.routingMargin + board.componentGap && !selected;
                distance += board.grid) {
                const at = port.at.map((value, axis) => value + direction[axis] * distance);
                for (const angle of [0, 90, 180, 270]) {
                    if (!same(rotate(terminalDirection(childSymbol, 1), angle, false, false), direction.map(value => -value))) continue;
                    const candidate = (geometry.preview || geometry.placement)(childEntry, 1, at, angle);
                    if (!envelopes(candidate).some(bounds => obstacles.some(obstacle => boundsOverlap(bounds, obstacle, board.clearance)))) {
                        candidate.boardTile = placements[other.index].boardTile;
                        candidate.id = placements[other.index].id;
                        selected = candidate; break;
                    }
                }
            }
            if (selected) { placements[other.index] = selected; moved.add(other.index); }
        }
    }
}

function automaticExternalPort(owner, index, board) {
    const outward = owner.escape.map((value, axis) => Math.sign(value - owner.at[axis]));
    const flow = automaticDirections(board).flow.map(value => value * (index === 0 ? -1 : 1));
    const direction = owner.externalPorts === 'flow' ? flow : outward;
    // Preserve a straight departure from the canonical terminal before a turn.
    const start = same(direction, outward) ? owner.at : owner.escape;
    return {port: index + 1, node: owner.node,
        at: start.map((value, axis) => value + direction[axis] * board.externalPortLead)};
}

function automaticClearanceEnvelopes(root, board, geometry, placement) {
    const boxes = geometry.clearanceEnvelopes ? geometry.clearanceEnvelopes(placement) :
        [(geometry.packingBounds || geometry.bounds)(placement)];
    const symbol = geometry.symbol({part: placement.part, nodes: placement.ports});
    for (const port of placement.ports) {
        const index = root.externalNodes.indexOf(port.node);
        if (index === -1) continue;
        const normal = placedTerminalDirection(placement, symbol, port.port);
        const escape = port.at.map((value, axis) => value + normal[axis] * board.wireBoxLength);
        const external = automaticExternalPort({...port, escape, externalPorts: symbol.automatic?.externalPorts}, index, board);
        for (const [a, b] of [[port.at, escape], [escape, external.at]]) {
            boxes.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]);
        }
    }
    return boxes;
}

function heapPush(heap, item) {
    heap.push(item);
    let i = heap.length - 1;
    while (i) {
        const parent = Math.floor((i - 1) / 2);
        if (heap[parent].score <= item.score) break;
        heap[i] = heap[parent]; i = parent;
    }
    heap[i] = item;
}

function heapPop(heap) {
    const first = heap[0], last = heap.pop();
    if (heap.length) {
        let i = 0;
        while (2 * i + 1 < heap.length) {
            let child = 2 * i + 1;
            if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++;
            if (heap[child].score >= last.score) break;
            heap[i] = heap[child]; i = child;
        }
        heap[i] = last;
    }
    return first;
}

function blocked(point, bounds, clearance) {
    return bounds.some(box => point[0] > box[0] - clearance && point[0] < box[2] + clearance &&
        point[1] > box[1] - clearance && point[1] < box[3] + clearance);
}

function simplifyRoute(points) {
    return points.filter((point, index) => !index || index === points.length - 1 ||
        (point[0] - points[index - 1][0]) * (points[index + 1][1] - point[1]) !==
        (point[1] - points[index - 1][1]) * (points[index + 1][0] - point[0]));
}

export function automaticRoute(start, finish, bounds, obstacles, occupied, node, board) {
    if (same(start, finish)) return [start];
    const points = [start, finish].concat(bounds.flatMap(box => [[box[0], box[1]], [box[2], box[3]]]));
    const min = [0, 1].map(axis => Math.floor((Math.min(...points.map(p => p[axis])) - board.routingMargin) / board.grid) * board.grid);
    const max = [0, 1].map(axis => Math.ceil((Math.max(...points.map(p => p[axis])) + board.routingMargin) / board.grid) * board.grid);
    const requested = (board.requiredDirections || []).map(vector => AXES.findIndex(axis => same(axis, vector)));
    const runSteps = Math.ceil((board.requiredRunLength || board.grid) / board.grid);
    const key = (point, direction, matched, run) => requested.length ?
        `${point[0]},${point[1]},${direction},${matched},${run}` : `${point[0]},${point[1]},${direction}`;
    const initialDirection = board.startDirection ? AXES.findIndex(axis => same(axis, board.startDirection)) : -1;
    const finishDirection = board.finishDirection ? AXES.findIndex(axis => same(axis, board.finishDirection)) : -1;
    const startKey = key(start, initialDirection, 0, 0), queue = [];
    const best = new Map([[startKey, 0]]), previous = new Map();
    heapPush(queue, {point: start, cost: 0, score: 0, direction: initialDirection, matched: 0, run: 0, key: startKey});
    while (queue.length) {
        const item = heapPop(queue), currentKey = item.key;
        if (item.cost !== best.get(currentKey)) continue;
        if (item.point[0] === finish[0] && item.point[1] === finish[1]) {
            const path = [finish];
            for (let current = currentKey; previous.has(current);) {
                const prior = previous.get(current);
                current = prior.key;
                path.push(prior.point);
            }
            return simplifyRoute(path.reverse());
        }
        AXES.forEach((direction, index) => {
            const point = [item.point[0] + direction[0] * board.grid, item.point[1] + direction[1] * board.grid];
            if (board.strictTerminalDirections &&
                (same(point, start) || (item.direction !== -1 && index === (item.direction + 2) % 4) ||
                (currentKey === startKey && index !== initialDirection) ||
                (same(point, finish) && finishDirection !== -1 && index !== finishDirection))) return;
            const pointKey = point.join(',');
            if (point.some((value, axis) => value < min[axis] || value > max[axis]) ||
                blocked(point, bounds, board.clearance) ||
                !same(point, finish) && obstacles.has(pointKey)) return;
            const axis = direction[0] ? 1 : 2;
            if ([point, item.point].some(at => [...(occupied.get(at.join(',')) || [])].some(([id, mask]) =>
                id !== node && (board.allowCrossings === false || mask & axis || mask === 3)))) return;
            // An authored direction counts once per uninterrupted run, after
            // enough steps to make the attempted leg visible in the drawing.
            const requestPending = item.matched < requested.length;
            const preceding = index === item.direction ? item.run : 0;
            const run = requestPending ? Math.min(runSteps, preceding + 1) : 0;
            const matched = item.matched + Number(index === requested[item.matched] &&
                preceding < runSteps && run === runSteps);
            if (same(point, finish) && matched !== requested.length) return;
            const nextKey = key(point, index, matched, matched === requested.length ? 0 : run);
            const cost = item.cost + board.grid + (item.direction !== -1 && item.direction !== index ? board.bendCost : 0) +
                (same(point, finish) && finishDirection !== -1 && index !== finishDirection ? board.bendCost : 0);
            if (best.has(nextKey) && best.get(nextKey) <= cost) return;
            best.set(nextKey, cost); previous.set(nextKey, {key: currentKey, point: item.point});
            heapPush(queue, {point, cost, direction: index, matched, run,
                score: cost + Math.abs(point[0] - finish[0]) + Math.abs(point[1] - finish[1]), key: nextKey});
        });
    }
    throw new RangeError('ORI could not route an automatic board connection.');
}

export function recordBoardRoute(points, node, occupied, grid) {
    for (let index = 1; index < points.length; index++) {
        const a = points[index - 1], b = points[index];
        const axis = a[0] === b[0] ? 2 : 1;
        const length = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        for (let step = 0; step <= length; step += grid) {
            const at = [a[0] + Math.sign(b[0] - a[0]) * step, a[1] + Math.sign(b[1] - a[1]) * step];
            const key = at.join(',');
            if (!occupied.has(key)) occupied.set(key, new Map());
            const ids = occupied.get(key);
            ids.set(node, (ids.get(node) || 0) | axis);
        }
    }
}

export function graphWireBoxes(result, node, points, board, id) {
    const path = simplifyRoute(points.filter((point, index) => !index || !same(point, points[index - 1])));
    if (path.length < 2) return;
    // Reserve a corner box at each bend; ordinary wires separate corners from symbols.
    const starts = path.map(point => point.slice()), ends = path.map(point => point.slice());
    for (let i = 1; i < path.length - 1; i++) {
        const before = path[i - 1], at = path[i], after = path[i + 1];
        const reach = Math.min(board.cornerSize,
            (Math.abs(at[0] - before[0]) + Math.abs(at[1] - before[1])) / 3,
            (Math.abs(after[0] - at[0]) + Math.abs(after[1] - at[1])) / 3);
        const distance = Math.floor(reach / board.grid) * board.grid;
        if (!distance) continue;
        const entry = at.map((value, axis) => value - Math.sign(value - before[axis]) * distance);
        const exit = at.map((value, axis) => value + Math.sign(after[axis] - value) * distance);
        ends[i] = entry; starts[i] = exit;
        const tile = {kind: 'cornerWire', id: `${id}:corner:${i}`, length: distance * 2};
        result.wires.push({node, points: [entry, at], boardTile: tile}, {node, points: [at, exit], boardTile: tile});
    }
    for (let i = 0; i < path.length - 1; i++) {
        const a = starts[i], b = ends[i + 1];
        const length = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
        if (length) result.wires.push({node, points: [a, b], boardTile: {kind: 'wire', id: `${id}:${i}`, length}});
    }
}

function automaticJunctions(wires, grid) {
    const nodes = new Map();
    for (const wire of wires) {
        if (!nodes.has(wire.node)) nodes.set(wire.node, new Map());
        const points = nodes.get(wire.node), [a, b] = wire.points;
        const length = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        for (let step = 0; step < length; step += grid) {
            const from = a.map((value, axis) => value + Math.sign(b[axis] - value) * step);
            const to = a.map((value, axis) => value + Math.sign(b[axis] - value) * (step + grid));
            for (const [p, q] of [[from, to], [to, from]]) {
                const key = p.join(',');
                if (!points.has(key)) points.set(key, new Set());
                points.get(key).add(q.join(','));
            }
        }
    }
    return [...nodes].flatMap(([node, points]) => [...points].flatMap(([key, neighbors]) =>
        neighbors.size > 2 ? [{node, at: key.split(',').map(Number)}] : []));
}

export function layoutAutomaticBoard(root, definition, geometry) {
    const {board} = definition;
    const graph = graphIncidence(root);
    if (!root.components.length || root.externalNodes.some(node => !graph.byNode.has(node))) {
        throw new TypeError('ORI needs component terminals for each external node.');
    }
    const layoutRoot = root;
    const mesh = definition.layout === 'mesh' ? meshPositions(layoutRoot, board, graph, geometry) : null;
    const {positions, regions} = mesh ?? automaticPositions(layoutRoot, board, graph, geometry);
    const ordered = [...positions.keys()].sort((a, b) => positions.get(a)[0] - positions.get(b)[0] ||
        positions.get(a)[1] - positions.get(b)[1] || a - b);
    const byIndex = new Map(ordered.map(index => [index,
        automaticPlacement(layoutRoot, index, positions, graph, board, geometry)]));
    const packingGeometry = {...geometry,
        clearanceEnvelopes: automaticClearanceEnvelopes.bind(null, layoutRoot, board, geometry)};
    const initialPlacements = root.components.map((_, index) => byIndex.get(index));
    const placements = mesh ? initialPlacements : alignAutomaticRuns(layoutRoot, initialPlacements,
        graph, board, packingGeometry, regions);
    placeLocalTerminations(layoutRoot, placements, graph, board, packingGeometry);
    const bounds = placements.flatMap((placement, index) => geometry.occupiedBounds ? geometry.occupiedBounds(placement) :
        [placementBounds(placement, geometry.symbol(root.components[index])),
            ...(geometry.captionBounds ? [geometry.captionBounds(placement)] : [])]);
    const result = {grid: board.grid, placements, wires: [], nodePoints: new Map(), externalPorts: [],
        regions: regions.filter(region => region.cyclic).map(region => ({kind: 'loop', components: region.members.map(index => index + 1)}))};
    const terminals = new Map();
    placements.forEach((placement, index) => placement.ports.forEach(port => {
        const direction = rotate(terminalDirection(geometry.symbol(root.components[index]), port.port),
            placement.rotation, placement.mirrorX, placement.mirrorY);
        if (!terminals.has(port.node)) terminals.set(port.node, []);
        terminals.get(port.node).push({...port, component: index,
            externalPorts: geometry.symbol(root.components[index]).automatic?.externalPorts,
            escape: port.at.map((value, axis) => value + direction[axis] * board.wireBoxLength)});
    }));
    root.externalNodes.forEach((node, index) => {
        const owner = terminals.get(node)[0];
        const port = automaticExternalPort(owner, index, board);
        result.externalPorts.push(port);
        terminals.get(node).push({...port, external: true, escape: port.at});
    });
    const obstacles = new Map();
    for (const [node, ends] of terminals) for (const terminal of ends) {
        for (const point of [terminal.at, terminal.escape]) obstacles.set(point.join(','), node);
    }
    const occupied = new Map();
    for (const [node, ends] of terminals) {
        const connections = mesh ? ends.filter(end => end.component !== undefined) : ends;
        const excluded = new Set([...obstacles].filter(([, id]) => id !== node).map(([key]) => key));
        for (let index = 1; index < connections.length; index++) {
            const a = connections[0], b = connections[index];
            let routed;
            try { routed = automaticRoute(a.escape, b.escape, bounds, excluded, occupied, node, board); }
            catch (error) {
                if (!(error instanceof RangeError)) throw error;
                throw new RangeError(`ORI could not route node ${String(node)} from ${a.escape} to ${b.escape}.`,
                    {cause: error});
            }
            const points = [a.at, ...routed, b.at];
            recordBoardRoute(points, node, occupied, board.grid);
            graphWireBoxes(result, node, points, board, `net:${node}:${index}`);
        }
    }
    if (mesh) for (const [node, ends] of terminals) {
        const owner = ends.find(end => end.component !== undefined);
        if (!owner) continue;
        const excluded = new Set([...obstacles].filter(([, id]) => id !== node).map(([key]) => key));
        for (const external of ends.filter(end => end.external)) {
            const routed = automaticRoute(owner.escape, external.at, bounds, excluded, occupied, node, board);
            const points = [owner.at, ...routed, external.at];
            recordBoardRoute(points, node, occupied, board.grid);
            graphWireBoxes(result, node, points, board, `external:${external.port}`);
        }
    }
    for (const node of terminals.keys()) {
        const wires = result.wires.filter(wire => wire.node === node && wire.boardTile.kind === 'wire')
            .sort((a, b) => b.boardTile.length - a.boardTile.length);
        let point = null;
        for (const wire of wires) {
            const [a, b] = wire.points, length = wire.boardTile.length;
            for (let offset = 0; offset <= length && !point; offset += board.grid) {
                const step = Math.min(length, Math.max(0, snap(length / 2, board.grid) +
                    (offset % (2 * board.grid) ? -offset : offset)));
                const candidate = a.map((value, axis) => value + Math.sign(b[axis] - value) * step);
                if ([...(occupied.get(candidate.join(',')) || [])].every(([id]) => id === node)) point = candidate;
            }
            if (point) break;
        }
        if (!point) throw new RangeError('ORI could not place a node dot clear of other connections.');
        result.nodePoints.set(node, point);
    }
    result.junctions = automaticJunctions(result.wires, board.grid);
    result.crossings = [...occupied].filter(([, ids]) => ids.size > 1)
        .map(([key]) => key.split(',').map(Number));
    return result;
}
