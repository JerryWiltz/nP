// Modified: 2026-12-20
import {solveDrawingAxis} from './schematicInputConstraints';
import {drawingError} from './schematicInputParser';
import {MIN_STRAIGHT_WIRE_LENGTH} from './schematicPlacementConstraints';

// Solve displacements from the completed drawing. A zero displacement is
// feasible before any group is pinned. Propagate positive and negative pushes
// separately so an unconstrained symbol stays at its original position.
function displacements(state, axis) {
    const {count, fixed} = state;
    const rules = state.minima[axis], ties = state.equalities[axis];
    const solve = sign => {
        const edges = sign > 0 ? rules.slice() : rules.map(({a, b, gap}) => ({a: b, b: a, gap}));
        for (const [b, offset] of fixed) edges.push({a: count, b, gap: sign * offset[axis]});
        return solveDrawingAxis(count + 1, ties, edges);
    };
    const positive = solve(1), negative = solve(-1);
    const delta = positive.map((value, i) => value - negative[i]);
    if ([...fixed].some(([i, offset]) => delta[i] !== offset[axis]) ||
        rules.some(({a, b, gap}) => delta[b] - delta[a] < gap)) {
        drawingError(0, 'group moves conflict with wire directions, alignments or clearance.');
    }
    return delta;
}

function tie(state, a, b, axis) {
    if (a !== b) state.equalities[axis].push({a, b, gap: 0});
}

function join(state, a, b) {
    tie(state, a, b, 0);
    tie(state, a, b, 1);
}

function pointVariable(state, node, at) {
    if (!state.nets.has(node)) state.nets.set(node, new Map());
    const points = state.nets.get(node), key = at.join(',');
    if (!points.has(key)) points.set(key, {at, index: state.count++});
    return points.get(key).index;
}

function wireConstraints(state, wire) {
    const [start, end] = wire.points;
    const axis = start[0] !== end[0] ? 0 : 1, across = 1 - axis;
    const [low, high] = start[axis] < end[axis] ? [start, end] : [end, start];
    const a = pointVariable(state, wire.node, low), b = pointVariable(state, wire.node, high);
    const length = high[axis] - low[axis];
    const span = [0, 1].map(i => [{at: low[i], index: a}, {at: high[i], index: b}]);
    if (wire.boardTile.kind === 'cornerWire') join(state, a, b);
    else {
        tie(state, a, b, across);
        state.minima[axis].push({a, b, gap: Math.min(MIN_STRAIGHT_WIRE_LENGTH, length) - length});
    }
    // A junction can meet a rail between its endpoints.
    for (const {at, index} of state.nets.get(wire.node).values()) {
        if (at[across] !== low[across] || at[axis] <= low[axis] || at[axis] >= high[axis]) continue;
        tie(state, a, index, across);
        state.minima[axis].push({a, b: index, gap: state.grid - (at[axis] - low[axis])},
            {a: index, b, gap: state.grid - (high[axis] - at[axis])});
    }
    return span;
}

function separationOptions(first, second, clearance, grid) {
    const options = [];
    for (const axis of [0, 1]) {
        for (const [left, right] of [[first, second], [second, first]]) {
            const a = left[axis][1], b = right[axis][0], space = b.at - a.at;
            if (space <= 0) continue;
            // Retain any pre-existing tighter gap without forcing a restyle.
            const slack = Math.max(0, Math.floor((space - clearance) / grid) * grid);
            options.push({axis, a: a.index, b: b.index, gap: -slack});
        }
    }
    return options;
}

function solvePlacement(state, obstacles) {
    const delta = [displacements(state, 0), displacements(state, 1)];
    // Add a separation only if the proposed move would close every available
    // gap. An alternative axis may still work when one direction is pinned.
    const remaining = new Set(obstacles);
    for (;;) {
        let changed = false;
        for (const options of remaining) {
            if (options.some(({axis, a, b, gap}) => delta[axis][b] - delta[axis][a] >= gap)) continue;
            let best;
            for (const rule of options) {
                const {axis} = rule;
                state.minima[axis].push(rule);
                try {
                    const next = displacements(state, axis);
                    const cost = next.reduce((sum, v, i) => sum + Math.abs(v - delta[axis][i]), 0);
                    if (!best || cost < best.cost) best = {rule, next, cost};
                } catch (error) {
                    if (!(error instanceof TypeError)) throw error;
                } finally {
                    state.minima[axis].pop();
                }
            }
            if (!best) drawingError(0, 'group moves leave no room for the requested wiring.');
            state.minima[best.rule.axis].push(best.rule);
            delta[best.rule.axis] = best.next;
            remaining.delete(options);
            changed = true;
        }
        if (!changed) return delta;
    }
}

