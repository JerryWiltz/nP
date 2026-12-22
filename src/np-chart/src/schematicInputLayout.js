// Modified: 2026-12-21
import {boundsOverlap} from './schematicBounds';
import {drawingDirections, reverseWireDirections} from '../../schematicDirections';
import {compareDrawingReferences, drawingError, drawingTerminal} from './schematicInputParser';
import {solveDrawingConstraints} from './schematicInputConstraints';
import {MIN_STRAIGHT_WIRE_LENGTH as WIRE, separateComponents} from './schematicPlacementConstraints';
import {layoutAutomaticBoard, automaticRoute, graphWireBoxes, recordBoardRoute} from './schematicBoardGraph';
import {rotateVector, terminalDirection} from './schematicTerminalGeometry';

const GRID = 10;
const portSide = {right: 'left', left: 'right', down: 'top', up: 'bottom'};

function directionName(vector) {
    return Object.keys(drawingDirections).find(name => drawingDirections[name].every((value, axis) => value === Math.sign(vector[axis])));
}

function drawingEntry(part) {
    return part.entry ?? {designator: part.id, nodes: part.nodes,
        part: {kind: 'component', symbol: part.symbol, displayName: part.id, displayValue: part.caption}};
}

function placeOrientedPart(part, geometry, inputPort, outward, mirrorPort) {
    const entry = drawingEntry(part);
    if (part.assembly) {
        const {ports, bodyBounds, outward} = entry.geometry;
        const preview = geometry.placement(entry, 1, [0, 0], 0, false, false, part.id);
        preview.boardTile = {kind: 'component', id: part.id};
        const center = [0, 1].map(i => (bodyBounds[i] + bodyBounds[i + 2]) / 2 - ports[0][i]);
        return {part, entry, preview, center, outward};
    }
    const symbol = geometry.symbol(entry), normal = terminalDirection(symbol, inputPort);
    const mirrorNormal = mirrorPort && terminalDirection(symbol, mirrorPort);
    const mirrorX = Boolean(mirrorNormal && mirrorNormal[1]);
    const mirrorY = Boolean(mirrorNormal && mirrorNormal[0]);
    const selected = [0, 90, 180, 270].find(angle =>
        directionName(rotateVector(normal, angle, mirrorX, mirrorY)) === outward);
    if (selected === undefined) drawingError(part.line, 'canonical input lead has no orthogonal approach.');
    const preview = geometry.placement(entry, inputPort, [0, 0], selected, mirrorY, mirrorX, part.id);
    preview.boardTile = {kind: 'component', id: part.id};
    const [x1, y1, x2, y2] = symbol.bodyBounds;
    const source = symbol.ports[inputPort - 1];
    const center = rotateVector([(x1 + x2) / 2 - source[0], (y1 + y2) / 2 - source[1]],
        selected, mirrorX, mirrorY);
    return {part, entry, preview, center,
        outward: symbol.ports.map((_, index) => rotateVector(terminalDirection(symbol, index + 1), selected, mirrorX, mirrorY))};
}

function orientPart(part, parsed, geometry, oriented) {
    if (oriented.has(part.id)) return oriented.get(part.id);
    const previous = part.previous && parsed.declarations.get(part.previous);
    const approach = part.approachFrom || (previous && {id: previous.id, port: previous.outputPort});
    const prior = approach && orientPart(parsed.declarations.get(approach.id), parsed, geometry, oriented);
    const flow = part.directions.at(-1) || directionName(prior.outward[approach.port - 1]);
    const result = placeOrientedPart(part, geometry, part.inputPort, reverseWireDirections([flow])[0],
        part.mirror ? part.inputPort : undefined);
    oriented.set(part.id, result);
    return result;
}

export function completeStraightRoutes(parsed, geometry) {
    const fromTo = new Map([...parsed.fromTo].filter(([, route]) => route.directions));
    const constraints = new Map(parsed.parts.map(part => [part, []]));
    const add = (reference, direction, route) => {
        const {part, port} = drawingTerminal(reference, parsed.declarations, route.line);
        constraints.get(part).push({port, direction, route});
    };
    for (const route of fromTo.values()) {
        add(route.from, route.directions[0], route);
        if (!route.external) add(route.to, reverseWireDirections(route.directions)[0], route);
    }
    for (const {rail, branches} of parsed.junctionPlans.values()) {
        if (rail) {
            add(rail.from, rail.directions[0], rail);
            if (!rail.external) add(rail.to, reverseWireDirections(rail.directions)[0], rail);
        }
        for (const branch of branches) if (!branch.port) {
            add(branch.terminal, reverseWireDirections(branch.directions)[0], branch);
        }
    }
    const oriented = new Map();
    for (const part of parsed.parts) {
        const leads = constraints.get(part).sort((a, b) => a.port - b.port);
        const anchor = leads[0];
        if (!anchor && part.assembly) {
            oriented.set(part, placeOrientedPart(part, geometry));
            continue;
        }
        if (!anchor) continue;
        const entry = placeOrientedPart(part, geometry, anchor.port, anchor.direction, part.mirrorPort);
        for (const {port, direction, route} of leads) {
            const actual = directionName(entry.outward[port - 1]);
            if (actual !== direction) drawingError(route.line,
                `"${route.text}" needs ${part.id}.${port} to face ${direction}; "${anchor.route.text}" makes it face ${actual}.`);
        }
        oriented.set(part, entry);
    }

    const byNode = new Map();
    const orderedParts = parsed.parts.slice().sort((a, b) => compareDrawingReferences(a.id, b.id));
    for (const part of orderedParts) part.nodes.forEach((node, index) => {
        if (!byNode.has(node)) byNode.set(node, []);
        byNode.get(node).push({part, port: index + 1, ref: `${part.id}.${index + 1}`});
    });
    const ports = new Set(parsed.annotations.filter(item => item.type === 'port').map(item => item.node));
    // Distributing a common reference can leave independent runs. A port
    // at the far end of such a run sits above its reference by default.
    if (parsed.groundNodes) {
        for (const part of orderedParts) {
            if (drawingEntry(part).part.symbol !== 'ground' || oriented.has(part)) continue;
            const ends = byNode.get(part.nodes[0]);
            if (ends.some(end => oriented.has(end.part))) continue;
            oriented.set(part, placeOrientedPart(part, geometry, 1, 'up'));
        }
    }
    if (!oriented.size) {
        const start = byNode.get(ports.values().next().value);
        if (start?.length === 1) {
            const [{part, port}] = start;
            oriented.set(part, placeOrientedPart(part, geometry, port, 'left', part.mirrorPort));
        }
    }
    const directionAt = ({part, port}) => directionName(oriented.get(part).outward[port - 1]);
    const candidates = [...byNode].filter(([node, ends]) => !fromTo.has(node) && !parsed.junctionPlans.has(node) && ends.length === 2);
    for (;;) {
        const requests = new Map();
        for (const [, ends] of candidates) {
            const known = ends.filter(end => oriented.has(end.part));
            if (known.length !== 1) continue;
            const target = ends.find(end => end !== known[0]);
            const direction = directionAt(known[0]);
            if (!direction) continue;
            if (!requests.has(target.part)) requests.set(target.part, []);
            requests.get(target.part).push({port: target.port, direction: reverseWireDirections([direction])[0]});
        }
        let changed = false;
        for (const [part, leads] of requests) {
            const [{port, direction}] = leads.sort((a, b) => a.port - b.port);
            const placed = placeOrientedPart(part, geometry, port, direction, part.mirrorPort);
            if (leads.every(lead => directionName(placed.outward[lead.port - 1]) === lead.direction)) {
                oriented.set(part, placed);
                changed = true;
            }
        }
        if (!changed) break;
    }
    for (const [node, ends] of candidates) {
        const [start, finish] = ends.slice().sort((a, b) => compareDrawingReferences(a.ref, b.ref));
        const direction = oriented.has(start.part) && directionAt(start);
        if (direction && oriented.has(finish.part) && start.part !== finish.part &&
            directionAt(finish) === reverseWireDirections([direction])[0]) {
            fromTo.set(node, {from: start.ref, to: finish.ref, directions: [direction], line: start.part.line, inferred: true});
        }
    }
    const missing = new Map([...byNode].flatMap(([node, ends]) => fromTo.has(node) || parsed.junctionPlans.has(node) ||
        (ends.length === 1 && (ports.has(node) || parsed.fromTo.get(node)?.external)) ?
        [] : [[node, ends.map(end => end.ref).sort(compareDrawingReferences)]]));
    return {fromTo, missing, orient: part => oriented.get(part) ??
        placeOrientedPart(part, geometry, 1, 'left', part.mirrorPort)};
}

