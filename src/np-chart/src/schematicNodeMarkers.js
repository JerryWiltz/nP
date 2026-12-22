// Modified: 2026-12-20
// Final node-marker selection uses complete routes, after composition/reflection.
// Wire points retain layout traversal direction; this is not current direction.

function pointKey(point) {
    return point.join(',');
}

export function wireJunctions(wires, terminals) {
    const byNode = new Map();
    for (const {node, points} of wires) {
        if (!byNode.has(node)) byNode.set(node, {segments: [[], []], candidates: new Map(), contacts: new Map()});
        const {segments, candidates} = byNode.get(node);
        for (let index = 1; index < points.length; index++) {
            const a = points[index - 1], b = points[index];
            const axis = a[0] === b[0] ? 1 : 0;
            if (a[axis] === b[axis]) continue;
            segments[axis].push({fixed: a[1 - axis], lo: Math.min(a[axis], b[axis]), hi: Math.max(a[axis], b[axis])});
            for (const point of [a, b]) candidates.set(pointKey(point), point);
        }
    }
    for (const {node, at, inward} of terminals) {
        const contacts = byNode.get(node)?.contacts;
        if (!contacts) continue;
        const key = pointKey(at);
        if (!contacts.has(key)) contacts.set(key, []);
        contacts.get(key).push(inward);
    }
    const junctions = [];
    for (const [node, {segments, candidates, contacts}] of byNode) {
        const [horizontal, vertical] = segments;
        if ((!horizontal.length || !vertical.length) && !contacts.size) continue;
        for (const h of horizontal) for (const v of vertical) {
            if (h.lo <= v.fixed && v.fixed <= h.hi && v.lo <= h.fixed && h.fixed <= v.hi) {
                const at = [v.fixed, h.fixed];
                candidates.set(pointKey(at), at);
            }
        }
        for (const at of candidates.values()) {
            // Count directions along the same conductor. Overlapping pieces
            // contribute one lead each. A tap can meet a symbol lead directly.
            const directions = contacts.get(pointKey(at)) ?? [];
            const leads = directions.filter(([x, y]) => !x || !y);
            // A diagonal lead from a rotated symbol contributes one contact.
            let count = new Set(directions.filter(([x, y]) => x && y).map(pointKey)).size;
            for (const axis of [0, 1]) {
                const along = at[axis], across = at[1 - axis];
                const active = segments[axis].filter(({fixed, lo, hi}) => fixed === across && lo <= along && along <= hi);
                if (active.some(({lo}) => lo < along) || leads.some(direction => direction[axis] < 0)) count++;
                if (active.some(({hi}) => along < hi) || leads.some(direction => direction[axis] > 0)) count++;
            }
            if (count > 2) junctions.push({node, at});
        }
    }
    return junctions;
}

export function anchorJunctionNodeMarkers(nodePoints, junctions) {
    const closest = new Map();
    for (const {node, at} of junctions) {
        const preferred = nodePoints.get(node) ?? at;
        const distance = Math.hypot(at[0] - preferred[0], at[1] - preferred[1]);
        if (!closest.has(node) || distance < closest.get(node).distance) closest.set(node, {at, distance});
    }
    for (const [node, {at}] of closest) nodePoints.set(node, at);
}

function wireOrder(a, b) {
    const left = a.wire.boardTile?.id || '', right = b.wire.boardTile?.id || '';
    return left.localeCompare(right, 'en', {numeric: true}) || a.index - b.index;
}