function moveConstraints(result, parsed, groups, geometry, spacing) {
    const state = {grid: result.grid, count: result.placements.length, fixed: new Map(), nets: new Map(),
        equalities: [[], []], minima: [[], []]};
    const ids = new Map(result.placements.map((p, i) => [p.id, i]));
    const bodies = result.placements.map((part, index) => {
        for (const port of part.ports) join(state, index, pointVariable(state, port.node, port.at));
        const box = geometry.bounds(part);
        return [0, 1].map(i => [{at: box[i], index}, {at: box[i + 2], index}]);
    });
    for (const {references, axis} of parsed.alignments) {
        const indices = references.map(ref => ids.get(parsed.groupAnchors?.get(ref)?.id ?? ref.split('.')[0]));
        for (const index of indices.slice(1)) tie(state, indices[0], index, axis);
    }
    for (const wire of result.wires) for (const at of wire.points) pointVariable(state, wire.node, at);
    for (const route of result.wireRoutes ?? []) for (const at of route.points) pointVariable(state, route.node, at);
    for (const tap of result.junctionBoxes ?? []) pointVariable(state, tap.node, tap.at);
    for (const port of result.externalPorts) if (!port.onWire) pointVariable(state, port.node, port.at);
    const spans = result.wires.map(wire => wireConstraints(state, wire));
    for (const group of groups) {
        const moves = parsed.moves.filter(move => move.name === group.name);
        if (!moves.length) continue;
        const offset = moves.reduce(([x, y], move) => [x + move.dx, y + move.dy], [0, 0]);
        if (!offset.every(Number.isSafeInteger)) drawingError(0, 'combined move exceeds the safe coordinate range.');
        group.move = offset;
        for (const id of group.components) state.fixed.set(ids.get(id), offset);
        for (const node of group.internalNodes) {
            for (const {index} of state.nets.get(node).values()) state.fixed.set(index, offset);
        }
    }
    const obstacles = [];
    const add = (a, b, gap) => {
        const options = separationOptions(a, b, gap, result.grid);
        if (options.length) obstacles.push(options);
        return options.length;
    };
    bodies.forEach((body, i) => {
        for (let j = 0; j < i; j++) add(body, bodies[j], Math.max(20, spacing.boxClearance));
        for (const span of spans) add(body, span, result.grid);
    });
    spans.forEach((span, i) => {
        for (let j = 0; j < i; j++) {
            if (result.wires[i].node === result.wires[j].node) continue;
            if (add(span, spans[j], Math.max(result.grid, spacing.wireClearance))) continue;
            // Keep an existing crossing between the same two segments.
            for (const axis of [0, 1]) {
                const points = span[axis].concat(spans[j][axis]).sort((a, b) => a.at - b.at);
                for (const [k, {at, index}] of points.entries()) {
                    if (!k) continue;
                    const previous = points[k - 1];
                    state.minima[axis].push({a: previous.index, b: index,
                        gap: Math.min(0, result.grid - (at - previous.at))});
                }
            }
        }
    });
    return {state, delta: solvePlacement(state, obstacles)};
}

export function moveSchematicGroups(result, parsed, groups, geometry, spacing) {
    const {state, delta} = moveConstraints(result, parsed, groups, geometry, spacing);
    if (delta.every(axis => axis.every(value => !value))) return;
    const moved = (at, index) => at.map((value, axis) => value + delta[axis][index]);
    const point = (node, at) => moved(at, state.nets.get(node).get(at.join(',')).index);
    result.placements.forEach((part, index) => {
        part.at = moved(part.at, index);
        for (const port of part.ports) port.at = moved(port.at, index);
    });
    for (const port of result.externalPorts) if (!port.onWire) port.at = point(port.node, port.at);
    for (const tap of result.junctionBoxes ?? []) tap.at = point(tap.node, tap.at);
    for (const wire of result.wireRoutes ?? []) wire.points = wire.points.map(at => point(wire.node, at));
    for (const wire of result.wires) {
        wire.points = wire.points.map(at => point(wire.node, at));
        if (wire.boardTile.kind === 'cornerWire') continue;
        const [a, b] = wire.points;
        wire.boardTile.length = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
        result.nodePoints.set(wire.node, a.map((v, i) => Math.round((v + b[i]) / (2 * result.grid)) * result.grid));
    }
}