function explicitDirections(start, target, requested, node) {
    const departure = directionName(start.direction);
    const arrival = directionName(target.direction.map(value => -value));
    const directions = requested.length ? requested : [departure];
    if (directions[0] !== departure || directions.at(-1) !== arrival) {
        drawingError(target.part.line, `wire ${node} must leave ${start.part.id}.${start.port} going ${departure} ` +
            `and enter ${target.part.id}.${target.port} going ${arrival}. Specify each turn with "corner".`);
    }
    return directions;
}

function reverseApproach(end) {
    if (!end.part.directions.length) {
        return [directionName(end.direction)];
    }
    return end.part.directions.slice().reverse().map(name =>
        directionName(drawingDirections[name].map(value => -value)));
}

function joinedApproaches(start, target, node) {
    const departure = reverseApproach(start);
    const arrival = target.part.directions;
    if (departure.at(-1) !== arrival[0]) {
        drawingError(target.part.line, `two approaches on wire ${node} must meet along a straight line.`);
    }
    return departure.concat(arrival.slice(1));
}

export function addRouteConstraints(route, state) {
    for (const axis of [0, 1]) {
        const steps = route.directions.map(name => drawingDirections[name][axis]).filter(Boolean);
        const {a, b} = route, offset = a.offset[axis] - b.offset[axis];
        if (!steps.length) state.equalities[axis].push({a: a.variable, b: b.variable, gap: offset, line: route.line});
        else if (steps.every(value => value === steps[0])) {
            const positive = steps[0] > 0;
            state.minima[axis].push({a: positive ? a.variable : b.variable,
                b: positive ? b.variable : a.variable,
                gap: steps.length * route.minimum + (positive ? offset : -offset), line: route.line});
        }
    }
}

function endpoint(variable, offset, direction, extra = {}) {
    return {variable, offset, direction, ...extra};
}

function alignmentPosition(ref, rule, parsed, byId, entries) {
    const anchor = parsed.groupAnchors?.get(ref);
    if (anchor) return {index: byId.get(anchor.id), offset: anchor.offset[rule.axis]};
    if (!ref.includes('.')) {
        const index = byId.get(ref);
        return {index, offset: entries[index].center[rule.axis]};
    }
    const {part, port} = drawingTerminal(ref, parsed.declarations, rule.line);
    const index = byId.get(part.id);
    return {index, offset: entries[index].preview.ports[port - 1].at[rule.axis]};
}

function setRailTapConstraints(routes, state) {
    const straight = routes.filter(route => route.directions.length === 1);
    for (const route of routes) {
        if (route.directions.length < 2) continue;
        const direction = route.directions.at(-1);
        const rails = straight.filter(rail => rail.directions[0] === direction);
        if (!rails.length) continue;

        // The final turn joins the straight arm before its symbol terminal.
        // Give both sides of the tap a real wire segment on that arm.
        const tap = endpoint(state.count++, [0, 0]);
        route.tap = tap;
        addRouteConstraints({...route, b: tap, directions: route.directions.slice(0, -1), minimum: WIRE}, state);
        addRouteConstraints({...route, a: tap, directions: [direction], minimum: WIRE}, state);
        for (const rail of rails) addRouteConstraints({...rail, b: tap, minimum: WIRE}, state);
    }
}

function addJunctionRoutes(node, {rail, branches}, ends, state) {
    const terminal = reference => ends.find(end => `${end.part.id}.${end.port}` === reference);
    const tap = () => endpoint(state.count++, [0, 0], null, {hub: true, junctionBox: true, node});
    const portRoute = (b, directions, port, line) => {
        const inward = reverseWireDirections(directions);
        const a = endpoint(b.variable, [0, 0], drawingDirections[inward[0]], {free: true, node});
        state.routes.push({node, a, b, directions: inward, port, line});
    };
    const addBranch = (hub, branch) => {
        if (branch.port) portRoute(hub, branch.directions, branch.port, branch.line);
        else state.routes.push({node, a: hub, b: terminal(branch.terminal), directions: branch.directions, line: branch.line});
    };
    if (!rail) {
        const hub = tap();
        for (const branch of branches) addBranch(hub, branch);
        return;
    }
    const taps = branches.map(tap);
    const points = [terminal(rail.from), ...taps];
    if (!rail.external) points.push(terminal(rail.to));
    for (let index = 1; index < points.length; index++) {
        const firstLeg = index === 1 ? 0 : rail.tapLeg;
        const lastLeg = !rail.external && index === points.length - 1 ? rail.directions.length : rail.tapLeg + 1;
        const directions = rail.directions.slice(firstLeg, lastLeg);
        state.routes.push({node, a: points[index - 1], b: points[index], directions, line: rail.line});
    }
    if (rail.external) {
        const directions = rail.directions.slice(taps.length ? rail.tapLeg : 0);
        portRoute(points.at(-1), directions, Number(rail.to.slice(5)), rail.line);
    }
    for (const [index, branch] of branches.entries()) {
        addBranch(taps[index], branch);
    }
}

function buildRoutes(parsed, entries) {
    const state = {count: entries.length, equalities: [[], []], minima: [[], []], routes: []};
    const byNode = new Map(), byId = new Map(entries.map((entry, index) => [entry.part.id, index]));
    entries.forEach((entry, index) => entry.preview.ports.forEach((port, portIndex) => {
        if (!byNode.has(port.node)) byNode.set(port.node, []);
        byNode.get(port.node).push(endpoint(index, port.at, entry.outward[portIndex],
            {part: entry.part, port: portIndex + 1, node: port.node}));
    }));
    for (const rule of parsed.alignments) {
        const [first, ...rest] = rule.references.map(ref => alignmentPosition(ref, rule, parsed, byId, entries));
        for (const position of rest) state.equalities[rule.axis].push({a: first.index, b: position.index,
            gap: first.offset - position.offset, line: rule.line});
    }
    for (const span of parsed.spans ?? []) {
        const [first, last] = span.references.map(ref => alignmentPosition(ref, span, parsed, byId, entries));
        state.minima[span.axis].push({a: first.index, b: last.index, gap: span.gap + first.offset - last.offset, groupSpan: true});
    }
    for (const [node, ends] of byNode) {
        if (parsed.missing?.has(node)) continue;
        const junction = parsed.junctionPlans?.get(node);
        if (junction) {
            addJunctionRoutes(node, junction, ends, state);
            continue;
        }
        const fromTo = parsed.fromTo?.get(node);
        const targets = ends.filter(end => end.port === end.part.inputPort);
        if (ends.length === 1) {
            const end = ends[0], isInput = targets.length > 0;
            const requested = fromTo ? reverseWireDirections(fromTo.directions) : isInput ? end.part.directions : [];
            const directions = requested.length ? requested : [directionName(end.direction.map(value => -value))];
            const offset = end.offset.slice();
            directions.forEach(name => drawingDirections[name].forEach((value, axis) => { offset[axis] -= value * WIRE; }));
            const free = endpoint(end.variable, offset, drawingDirections[directions[0]], {free: true, node});
            state.routes.push({node, a: free, b: end, directions, line: fromTo?.line ?? end.part.line});
        } else if (ends.length === 2) {
            if (fromTo) {
                const start = ends.find(end => `${end.part.id}.${end.port}` === fromTo.from);
                const target = ends.find(end => end !== start);
                state.routes.push({node, a: start, b: target, directions: fromTo.directions, line: fromTo.line});
                continue;
            }
            const target = targets.length === 1 ? targets[0] : ends.slice().sort((a, b) => a.part.id.localeCompare(b.part.id))[1];
            const start = ends.find(end => end !== target);
            const requested = target.port === target.part.inputPort ? target.part.directions : [];
            const directions = targets.length === 2 ? joinedApproaches(start, target, node) :
                explicitDirections(start, target, requested, node);
            state.routes.push({node, a: start, b: target, directions, line: target.part.line});
        } else {
            const hub = endpoint(state.count++, [0, 0], null, {hub: true, node});
            // Junction coordinates are independent of component/node label positions.
            const branches = ends.map(end => ({node, a: end, b: hub,
                directions: end.port === end.part.inputPort ? reverseApproach(end) : [directionName(end.direction)],
                line: end.part.line}));
            setRailTapConstraints(branches, state);
            state.routes.push(...branches);
        }
    }
    for (const route of state.routes) {
        route.minimum = WIRE;
        if (route.a.free) {
            route.a.offset = route.b.offset.slice();
            route.directions.forEach(name => drawingDirections[name].forEach((value, axis) => {
                route.a.offset[axis] -= value * route.minimum;
            }));
        } else addRouteConstraints(route, state);
    }
    return state;
}