function incomingCornerWires(wires) {
    const outgoing = new Map(), incoming = new Set();
    const edges = wires.map((wire, index) => ({wire, index})).sort(wireOrder);
    for (const edge of edges) {
        const from = pointKey(edge.wire.points[0]), to = pointKey(edge.wire.points.at(-1));
        if (!outgoing.has(from)) outgoing.set(from, []);
        outgoing.get(from).push(edge);
        incoming.add(to);
    }
    const roots = [...outgoing.keys()].filter(key => !incoming.has(key));
    // Several outgoing paths share one electrical node. Use stable board-tile
    // order to break ties, including closed routes that have no unique start.
    const starts = roots.length ? roots : [pointKey(edges[0].wire.points[0])];
    const pending = starts.flatMap(key => outgoing.get(key).map(edge => ({edge, previous: null}))).reverse();
    const visited = new Set(), selected = new Set(), candidates = [];
    while (pending.length) {
        const {edge, previous} = pending.pop();
        if (visited.has(edge.index)) continue;
        visited.add(edge.index);
        const corner = edge.wire.boardTile?.kind === 'cornerWire';
        if (corner && previous && !selected.has(previous.index)) {
            selected.add(previous.index);
            candidates.push(previous.wire);
        }
        const next = outgoing.get(pointKey(edge.wire.points.at(-1))) || [];
        for (let index = next.length - 1; index >= 0; index--) {
            pending.push({edge: next[index], previous: corner ? null : edge});
        }
    }
    return candidates;
}

function distanceToSegment(point, start, end) {
    return Math.hypot(...point.map((value, axis) =>
        value - Math.min(Math.max(value, Math.min(start[axis], end[axis])), Math.max(start[axis], end[axis]))));
}

function clearMarkerPoint(point, node, result, grid) {
    // Keep the four-unit marker away from terminals and other nets, including
    // a crossing that would otherwise falsely suggest an electrical junction.
    const terminals = result.placements.flatMap(part => part.ports).concat(result.externalPorts);
    if (terminals.some(port => Math.hypot(point[0] - port.at[0], point[1] - port.at[1]) < grid)) return false;
    return result.wires.every(wire => wire.node === node || wire.points.slice(1).every((end, index) =>
        distanceToSegment(point, wire.points[index], end) >= grid));
}

function markerOnWire(wire, result, grid) {
    const [start, end] = wire.points;
    const length = Math.abs(end[0] - start[0]) + Math.abs(end[1] - start[1]);
    const steps = Math.round(length / grid), middle = Math.round(steps / 2);
    // Distances measured from the route start preserve the chosen point under
    // either reflection, including ties on odd-length grid spans.
    for (let offset = 0; offset < steps; offset++) {
        for (const step of offset ? [middle - offset, middle + offset] : [middle]) {
            if (step <= 0 || step >= steps) continue;
            const point = start.map((value, axis) => value + Math.sign(end[axis] - value) * step * grid);
            if (clearMarkerPoint(point, wire.node, result, grid)) return point;
        }
    }
    return null;
}

export function placeBoardNodeMarkers(result, crossovers = []) {
    const nodePoints = new Map(result.nodePoints), byNode = new Map();
    for (const wire of result.wires) {
        if (!byNode.has(wire.node)) byNode.set(wire.node, []);
        byNode.get(wire.node).push(wire);
    }
    for (const [node, wires] of byNode) {
        const hasCorner = wires.some(wire => wire.boardTile?.kind === 'cornerWire');
        const point = nodePoints.get(node);
        const nearCrossover = point && crossovers.some(({at, underNode, overNode}) =>
            (node === underNode || node === overNode) &&
            Math.hypot(point[0] - at[0], point[1] - at[1]) < result.grid);
        if (!hasCorner && !nearCrossover) continue;
        const preferred = hasCorner ? incomingCornerWires(wires) : [];
        const fallback = wires.filter(wire => !preferred.includes(wire) &&
            (wire.boardTile?.kind === 'wire' || nearCrossover && !wire.boardTile && wire.points.length === 2));
        // Prefer the wire before the first corner. A wholly blocked/too-short
        // lead may use another clear straight wire rather than lose its marker.
        for (const wire of preferred.concat(fallback)) {
            const point = markerOnWire(wire, result, result.grid);
            if (point) {
                nodePoints.set(node, point);
                break;
            }
        }
    }
    return nodePoints;
}