export function routePoints(route, values) {
    const start = route.a.offset.map((value, axis) => value + values[axis][route.a.variable]);
    const finish = route.b.offset.map((value, axis) => value + values[axis][route.b.variable]);
    const lengths = route.directions.map(() => route.minimum);
    for (const axis of [0, 1]) {
        const difference = finish[axis] - start[axis] - route.directions.reduce((sum, name) => sum + drawingDirections[name][axis] * route.minimum, 0);
        if (!difference) continue;
        const index = route.directions.findIndex(name => drawingDirections[name][axis] === Math.sign(difference));
        if (index < 0) drawingError(route.line, 'route directions conflict with terminal alignment.');
        lengths[index] += Math.abs(difference);
    }
    const points = [start];
    route.directions.forEach((name, index) => points.push(points.at(-1).map((value, axis) =>
        value + drawingDirections[name][axis] * lengths[index])));
    return points;
}

function segmentClear(start, end, boxes) {
    const bounds = [Math.min(start[0], end[0]), Math.min(start[1], end[1]),
        Math.max(start[0], end[0]), Math.max(start[1], end[1])];
    return boxes.every(box => !boundsOverlap(bounds, box, 0));
}

function pathClear(points, boxes) {
    return points.slice(1).every((end, index) => segmentClear(points[index], end, boxes));
}

function remainingRouteRanges(directions, minimum) {
    const ranges = [[[0, 0], [0, 0]]];
    for (const direction of directions.slice().reverse()) {
        ranges.unshift(ranges[0].map(([low, high], axis) => {
            const step = direction[axis];
            if (step > 0) return [low + minimum, Infinity];
            if (step < 0) return [-Infinity, high - minimum];
            return [low, high];
        }));
    }
    return ranges;
}

function fitExplicitRoute(points, route, boxes, board) {
    const start = points[0], finish = points.at(-1), grid = board.grid;
    const steps = route.directions.map(name => drawingDirections[name]);
    const ranges = remainingRouteRanges(steps, route.minimum);
    const extents = [0, 1].map(axis => [
        Math.min(...points.map(point => point[axis]), ...boxes.map(box => box[axis])) - board.routingMargin,
        Math.max(...points.map(point => point[axis]), ...boxes.map(box => box[axis + 2])) + board.routingMargin
    ]);
    const visited = new Set();
    function fit(at, index) {
        if (index === steps.length) return [at];
        const key = `${index}:${at.join(',')}`;
        if (visited.has(key)) return null;
        visited.add(key);
        const axis = steps[index][0] ? 0 : 1, sign = steps[index][axis];
        const limit = extents[axis][sign > 0 ? 1 : 0];
        for (let value = at[axis] + sign * route.minimum; sign * (limit - value) >= 0; value += sign * grid) {
            const next = at.slice();
            next[axis] = value;
            if (!segmentClear(at, next, boxes)) break;
            const reachable = ranges[index + 1].every(([low, high], axis) => {
                const distance = finish[axis] - next[axis];
                return distance >= low && distance <= high;
            });
            if (!reachable) continue;
            const tail = fit(next, index + 1);
            if (tail) return [at, ...tail];
        }
        return null;
    }
    return fit(start, 0);
}

function localTerminationRoutes(parsed, state, entries) {
    const aligned = new Set(parsed.alignments.flatMap(rule => rule.references.map(ref => ref.split('.')[0])));
    const local = new Map();
    for (const route of state.routes) {
        if (route.a.free || route.a.hub || route.b.hub || route.directions.length !== 2) continue;
        for (const [terminal, other] of [[route.a, route.b], [route.b, route.a]]) {
            if (entries[terminal.variable].preview.ports.length === 1 &&
                entries[other.variable].preview.ports.length > 1 && !aligned.has(terminal.part.id)) {
                local.set(terminal.variable, route);
            }
        }
    }
    return local;
}

function routeBounds(points, padding = 0) {
    return points.slice(1).map((end, index) => {
        const start = points[index];
        return [Math.min(start[0], end[0]) - padding, Math.min(start[1], end[1]) - padding,
            Math.max(start[0], end[0]) + padding, Math.max(start[1], end[1]) + padding];
    });
}

function explicitRoutePoints(route, values, boxes, board) {
    if (route.tap) {
        const branch = {...route, tap: undefined, b: route.tap, directions: route.directions.slice(0, -1)};
        const hub = route.b.offset.map((offset, axis) => offset + values[axis][route.b.variable]);
        return [...explicitRoutePoints(branch, values, boxes, board), hub];
    }
    const preferred = routePoints(route, values);
    // With at most one turn the endpoints determine the whole route. Branch
    // placement can still move an endpoint before final clearance is checked.
    if (route.directions.length <= 2) return preferred;
    const points = pathClear(preferred, boxes) ? preferred : fitExplicitRoute(preferred, route, boxes, board);
    if (!points) drawingError(route.line, `explicit route for wire ${route.node} intersects a symbol.`);
    return points;
}

function validateExplicitRoute(route, points, runs, checkContacts) {
    if (points.length !== route.directions.length + 1) {
        drawingError(route.line, `wire ${route.node} must keep exactly the declared turns.`);
    }
    for (const [index, direction] of route.directions.entries()) {
        const start = points[index], end = points[index + 1];
        if (directionName(end.map((value, axis) => value - start[axis])) !== direction) {
            drawingError(route.line, `wire ${route.node} must follow its declared directions.`);
        }
        const axis = drawingDirections[direction][0] ? 0 : 1;
        const lane = start[1 - axis];
        const low = Math.min(start[axis], end[axis]), high = Math.max(start[axis], end[axis]);
        if (!runs[axis].has(lane)) runs[axis].set(lane, []);
        const sameLine = runs[axis].get(lane);
        const conflict = sameLine.find(run => run.node !== route.node && low <= run.high && high >= run.low);
        if (conflict) {
            drawingError(route.line, `wire ${route.node} overlaps or touches wire ${conflict.node} on the same line. Revise the declared routes.`);
        }
        if (checkContacts) {
            for (const [otherLane, perpendicular] of runs[1 - axis]) {
                if (otherLane < low || otherLane > high) continue;
                const contact = perpendicular.find(run => run.node !== route.node && lane >= run.low && lane <= run.high &&
                    (otherLane === low || otherLane === high || lane === run.low || lane === run.high));
                if (contact) drawingError(route.line,
                    `wire ${route.node} touches wire ${contact.node} at an endpoint. Revise the declared routes.`);
            }
        }
        sameLine.push({node: route.node, low, high});
    }
}

function placeLocalTerminations(local, state, entries, geometry, board) {
    const deferred = new Set(local.keys());
    const withoutTerminations = rules => rules.filter(({a, b}) => !deferred.has(a) && !deferred.has(b));
    const core = {...state, equalities: state.equalities.map(withoutTerminations),
        minima: state.minima.map(withoutTerminations)};
    const {values, placements} = separateComponents(core, entries, geometry, deferred);
    const boxes = placements.flatMap((part, index) => deferred.has(index) ? [] : [geometry.bounds(part)]);
    const paths = new Map(state.routes.filter(route => !deferred.has(route.a.variable) && !deferred.has(route.b.variable))
        .map(route => [route, explicitRoutePoints(route, values, boxes, board)]));
    const wires = [...paths.values()].flatMap(points => routeBounds(points, board.grid / 2));

    for (const [index, route] of local) {
        const reversed = route.a.variable === index;
        const fixed = reversed ? route.b : route.a;
        const terminal = reversed ? route.a : route.b;
        const anchor = fixed.offset.map((offset, axis) => offset + values[axis][fixed.variable]);
        const steps = route.directions.map(name => drawingDirections[name]);
        if (reversed) steps.reverse().forEach((step, i) => { steps[i] = step.map(value => -value); });
        const preview = entries[index].preview;
        const bounds = geometry.bounds(preview);
        const span = Math.max(...boxes.flatMap(box => [0, 1].map(axis =>
            Math.max(Math.abs(box[axis] - anchor[axis]), Math.abs(box[axis + 2] - anchor[axis])))));
        const clearance = Math.max(20, state.boxClearance);
        const limit = 2 * span + Math.max(board.routingMargin, clearance) +
            Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]);
        let selected;
        for (let extra = 0; extra <= limit && !selected; extra += board.grid) {
            for (let first = 0; first <= extra; first += board.grid) {
                const corner = anchor.map((value, axis) => value + steps[0][axis] * (route.minimum + first));
                const end = corner.map((value, axis) => value + steps[1][axis] * (route.minimum + extra - first));
                const at = end.map((value, axis) => value - terminal.offset[axis]);
                const body = bounds.map((value, axis) => value + at[axis % 2]);
                const points = [anchor, corner, end];
                if (boxes.some(box => boundsOverlap(body, box, clearance)) || wires.some(wire => boundsOverlap(body, wire, 0)) ||
                    !pathClear(points, boxes) || !pathClear(points, wires)) continue;
                selected = {at, body, points};
                break;
            }
        }
        if (!selected) drawingError(route.line, `could not place termination for wire ${route.node} along its explicit route.`);
        const {at, body, points} = selected;
        placements[index] = {...preview, at, ports: preview.ports.map(port => ({...port,
            at: port.at.map((value, axis) => value + at[axis])}))};
        boxes.push(body);
        wires.push(...routeBounds(points, board.grid / 2));
        paths.set(route, reversed ? points.reverse() : points);
    }
    return {values, placements, paths};
}

function seriesBranch(entry, junction, entries, connections) {
    const components = new Set();
    const routes = new Set();
    let step = entry, previous = junction;
    for (;;) {
        routes.add(step);
        const next = step.a.variable === previous ? step.b.variable : step.a.variable;
        if (step.a.free) return {components, routes};
        if (step.a.hub || step.b.hub || next === junction || components.has(next)) return null;
        components.add(next);
        const terminals = entries[next].preview.ports.length;
        if (terminals === 1) return {components, routes};
        if (terminals !== 2) return null;
        const continuation = connections[next].filter(route => route !== step);
        if (continuation.length !== 1) return null;
        step = continuation[0];
        previous = next;
    }
}

function moveBranch(branch, entry, anchorIndex, axis, delta, placements, paths, geometry, clearance) {
    const move = point => point.map((value, index) => index === axis ? value + delta : value);
    const parts = placements.map((part, index) => branch.components.has(index) ? {...part,
        at: move(part.at), ports: part.ports.map(port => ({...port, at: move(port.at)}))} : part);
    const fixedBodies = [], movedBodies = [];
    parts.forEach((part, index) => (branch.components.has(index) ? movedBodies : fixedBodies).push(geometry.bounds(part)));
    if (movedBodies.some(body => fixedBodies.some(box => boundsOverlap(body, box, clearance)))) return null;

    const movedPaths = new Map();
    const fixedPaths = [];
    for (const [route, points] of paths) {
        if (!branch.routes.has(route)) {
            fixedPaths.push(points);
            continue;
        }
        movedPaths.set(route, points.map((point, index) => route === entry && index === anchorIndex ? point : move(point)));
    }
    const occupiedRuns = fixedPaths.flatMap(points => routeBounds(points, GRID / 2));
    const obstacles = fixedBodies.concat(movedBodies, occupiedRuns);
    if (fixedPaths.some(points => !pathClear(points, movedBodies)) ||
        [...movedPaths.values()].some(points => !pathClear(points, obstacles))) return null;
    return {parts, movedPaths};
}

function compactSeriesBranches(state, entries, geometry, placements, paths) {
    const connections = entries.map(() => []);
    for (const route of state.routes) {
        connections[route.a.variable]?.push(route);
        if (!route.a.free && !route.b.hub) connections[route.b.variable].push(route);
    }
    for (const entry of state.routes) {
        if (entry.a.free || entry.a.hub || entry.b.hub || entry.directions.length !== 2) continue;
        const [a, b] = [entry.a.variable, entry.b.variable];
        const reversed = entries[b].preview.ports.length > 2;
        const [junction, first] = reversed ? [b, a] : [a, b];
        if (entries[junction].preview.ports.length < 3 || entries[first].preview.ports.length !== 2) continue;
        const branch = seriesBranch(entry, junction, entries, connections);
        if (!branch) continue;

        // Move the branch as a unit on the departure axis. The second leg and
        // all downstream runs retain their lengths and cross-axis alignments.
        const points = paths.get(entry);
        const [anchor, bend] = reversed ? [points[2], points[1]] : points;
        const axis = anchor[0] === bend[0] ? 1 : 0;
        if (state.equalities[axis].some(({a, b}) => branch.components.has(a) !== branch.components.has(b))) continue;
        const direction = Math.sign(bend[axis] - anchor[axis]);
        const distance = Math.abs(bend[axis] - anchor[axis]);
        for (let length = entry.minimum; length < distance; length += GRID) {
            const candidate = moveBranch(branch, entry, reversed ? 2 : 0, axis,
                direction * (length - distance), placements, paths, geometry, Math.max(GRID, state.boxClearance));
            if (!candidate) continue;
            // A shorter branch must still leave room for the connected groups.
            if (state.minima[axis].some(({a, b, gap, groupSpan}) => groupSpan &&
                candidate.parts[b].at[axis] - candidate.parts[a].at[axis] < gap)) continue;
            placements = candidate.parts;
            for (const [route, points] of candidate.movedPaths) paths.set(route, points);
            break;
        }
    }
    return placements;
}

function seriesWireOrder(state, entries, startNode) {
    // A two-port can carry a run straight through or turn it at perpendicular leads.
    for (const {preview, outward} of entries) {
        if (outward.length !== 2) return [];
        const [a, b] = outward;
        const axis = a[0] ? 0 : 1;
        if (b[axis] === 0) continue;
        const [start, end] = preview.ports;
        if (a[axis] === b[axis] || start.at[1 - axis] !== end.at[1 - axis]) return [];
    }
    const connections = entries.map(() => []);
    const free = state.routes.filter(route => route.a.free);
    if (free.length !== 2 || state.routes.some(route => route.a.hub || route.b.hub)) return [];
    for (const route of state.routes) {
        connections[route.b.variable].push(route);
        if (!route.a.free) connections[route.a.variable].push(route);
    }
    const first = free.find(route => route.node === startNode) ?? free[0];
    const order = [];
    const visited = new Set();
    let route = first, reversed = false;
    while (route && !visited.has(route)) {
        order.push({route, reversed});
        if (reversed && route.a.free) break;
        visited.add(route);
        const finish = reversed ? route.a : route.b;
        const next = connections[finish.variable].find(candidate => candidate !== route);
        reversed = next?.b.variable === finish.variable;
        route = next;
    }
    return order.length === state.routes.length ? order : [];
}

function extendSeriesRuns(order, state, entries, geometry, wireClearance = 0) {
    if (!order.length) return null;
    const expanded = {...state, equalities: state.equalities.map(rows => rows.slice()),
        minima: state.minima.map(rows => rows.slice())};
    const endpoints = new Map(), runs = [];
    for (const {route, reversed} of order) {
        const a = route.a.free ? endpoint(expanded.count++, [0, 0]) : route.a;
        const along = [a, ...route.directions.slice(1).map(() => endpoint(expanded.count++, [0, 0])), route.b];
        endpoints.set(route, along.slice());
        if (reversed) along.reverse();
        const directions = reversed ? reverseWireDirections(route.directions) : route.directions;
        for (const [index, direction] of directions.entries()) {
            const a = along[index], b = along[index + 1];
            addRouteConstraints({...route, a, b, directions: [direction]}, expanded);
            if (runs.at(-1)?.direction !== direction) runs.push({direction, points: [], line: route.line});
            runs.at(-1).points.push(a, b);
        }
    }

    // Fewer than two turns cannot put one straight run alongside another.
    if (wireClearance && runs.length < 3) return null;
    const earlier = [];
    const componentBounds = entries.map(({preview}) => geometry.bounds(preview));
    for (const [index, run] of runs.entries()) {
        const anchor = run.points[0], across = drawingDirections[run.direction][0] ? 1 : 0;
        const bounds = [...new Set(run.points)].map(point => ({
            point, box: componentBounds[point.variable] ?? [...point.offset, ...point.offset]
        }));
        if (index) {
            // The preceding leg sets which side of the occupied drawing this lane
            // lies on. Give the whole lane room, including its widest symbol.
            const sign = drawingDirections[runs[index - 1].direction][across];
            const near = sign > 0 ? across : across + 2;
            const far = sign > 0 ? across + 2 : across;
            const reach = Math.max(...bounds.map(({point, box}) => sign * (point.offset[across] - box[near])));
            for (const {point, box, axis} of earlier) {
                if (point === anchor) continue;
                const clearance = axis === across ? Math.max(GRID, wireClearance) : GRID;
                const gap = sign * (box[far] - anchor.offset[across]) + reach + clearance;
                expanded.minima[across].push({a: sign > 0 ? point.variable : anchor.variable,
                    b: sign > 0 ? anchor.variable : point.variable, gap: Math.ceil(gap / GRID) * GRID, line: run.line});
            }
        }
        // The last point is the shared corner with the next lane.
        earlier.push(...bounds.filter(({point}) => point !== run.points.at(-1))
            .map(bound => ({...bound, axis: across})));
    }
    const values = state.boxClearance ? separateComponents(expanded, entries, geometry).values :
        solveDrawingConstraints(expanded);
    const position = point => point.offset.map((value, axis) => value + values[axis][point.variable]);
    const placements = entries.map(({preview}, variable) => {
        const at = position(endpoint(variable, [0, 0]));
        return {...preview, at, ports: preview.ports.map(port => ({...port,
            at: position(endpoint(variable, port.at))}))};
    });
    return {placements, paths: new Map(Array.from(endpoints, ([route, points]) => [route, points.map(position)]))};
}

function checkExplicitPaths(state, paths, placements, geometry, checkContacts) {
    const boxes = placements.map(geometry.bounds), runs = [new Map(), new Map()];
    const terminals = checkContacts ? placements.flatMap(part => part.ports) : [];
    for (const route of state.routes) {
        const points = paths.get(route);
        if (!pathClear(points, boxes)) drawingError(route.line, `explicit route for wire ${route.node} intersects a symbol.`);
        validateExplicitRoute(route, points, runs, checkContacts);
        for (const [left, top, right, bottom] of routeBounds(points)) {
            const terminal = terminals.find(({node, at: [x, y]}) =>
                node !== route.node && x >= left && x <= right && y >= top && y <= bottom);
            if (terminal) drawingError(route.line, `wire ${route.node} touches a terminal on node ${terminal.node}.`);
        }
    }
}

function measuredSpan(a, b, from, to) {
    return [0, 1].map(axis => from[axis] <= to[axis] ?
        [{point: a, at: from[axis]}, {point: b, at: to[axis]}] :
        [{point: b, at: to[axis]}, {point: a, at: from[axis]}]);
}

function keepSpanSeparation(first, second, state, line, minimumGap) {
    let separation;
    for (const axis of [0, 1]) {
        for (const [left, right] of [[first, second], [second, first]]) {
            const a = left[axis][1], b = right[axis][0], gap = b.at - a.at;
            if (gap >= minimumGap && (!separation || gap > separation.gap)) separation = {axis, a, b, gap};
        }
    }
    if (!separation) return;
    const {axis, a, b, gap} = separation;
    state.minima[axis].push({a: a.point.variable, b: b.point.variable, line,
        gap: Math.ceil((a.point.offset[axis] - b.point.offset[axis] + gap) / GRID) * GRID});
}

function expandBoxClearance(state, entries, geometry, reference, checkContacts) {
    const expanded = {...state, boxReference: reference.placements.map(geometry.bounds),
        equalities: state.equalities.map(rows => rows.slice()), minima: state.minima.map(rows => rows.slice())};
    const bodies = entries.map(({preview}, variable) => {
        const local = geometry.bounds(preview), original = expanded.boxReference[variable];
        return measuredSpan(endpoint(variable, local.slice(0, 2)), endpoint(variable, local.slice(2)),
            original.slice(0, 2), original.slice(2));
    });
    const endpoints = new Map(), runs = [];
    for (const route of state.routes) {
        const original = reference.paths.get(route);
        const start = route.a.free ? endpoint(expanded.count++, [0, 0]) : route.a;
        const corners = route.directions.slice(1).map((_, index) =>
            (index === route.directions.length - 2 ? route.tap : undefined) ?? endpoint(expanded.count++, [0, 0]));
        const points = [start, ...corners, route.b];
        endpoints.set(route, points);
        for (const [index, direction] of route.directions.entries()) {
            const a = points[index], b = points[index + 1];
            const axis = drawingDirections[direction][0] ? 0 : 1;
            const minimum = Math.abs(original[index + 1][axis] - original[index][axis]);
            addRouteConstraints({...route, a, b, minimum, directions: [direction]}, expanded);
            const span = measuredSpan(a, b, original[index], original[index + 1]);
            bodies.forEach((body, variable) => {
                if (variable === route.a.variable && !route.a.free || variable === route.b.variable) return;
                keepSpanSeparation(span, body, expanded, route.line, 0);
            });
            // Separate wires which cleared one another before expansion.
            for (const run of runs) if (run.node !== route.node) {
                keepSpanSeparation(span, run.span, expanded, route.line, GRID);
            }
            runs.push({node: route.node, span});
        }
    }
    const {values, placements} = separateComponents(expanded, entries, geometry);
    const paths = new Map(Array.from(endpoints, ([route, points]) => [route, points.map(point =>
        point.offset.map((value, axis) => value + values[axis][point.variable]))]));
    checkExplicitPaths(state, paths, placements, geometry, checkContacts);
    return {placements, paths};
}

function placeExplicitPaths(parsed, state, entries, geometry, board, wireClearance) {
    if (state.boxClearance) {
        try {
            const ordinary = placeExplicitPaths(parsed, {...state, boxClearance: 0}, entries, geometry, board, wireClearance);
            return expandBoxClearance(state, entries, geometry, ordinary, Boolean(parsed.fromTo));
        } catch (error) {
            if (!(error instanceof TypeError)) throw error;
        }
    }
    const canExpand = Boolean(parsed.fromTo) && !parsed.crossovers.length;
    const seriesOrder = () => seriesWireOrder(state, entries,
        parsed.annotations.filter(item => item.type === 'port').at(-1)?.node);
    if (canExpand && wireClearance) {
        const expanded = extendSeriesRuns(seriesOrder(), state, entries, geometry, wireClearance);
        if (expanded) {
            checkExplicitPaths(state, expanded.paths, expanded.placements, geometry, true);
            return expanded;
        }
    }
    const local = localTerminationRoutes(parsed, state, entries);
    // Ordinary placement may add component separation rules. Start a wire-aware
    // retry from the original directions and alignments.
    const ordinary = {...state, minima: state.minima.map(rows => rows.slice())};
    try {
        const layout = local.size ? placeLocalTerminations(local, ordinary, entries, geometry, board) :
            separateComponents(ordinary, entries, geometry);
        const bounds = layout.placements.map(geometry.bounds);
        const paths = new Map(state.routes.map(route => [route,
            layout.paths?.get(route) ?? explicitRoutePoints(route, layout.values, bounds, board)]));
        const placements = compactSeriesBranches(state, entries, geometry, layout.placements, paths);
        checkExplicitPaths(state, paths, placements, geometry, Boolean(parsed.fromTo));
        return {placements, paths};
    } catch (original) {
        if (!(original instanceof TypeError) || !canExpand) throw original;
        try {
            const expanded = extendSeriesRuns(seriesOrder(), state, entries, geometry);
            if (!expanded) throw original;
            checkExplicitPaths(state, expanded.paths, expanded.placements, geometry, true);
            return expanded;
        } catch (retry) {
            if (!(retry instanceof TypeError)) throw retry;
            throw original;
        }
    }
}

function placeConnectedGroups(parsed, state, entries, geometry, board, wireClearance) {
    const links = Array.from({length: state.count}, () => []);
    const connect = ({a, b}) => { links[a].push(b); links[b].push(a); };
    for (const {a, b} of state.routes) connect({a: a.variable, b: b.variable});
    state.equalities.flat().forEach(connect);
    const placements = [], paths = new Map(), visited = new Set();
    let rightEdge = -Infinity;
    for (const [index] of entries.entries()) {
        if (visited.has(index)) continue;
        const group = [index];
        visited.add(index);
        for (const member of group) for (const next of links[member]) {
            if (!visited.has(next)) { visited.add(next); group.push(next); }
        }
        if (group.length === state.count) return placeExplicitPaths(parsed, state, entries, geometry, board, wireClearance);
        const componentIndices = group.filter(member => member < entries.length);
        group.splice(0, group.length, ...componentIndices, ...group.filter(member => member >= entries.length));
        const local = new Map(group.map((member, i) => [member, i]));
        const localRules = lists => lists.map(rules => rules.filter(({a, b}) => local.has(a) && local.has(b))
            .map(rule => ({...rule, a: local.get(rule.a), b: local.get(rule.b)})));
        const originalRoutes = state.routes.filter(route => local.has(route.a.variable));
        const routes = originalRoutes.map(route => ({...route,
            a: {...route.a, variable: local.get(route.a.variable)}, b: {...route.b, variable: local.get(route.b.variable)}}));
        const layout = placeExplicitPaths(parsed, {count: group.length, routes, boxClearance: state.boxClearance,
            equalities: localRules(state.equalities), minima: localRules(state.minima)},
        componentIndices.map(member => entries[member]), geometry, board, wireClearance);
        const envelopes = layout.placements.map(geometry.bounds).concat(
            [...layout.paths.values()].flatMap(points => routeBounds(points)));
        const left = Math.min(...envelopes.map(box => box[0]));
        const gap = Math.max(board.routingMargin, state.boxClearance);
        const shift = Math.max(0, Math.ceil((rightEdge + gap - left) / GRID) * GRID);
        const move = ([x, y]) => [x + shift, y];
        rightEdge = Math.max(...envelopes.map(box => box[2])) + shift;
        layout.placements.forEach((part, i) => {
            placements[group[i]] = {...part, at: move(part.at), ports: part.ports.map(port => ({...port, at: move(port.at)}))};
        });
        routes.forEach((route, i) => paths.set(originalRoutes[i], layout.paths.get(route).map(move)));
    }
    return {placements, paths};
}

// Balance two-terminal parts between turns or junctions on opposing rails.
// Sliding a part along its own wires leaves the routed footprint unchanged.
function balanceRailSpans(state, layout, geometry, wireClearance, allowExpansion = true) {
    let expanded = false;
    const {paths, placements} = layout;
    const leads = placements.map(() => []);
    for (const [route, points] of paths) {
        if (route.a.free) continue;
        if (!route.a.hub && (points.length > 2 || route.b.hub)) {
            leads[route.a.variable].push([points, 0, points[1]]);
        }
        if (!route.b.hub && (points.length > 2 || route.a.hub)) {
            leads[route.b.variable].push([points, points.length - 1, points.at(-2)]);
        }
    }
    const spans = new Map();
    for (const [index, ends] of leads.entries()) {
        if (ends.length !== 2 || placements[index].ports.length !== 2) continue;
        const [a, b] = ends.map(([, , turn]) => turn);
        const axis = a[0] === b[0] ? 1 : 0;
        if (a[axis] === b[axis] || a[1 - axis] !== b[1 - axis]) continue;
        const low = Math.min(a[axis], b[axis]), high = Math.max(a[axis], b[axis]);
        const center = placements[index].ports.reduce((sum, port) => sum + port.at[axis], 0) / 2;
        const key = [axis, low, high, center].join(',');
        if (!spans.has(key)) spans.set(key, {axis, low, high, center, members: new Set()});
        spans.get(key).members.add(index);
    }
    const extensions = new Map();
    for (const {axis, low, high, center, members} of spans.values()) {
        const indices = [...members];
        const error = low + high - 2 * center;
        if (!error) continue;
        const sign = Math.sign(error);
        let travel = Math.abs(error) / 2;
        if (state.equalities[axis].some(({a, b}) => members.has(a) !== members.has(b))) travel = 0;
        const across = 1 - axis;
        for (const index of indices) {
            if (!travel) break;
            const box = geometry.bounds(placements[index]);
            const limit = (other, gap) => {
                if (other[across] >= box[across + 2] + gap || other[across + 2] <= box[across] - gap) return;
                const distance = sign > 0 ? other[axis] - box[axis + 2] : box[axis] - other[axis + 2];
                if (distance >= 0) travel = Math.min(travel, Math.max(0, distance - gap));
            };
            placements.forEach((part, i) => {
                if (!members.has(i)) limit(geometry.bounds(part), Math.max(20, state.boxClearance));
            });
            for (const points of paths.values()) {
                const bounds = routeBounds(points);
                for (const [run, other] of bounds.entries()) {
                    if (!leads[index].some(([line, end]) => line === points && run === (end ? bounds.length - 1 : 0))) {
                        limit(other, Math.max(GRID, wireClearance));
                    }
                }
            }
            for (const [points, end, turn] of leads[index]) {
                const distance = sign * (turn[axis] - points[end][axis]);
                if (distance > 0) travel = Math.min(travel, Math.max(0, distance - WIRE));
            }
        }
        const shift = sign * Math.floor(travel / GRID) * GRID;
        if (shift) {
            const move = point => point.map((v, i) => i === axis ? v + shift : v);
            for (const index of indices) {
                const part = placements[index];
                placements[index] = {...part, at: move(part.at),
                    ports: part.ports.map(port => ({...port, at: move(port.at)}))};
                for (const [points, end] of leads[index]) points[end] = move(points[end]);
            }
        }
        // A free outside rail can absorb the residual without moving a symbol,
        // shortening any run, or changing the order of the wire tracks.
        const residual = error - 2 * shift;
        if (!allowExpansion || Math.abs(residual) < GRID) continue;
        const rail = sign > 0 ? low : high;
        const key = [axis, rail].join(',');
        if (Math.abs(extensions.get(key)?.residual ?? 0) < Math.abs(residual)) {
            extensions.set(key, {axis, rail, residual, sign});
        }
    }
    for (const {axis, rail, residual, sign} of extensions.values()) {
        const points = [...paths.values()].flat();
        if (points.some(point => sign * (point[axis] - rail) < 0) ||
            placements.some(part => part.ports.some(port => sign * (port.at[axis] - rail) <= 0))) continue;
        const onRail = [...paths].filter(([, run]) => run.some(point => point[axis] === rail));
        if (onRail.some(([route]) => route.a.free || route.node !== onRail[0][0].node)) continue;
        expanded = true;
        for (const [, run] of onRail) {
            for (const [i, point] of run.entries()) {
                if (point[axis] === rail) run[i] = point.map((v, dimension) => dimension === axis ? v - residual : v);
            }
        }
    }
    // Other parts sharing a newly extended rail may now have room to slide.
    if (expanded) balanceRailSpans(state, layout, geometry, wireClearance, false);
}

function resolveExplicitPreview(parsed, entries, geometry, board, {wireClearance, boxClearance}) {
    const place = draft => {
        const state = buildRoutes(draft, entries);
        state.boxClearance = boxClearance;
        const layout = placeConnectedGroups(draft, state, entries, geometry, board, wireClearance);
        if (!draft.missing?.size) balanceRailSpans(state, layout, geometry, wireClearance);
        return {...layout, state, missing: draft.missing};
    };
    try {
        return place(parsed);
    } catch (error) {
        if (!(error instanceof TypeError) || !parsed.fromTo) throw error;
        const inferred = [...parsed.fromTo].filter(([, route]) => route.inferred);
        if (!inferred.length) throw error;
        // Preserve the authored geometry. Add only straight continuations
        // that can coexist with the existing routes and alignment constraints.
        const fromTo = new Map(parsed.fromTo), missing = new Map(parsed.missing);
        for (const [node, route] of inferred) {
            fromTo.delete(node);
            missing.set(node, [route.from, route.to]);
        }
        let preview = place({...parsed, fromTo, missing});
        for (const [node, route] of inferred) {
            fromTo.set(node, route);
            missing.delete(node);
            try {
                preview = place({...parsed, fromTo, missing});
            } catch (rejected) {
                if (!(rejected instanceof TypeError)) throw rejected;
                fromTo.delete(node);
                missing.set(node, [route.from, route.to]);
            }
        }
        return preview;
    }
}

function placeDrawing(parsed, geometry, board, spacing) {
    const parts = parsed.parts.slice().sort((a, b) => compareDrawingReferences(a.id, b.id));
    const place = input => {
        const oriented = new Map();
        const draft = input.fromTo ? {...input, ...completeStraightRoutes(input, geometry)} : input;
        const entries = parts.map(draft.orient || (part => orientPart(part, input, geometry, oriented)));
        const requests = new Map([...(input.fromTo || [])].filter(([, route]) => !route.directions));
        const provisional = new Set(requests.keys());
        const placeDraft = (drawing, deferred = provisional) =>
            ({...resolveExplicitPreview(drawing, entries, geometry, board, spacing), entries, provisional, deferred, requests});
        try {
            return placeDraft(draft);
        } catch (error) {
            if (!(error instanceof TypeError) || !input.fromTo) throw error;
            const implicitLeads = input.annotations.filter(item => item.type === 'port' && !input.fromTo.has(item.node))
                .flatMap(({node}) => {
                    const terminals = parts.flatMap(part => part.nodes.flatMap((id, index) =>
                        id === node ? [`${part.id}.${index + 1}`] : []));
                    return terminals.length === 1 ? [[node, terminals]] : [];
                });
            const delayed = new Map([...provisional].map(node => {
                const {from, to, external} = input.fromTo.get(node);
                return [node, external ? [from] : [from, to]];
            }));
            for (const leads of [delayed, new Map([...delayed, ...implicitLeads])]) {
                if (!leads.size) continue;
                try {
                    return placeDraft({...draft, missing: new Map([...draft.missing, ...leads])}, new Set(leads.keys()));
                } catch (rejected) {
                    if (!(rejected instanceof TypeError)) throw rejected;
                }
            }
            throw error;
        }
    };
    try {
        return place(parsed);
    } catch (error) {
        if (!(error instanceof TypeError) || !parsed.fromTo) throw error;
        // The node list has already been validated. Recover compatible route
        // sentences in authoring order and route the others provisionally.
        const authored = [...parsed.fromTo].filter(([, route]) => route.directions)
            .sort((a, b) => a[1].line - b[1].line);
        if (!authored.length) throw error;
        for (const [node, route] of authored.slice().reverse()) {
            const fromTo = new Map(parsed.fromTo);
            fromTo.set(node, {...route, directions: null});
            try {
                return place({...parsed, fromTo});
            } catch (rejected) {
                if (!(rejected instanceof TypeError)) throw rejected;
            }
        }
        const fromTo = new Map([...parsed.fromTo].map(([node, route]) => [node, {...route, directions: null}]));
        const input = {...parsed, fromTo};
        let preview;
        try {
            preview = place(input);
        } catch (rejected) {
            if (!(rejected instanceof TypeError)) throw rejected;
            throw error;
        }
        for (const [node, route] of authored) {
            const fallback = fromTo.get(node);
            fromTo.set(node, route);
            try {
                preview = place(input);
            } catch (rejected) {
                if (!(rejected instanceof TypeError)) throw rejected;
                fromTo.set(node, fallback);
            }
        }
        return preview;
    }
}

function followsRequestedDirections(points, start, requested) {
    if (!points) return false;
    const ordered = points[0].every((value, axis) => value === start[axis]) ? points : points.slice().reverse();
    let matched = 0, previous;
    for (let index = 1; index < ordered.length; index++) {
        const direction = directionName(ordered[index].map((value, axis) => value - ordered[index - 1][axis]));
        if (direction !== previous && direction === requested[matched]) matched++;
        previous = direction;
    }
    return matched === requested.length;
}

function routeProvisionalWires(result, {entries, paths, missing, deferred, requests}, geometry, board) {
    if (!deferred.size) return [];
    const ends = new Map(), obstacles = new Map(), occupied = new Map();
    const reserve = (point, node) => {
        const key = point.join(',');
        if (!obstacles.has(key)) obstacles.set(key, new Set());
        obstacles.get(key).add(node);
    };
    const record = (points, node) => {
        points.forEach(point => reserve(point, node));
        recordBoardRoute(points, node, occupied, board.grid);
    };
    for (const [route, points] of paths) record(points, route.node);
    const existing = new Map([...paths].map(([route, points]) => [route.node, points]));
    result.placements.forEach((part, index) => part.ports.forEach(({at, node, port}, terminal) => {
        if (!ends.has(node)) ends.set(node, []);
        ends.get(node).push({at, direction: entries[index].outward[terminal], ref: `${part.id}.${port}`});
        reserve(at, node);
    }));
    const bounds = result.placements.map(geometry.bounds);
    const recovered = [];
    for (const node of deferred) {
        const request = requests.get(node);
        const requested = request?.requestedDirections ?? [];
        const ordinary = existing.get(node);
        const terminals = ends.get(node);
        if ((!missing?.has(node) && !requested.length) || !terminals?.length || terminals.length > 2) continue;
        const a = terminals.find(terminal => terminal.ref === request?.from) ?? terminals[0];
        const b = terminals.find(terminal => terminal !== a);
        const excluded = new Set([...obstacles].filter(([, nodes]) => [...nodes].some(id => id !== node))
            .map(([point]) => point));
        const occupiedByAnotherNode = at => excluded.has(at.join(',')) ||
            [...(occupied.get(at.join(',')) || [])].some(([id]) => id !== node);
        if (terminals.some(({at}) => occupiedByAnotherNode(at))) continue;
        const settings = {...board, clearance: 0, bendCost: WIRE, strictTerminalDirections: true,
            startDirection: a.direction, finishDirection: b?.direction.map(value => -value)};
        let route;
        if (!b && !ordinary) {
            // For a free end, keep a straight lead up to the first obstacle.
            let end = a.at;
            for (let length = GRID; length <= WIRE; length += GRID) {
                const next = a.at.map((value, axis) => value + a.direction[axis] * length);
                if (occupiedByAnotherNode(next) || !segmentClear(end, next, bounds)) break;
                end = next;
            }
            if (end !== a.at) route = [a.at, end];
        }
        const target = b?.at ?? ordinary?.[0] ?? route?.at(-1);
        if (target && !followsRequestedDirections(ordinary ?? route, a.at, requested)) {
            const attempts = requested.length ? [
                {...settings, requiredDirections: requested.map(name => drawingDirections[name]), requiredRunLength: WIRE},
                settings
            ] : [settings];
            search: for (const constraints of attempts) {
                // A safe existing wire is the fallback when the direction
                // words fail. Leave its geometry in place in that case.
                if (!constraints.requiredDirections && (ordinary || route)) break;
                for (const allowCrossings of ordinary || route ? [false] : [false, true]) {
                    try {
                        route = automaticRoute(a.at, target, bounds, excluded, occupied, node, {...constraints, allowCrossings});
                        break search;
                    } catch (error) {
                        if (!(error instanceof RangeError)) throw error;
                    }
                }
            }
        }
        if (!route || route.length < 2) continue;
        graphWireBoxes(result, node, route, board, `input:provisional:${node}`);
        const firstLeg = routeBounds(route)[0];
        result.nodePoints.set(node, [0, 1].map(axis => Math.round((firstLeg[axis] + firstLeg[axis + 2]) / (2 * GRID)) * GRID));
        record(route, node);
        const last = route.at(-1), prior = route.at(-2);
        recovered.push({node, points: route, ...(b ? {} : {
            shortened: route.length === 2 && Math.hypot(last[0] - prior[0], last[1] - prior[1]) < WIRE,
            freeSide: portSide[directionName(prior.map((value, axis) => value - last[axis]))]
        })});
        missing?.delete(node);
    }
    return recovered;
}

// Straight runs propagate from the first port. Branches need room for
// their captions and terminal directions. Closed loops have no starting lead.
function automaticWiring(parsed, geometry, spacing) {
    const ports = parsed.annotations.filter(item => item.type === 'port');
    if (ports.some((port, index) => port.number !== index + 1 || port.side || port.reference !== undefined)) return;
    const externalNodes = ports.map(port => port.node);
    const components = parsed.parts.map(drawingEntry);
    const counts = new Map();
    for (const node of components.flatMap(entry => entry.nodes).concat(externalNodes)) {
        counts.set(node, (counts.get(node) || 0) + 1);
    }
    if ([...counts.values()].some(count => count < 2)) return;
    if (externalNodes.length && components.every(entry => entry.nodes.length <= 2) &&
        [...counts.values()].every(count => count === 2)) return;
    const gap = Math.ceil(spacing.boxClearance / GRID) * GRID;
    return layoutAutomaticBoard({components, externalNodes}, geometry, gap);
}

export function layoutSchematicInput(parsed, geometry, spacing) {
    const board = {grid: GRID, cornerSize: 10, routingMargin: 200};
    const blank = parsed.fromTo && !parsed.fromTo.size && !parsed.junctionPlans.size &&
        !parsed.alignments.length && !parsed.crossovers.length && !parsed.parts.some(part => part.mirrorPort);
    if (blank && !parsed.parts.some(part => part.assembly)) {
        const complete = automaticWiring(parsed, geometry, spacing);
        if (complete) {
            for (const wire of complete.wires) if (parsed.pendingNodes?.has(wire.node)) wire.provisional = true;
            return complete;
        }
    }
    // Authored geometry reserves symbol bodies only. Caption packing belongs to
    // the automatic wiring planner and must never move a requested wire.
    const {symbol, bounds, placement} = geometry;
    const layout = placeDrawing(parsed, {symbol, bounds, placement}, board, spacing);
    const {placements, paths, state, missing, provisional} = layout;
    const result = {grid: GRID, placements, wires: [], externalPorts: [], nodePoints: new Map(), junctionBoxes: [], regions: []};
    const boxed = new Set();
    const recovered = routeProvisionalWires(result, layout, geometry, board);
    const backups = new Map(recovered.map(route => [route.node, route]));
    for (const [index, route] of state.routes.entries()) {
        if (backups.has(route.node)) continue;
        const points = paths.get(route);
        graphWireBoxes(result, route.node, points, board, `input:${route.node}:${index}`);
        for (const [point, at] of [[route.a, points[0]], [route.b, points.at(-1)]]) {
            if (point.junctionBox && !boxed.has(point.variable)) {
                boxed.add(point.variable);
                result.junctionBoxes.push({node: route.node, at});
            }
        }
        result.nodePoints.set(route.node, points[0].map((value, axis) =>
            Math.round((value + points[1][axis]) / (2 * GRID)) * GRID));
        if (route.b.hub) result.nodePoints.set(route.node, points.at(-1));
    }
    for (const {node, shortened} of recovered) {
        if (shortened) provisional.add(node);
    }
    for (const wire of result.wires) {
        if (provisional.has(wire.node) || parsed.pendingNodes?.has(wire.node)) wire.provisional = true;
    }
    for (const annotation of parsed.annotations.filter(item => item.type === 'port')) {
        if (parsed.junctionPlans?.get(annotation.node)?.missing.includes(`port ${annotation.number}`)) continue;
        const free = state.routes.find(route => route.node === annotation.node && route.a.free &&
            (route.port === undefined || route.port === annotation.number));
        const backup = backups.get(annotation.node);
        const at = backup?.freeSide ? backup.points.at(-1) :
            free ? paths.get(free)[0] : result.nodePoints.get(annotation.node);
        if (!at && missing?.has(annotation.node)) continue;
        result.externalPorts.push({port: annotation.number, node: annotation.node, at,
            ...(!free && !backup?.freeSide ? {onWire: true} : {}),
            ...(annotation.reference === undefined ? {} : {reference: annotation.reference}),
            side: annotation.side ?? backup?.freeSide ?? portSide[free?.directions[0]]});
    }
    if (parsed.crossovers.length || parsed.fromTo) {
        result.wireRoutes = Array.from(paths, ([{node}, points]) => ({node, points}))
            .filter(({node}) => !backups.has(node)).concat(recovered);
    }
    const pending = new Map(missing);
    for (const [node, plan] of parsed.junctionPlans ?? []) if (plan.missing.length) pending.set(node, plan.missing);
    if (pending.size) result.missing = pending;
    if (blank) {
        const byId = new Map(placements.map(part => [part.id, part]));
        result.placements = parsed.parts.map(part => byId.get(part.id));
    }
    return result;
}
