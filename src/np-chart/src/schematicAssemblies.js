// Modified: 2026-12-21
import {drawingDirections, reverseWireDirections} from '../../schematicDirections';
import {MIN_STRAIGHT_WIRE_LENGTH} from './schematicPlacementConstraints';
import {boundsOverlap} from './schematicBounds';
import {localLayout} from './schematicGroupLayout';
import {drawingError} from './schematicInputParser';
import {rotateVector} from './schematicTerminalGeometry';
import {componentLeadDirections} from './schematicCaptions';
import {placeBoardNodeMarkers, wireJunctions} from './schematicNodeMarkers';

const GRID = 10;
const MAX_GRID_EXTENSION = 40;
const clean = value => Math.round(value * 1e9) / 1e9;
const add = (a, b) => a.map((value, i) => clean(value + b[i]));
const subtract = (a, b) => a.map((value, i) => clean(value - b[i]));
const center = bounds => [0, 1].map(i => (bounds[i] + bounds[i + 2]) / 2);
const angle = ([x, y]) => Math.atan2(y, x) * 180 / Math.PI;

function boundsOf(points) {
    return [0, 1, 2, 3].map(i => (i < 2 ? Math.min : Math.max)(...points.map(p => p[i % 2])));
}

// Compose rigid transforms in group coordinates. Reflection reverses the
// winding of every member, including grounds and other single-port symbols.
function transformFor(group, operations) {
    const local = group.localLayout;
    const terminals = new Map(local.components.flatMap(c => c.ports.map(p => [c.id + '.' + p.port, p.at])));
    const steps = [];
    const apply = (point, vector = false) => {
        for (const {origin, axis, degrees} of steps) {
            const delta = vector ? point : subtract(point, origin);
            const next = axis === undefined ? rotateVector(delta, degrees) :
                delta.map((v, i) => i === axis ? -v : v);
            point = vector ? next : add(origin, next);
        }
        return point;
    };
    const terminal = ref => {
        if (!terminals.has(ref)) drawingError(0, ref + ' must be a terminal in group ' + group.name + '.');
        return apply(terminals.get(ref));
    };
    let reflected = false;
    for (const op of operations) {
        if (op.action === 'mirror') {
            steps.push({origin: apply(center(local.bounds)), axis: op.axis === 'horizontal' ? 1 : 0});
            reflected = !reflected;
        } else {
            const origin = terminal(op.pivot);
            const vector = subtract(terminal(op.target), origin);
            if (!Math.hypot(...vector)) drawingError(op.line, 'rotate needs two distinct terminal positions.');
            // The requested bearing is counterclockwise. SVG y increases downward.
            const degrees = -op.angle - angle(vector);
            steps.push({origin, degrees});
        }
    }
    const rotation = angle(apply([1, 0], true));
    return {apply, reflected, rotation};
}

function outwardRoute(parsed, node, ref) {
    const junction = parsed.junctionPlans.get(node);
    const branch = junction?.branches.find(b => b.terminal === ref);
    const route = parsed.fromTo.get(node) ?? junction?.rail;
    if (branch) return reverseWireDirections(branch.directions)[0];
    if (route?.directions) {
        if (route.from === ref) return route.directions[0];
        if (route.to === ref) return reverseWireDirections(route.directions)[0];
    }
}

// Follow the lead to the next grid line perpendicular to the requested
// wire's transverse axis. The other coordinate can stay fractional there.
function exitFor(at, vector, requested, bounds, terminal) {
    const axis = requested ? (drawingDirections[requested][0] ? 0 : 1) :
        (Math.abs(vector[0]) + 1e-10 >= Math.abs(vector[1]) ? 0 : 1);
    const across = 1 - axis;
    const outward = requested ? drawingDirections[requested] :
        vector.map((v, i) => i === axis ? Math.sign(v) : 0);
    const sign = outward[axis];
    const step = vector[across];
    let bend = at;
    if (at[across] % GRID) {
        // Preserve the lead direction until it would exceed the extension
        // limit. Then use the closest direction on the same grid line.
        const parallel = Math.abs(step) < 1e-10;
        const snap = parallel ? Math.round : step > 0 ? Math.ceil : Math.floor;
        const grid = snap(at[across] / GRID) * GRID;
        const delta = grid - at[across];
        const limit = Math.floor(Math.sqrt(MAX_GRID_EXTENSION ** 2 - delta ** 2) * 1e9) / 1e9;
        const run = parallel ? Infinity : Math.abs(vector[axis] * delta / step);
        bend = at.slice();
        bend[axis] = clean(at[axis] + Math.sign(vector[axis]) * Math.min(run, limit));
        bend[across] = grid;
    }
    const edge = bounds[axis + (sign > 0 ? 2 : 0)];
    const port = bend.slice();
    port[axis] = sign * Math.ceil(Math.max(sign * bend[axis], sign * edge) / GRID) * GRID;
    return {terminal, at, bend, port, outward};
}

function makeAssembly(group, details, parsed, geometry, id, preferHorizontal) {
    const local = group.localLayout;
    if (local.error) drawingError(0, 'group ' + group.name + ': ' + local.error);
    if (local.unresolvedNodes) drawingError(0, 'complete the internal routes in ' + group.name + ' first.');
    const ops = (parsed.moves ?? []).filter(op => op.name === group.name && op.action);
    const {apply, rotation, reflected} = transformFor(group, ops);
    const {placements, relative} = details;
    const parts = placements.map(p => ({...p, at: apply(relative(p.at)),
        rotation: (rotation + (reflected ? -p.rotation : p.rotation) + 360) % 360,
        mirrorY: reflected !== Boolean(p.mirrorY),
        ports: p.ports.map(port => ({...port, node: parsed.declarations.get(p.id).nodes[port.port - 1], at: apply(relative(port.at))}))}));
    const bounds = boundsOf(parts.flatMap(p => {
        const box = geometry.bounds(p);
        return [box.slice(0, 2), box.slice(2), ...p.ports.map(t => t.at)];
    }).concat(local.wires.flatMap(w => w.points.map(point => apply(point)))));
    const leads = local.terminals.filter(t => !details.outlets.has(t.node)).concat([...details.outlets.values()]);
    let preferred = false;
    const exits = leads.map(t => {
        const [name, number] = t.terminal.split('.');
        const node = parsed.declarations.get(name).nodes[Number(number) - 1];
        const at = apply(t.at), vector = apply(t.direction, true);
        const requested = outwardRoute(parsed, node, t.terminal);
        const natural = exitFor(at, vector, requested, bounds, t.terminal);
        // Prefer the original left/right flow for multiport fan-out. A lead
        // turned back toward its group must escape on its natural side.
        if (preferHorizontal && leads.length > 2 && !requested && natural.outward[1] &&
            vector[0] * t.direction[0] > 0) {
            const horizontal = exitFor(at, vector, vector[0] > 0 ? 'right' : 'left', bounds, t.terminal);
            const run = boundsOf([horizontal.bend, horizontal.port]);
            if (!parts.some(part => boundsOverlap(run, geometry.bounds(part)))) {
                preferred = true;
                return {...horizontal, node};
            }
        }
        return {...natural, node};
    });
    const ports = exits.map(e => e.port);
    if (!ports.length) ports.push([0, 0]);
    const nodes = exits.map(e => e.node);
    const assembly = {group, details, parts, exits, apply, rotation, reflected, bounds, id, preferred, preferHorizontal};
    const entry = {designator: id, nodes, part: {symbol: 'assembly', kind: 'component'},
        geometry: {ports, bodyBounds: bounds, outward: exits.map(e => e.outward)}};
    return {id, entry, nodes, count: nodes.length, assembly, line: 0};
}

function assemblyInput(parsed, assemblies, geometry) {
    const outlets = new Map();
    const members = new Set(), references = new Map(), anchors = new Map(), internal = new Set();
    for (const part of assemblies) {
        const {id, assembly: {parts, group, exits, bounds}} = part;
        const origin = part.entry.geometry.ports[0];
        const anchor = (ref, at) => anchors.set(ref, {id, offset: subtract(at, origin)});
        anchor(group.name, center(bounds));
        for (const child of part.assembly.details.scope?.children ?? []) {
            const children = parts.filter(member => child.components.includes(member.id));
            anchor(child.name, center(boundsOf(children.flatMap(member => {
                const box = geometry.bounds(member);
                return [box.slice(0, 2), box.slice(2), ...member.ports.map(p => p.at)];
            }))));
        }
        for (const member of parts) {
            members.add(member.id);
            anchor(member.id, center(geometry.bounds(member)));
            for (const t of member.ports) anchor(member.id + '.' + t.port, t.at);
        }
        exits.forEach((e, i) => references.set(e.terminal, id + '.' + (i + 1)));
        for (const [node, outlet] of part.assembly.details.outlets) outlets.set(node, outlet);
        for (const node of group.internalNodes) internal.add(node);
    }
    const ref = name => references.get(name) ?? name;
    const outside = ([node]) => !internal.has(node);
    const route = r => r && {...r, from: ref(r.from), to: ref(r.to)};
    const parts = parsed.parts.filter(p => !members.has(p.id)).concat(assemblies);
    const alignments = parsed.alignments.filter(rule => {
        const first = anchors.get(rule.references[0]);
        return !first || !rule.references.every(name => anchors.get(name)?.id === first.id);
    });
    const fromTo = new Map([...parsed.fromTo].filter(outside).map(([node, r]) => [node, route(r)]));
    for (const [node, outlet] of outlets) {
        const {rail} = parsed.junctionPlans.get(node);
        if (!rail) continue;
        const reverse = rail.from !== outlet.terminal;
        const directions = reverse ? reverseWireDirections(rail.directions) : rail.directions;
        fromTo.set(node, {...rail, from: ref(outlet.terminal), to: ref(reverse ? rail.from : rail.to),
            directions, requestedDirections: directions});
    }
    return {...parsed, parts, alignments, groupAnchors: anchors,
        declarations: new Map(parts.map(p => [p.id, p])),
        fromTo,
        junctionPlans: new Map([...parsed.junctionPlans].filter(outside).filter(([node]) => !outlets.has(node)).map(([node, plan]) =>
            [node, {...plan, rail: route(plan.rail), missing: plan.missing.map(ref),
                branches: plan.branches.map(b => ({...b, terminal: ref(b.terminal)}))}]))};
}

// Parallel straight connections transfer the space needed by their neighbors
// to the sending group. Widen its internal runs before fixing its geometry.
function fitParallelExits(part, assemblies, parsed, geometry, spacing) {
    const {group, exits, apply} = part.assembly;
    const ports = new Set(parsed.annotations.filter(a => a.type === 'port').map(a => a.node));
    // Map the measured page separation back into the local layout. A mirror
    // can reverse the order of the terminals, and a quarter turn swaps axes.
    const basis = [[1, 0], [0, 1]].map(vector => apply(vector, true));
    const spans = [];
    for (const axis of [0, 1]) {
        const localAxis = basis.findIndex(vector => Math.abs(vector[axis]) === 1 && !vector[1 - axis]);
        if (localAxis < 0) continue;
        const lanes = [];
        for (const exit of exits) {
            if (exit.outward[axis]) continue;
            const route = parsed.fromTo.get(exit.node) ?? parsed.junctionPlans.get(exit.node)?.rail;
            if (route && route.directions?.length !== 1) continue;
            for (const neighbor of assemblies) {
                if (neighbor === part) continue;
                const {bounds, exits: leads} = neighbor.assembly;
                const lead = leads.find(e => e.node === exit.node && e.outward[1 - axis] === -exit.outward[1 - axis]);
                if (!lead) continue;
                // Include a port lead that projects into the space between
                // branches. Two visible port dots must not land together.
                const ends = leads.filter(e => ports.has(e.node) && e.outward[axis])
                    .map(e => e.port[axis] + e.outward[axis] * MIN_STRAIGHT_WIRE_LENGTH);
                const before = lead.port[axis] - bounds[axis], after = bounds[axis + 2] - lead.port[axis];
                lanes.push({exit, neighbor, before, after,
                    start: Math.max(before, lead.port[axis] - Math.min(...ends)),
                    end: Math.max(after, Math.max(...ends) - lead.port[axis])});
            }
        }
        lanes.sort((a, b) => a.exit.port[axis] - b.exit.port[axis]);
        for (const [i, a] of lanes.entries()) for (const b of lanes.slice(i + 1)) {
            if (a.neighbor === b.neighbor || a.exit.outward[1 - axis] !== b.exit.outward[1 - axis]) continue;
            const required = Math.max(a.after + b.before + spacing.boxClearance, a.end + b.start + 2 * GRID);
            const gap = Math.ceil(required / GRID) * GRID;
            if (gap <= b.exit.port[axis] - a.exit.port[axis]) continue;
            const [first, last] = basis[localAxis][axis] > 0 ?
                [a.exit.terminal, b.exit.terminal] : [b.exit.terminal, a.exit.terminal];
            // Preserve a centered internal alignment when splitting the extra space.
            const mid = (a.exit.port[axis] + b.exit.port[axis]) / 2;
            const aligned = parsed.alignments.filter(rule => rule.axis === localAxis).flatMap(rule => rule.references);
            const centerRef = part.assembly.parts.find(member =>
                (aligned.includes(member.id) || member.ports.length > 2) &&
                center(geometry.bounds(member))[axis] === mid)?.id;
            if (centerRef) {
                const half = Math.ceil(gap / (2 * GRID)) * GRID;
                spans.push({axis: localAxis, references: [first, centerRef], gap: half},
                    {axis: localAxis, references: [centerRef, last], gap: half});
            } else spans.push({axis: localAxis, references: [first, last], gap});
        }
    }
    if (!spans.length) return part;
    const details = new Map();
    const adjusted = {...group};
    adjusted.localLayout = localLayout(parsed, group, geometry, spacing, details, spans, part.assembly.details.scope);
    const fitted = makeAssembly(adjusted, details.get(group), parsed, geometry, part.id, part.assembly.preferHorizontal);
    fitted.assembly.group = group;
    return fitted;
}

export function prepareAssemblies(parsed, groups, details, geometry, spacing, preferHorizontal = true) {
    const names = new Set(parsed.alignments.flatMap(rule => rule.references));
    const assemblies = [];
    for (const group of groups ?? []) {
        if (!details.get(group)?.scope && !names.has(group.name) && !parsed.moves?.some(op => op.action && op.name === group.name)) continue;
        if (!parsed.fromTo) drawingError(0, 'group operations require component declarations or from-to routes.');
        let id = '__assembly' + assemblies.length;
        while (parsed.declarations.has(id)) id += '_';
        assemblies.push(makeAssembly(group, details.get(group), parsed, geometry, id, preferHorizontal));
    }
    if (!assemblies.length) return {input: parsed, groups, assemblies};
    const fitted = assemblies.map(part => fitParallelExits(part, assemblies, parsed, geometry, spacing));
    // A rigid rotation can project two parallel outputs onto adjacent or
    // identical tracks. Moving the neighbors cannot separate those tracks.
    const gap = Math.max(2 * GRID, spacing.wireClearance);
    const crowded = fitted.some(({assembly: {preferred, exits}}) => preferred &&
        exits.some((a, i) => a.outward[0] && exits.slice(i + 1).some(b =>
            b.outward[0] === a.outward[0] && Math.abs(a.port[1] - b.port[1]) < gap)));
    if (crowded) return prepareAssemblies(parsed, groups, details, geometry, spacing, false);
    const input = assemblyInput(parsed, fitted, geometry);
    const outside = groups.map(group => {
        const proxy = assemblies.find(p => p.assembly.group === group);
        return proxy ? {name: group.name, components: [proxy.id], internalNodes: []} : group;
    });
    return {input, groups: outside, assemblies: fitted};
}

// Replace the temporary boundary connection with the exact bend. The straight
// part of the external run absorbs the difference, retaining its grid line.
function connectExit(result, exit, shift) {
    const port = add(exit.port, shift), bend = add(exit.bend, shift), at = add(exit.at, shift);
    const match = point => point.every((v, i) => v === port[i]);
    for (const wire of [...result.wires, ...result.wireRoutes ?? []]) {
        if (wire.node !== exit.node || wire.assembly || wire.gridExtension) continue;
        const index = wire.points.findIndex(match);
        if (index < 0) continue;
        wire.points[index] = bend;
        if (!wire.boardTile) continue;
        const other = wire.points[1 - index];
        wire.boardTile.length = Math.hypot(...subtract(other, bend));
        const marker = bend.map((v, i) => Math.round((other[i] + v) / (2 * GRID)) * GRID);
        result.nodePoints.set(exit.node, marker);
    }
    const length = Math.hypot(...subtract(bend, at));
    if (length) result.wires.push({node: exit.node, points: [at, bend], gridExtension: true,
        boardTile: {kind: 'wire', id: 'extension:' + exit.terminal, length}});
}

export function expandAssemblies(result, prepared, geometry, wireIntersections) {
    for (const proxy of prepared.assemblies) {
        const {id, group, details, parts, exits, apply, rotation, reflected} = proxy.assembly;
        const turn = (angle = 0) => rotation + (reflected ? -angle : angle);
        const index = result.placements.findIndex(p => p.id === id);
        const shift = subtract(result.placements[index].at, proxy.entry.geometry.ports[0]);
        const transform = at => add(apply(details.relative(at)), shift);
        const move = at => add(at, shift);
        const translated = parts.map(p => ({...p, assembly: id, at: move(p.at),
            ports: p.ports.map(t => ({...t, at: move(t.at)}))}));
        result.placements.splice(index, 1, ...translated);
        if (result.missing) {
            for (const [node, refs] of result.missing) {
                result.missing.set(node, refs.map(ref => ref.startsWith(id + '.') ?
                    exits[Number(ref.slice(id.length + 1)) - 1].terminal : ref));
            }
        }
        const offset = prepared.groups.find(g => g.name === group.name)?.move;
        if (offset) group.move = offset;
        for (const exit of exits) connectExit(result, exit, shift);
        const nodes = new Set(details.wires.map(w => w.node));
        const routes = (details.result.wireRoutes ?? details.wires).filter(w => nodes.has(w.node));
        const crossings = wireIntersections(routes.filter(w => !w.assembly && !w.gridExtension))
            .concat(details.result.assemblyCrossings ?? []);
        for (const {at, horizontalNode, verticalNode, rotation: inner} of crossings) {
            (result.assemblyCrossings ??= []).push({at: transform(at), rotation: turn(inner),
                horizontalNode: details.original(horizontalNode), verticalNode: details.original(verticalNode)});
        }
        const plain = details.wires.filter(w => !w.assembly && !w.gridExtension);
        const markers = placeBoardNodeMarkers({...details.result, wires: plain}, crossings.map(cross => ({
            at: cross.at, underNode: cross.horizontalNode, overNode: cross.verticalNode})));
        for (const [node, point] of markers) {
            if (group.internalNodes.includes(node)) result.nodePoints.set(node, transform(point));
        }
        for (const wire of details.wires) {
            result.wires.push({...wire, assembly: id, rotation: turn(wire.rotation),
                points: wire.points.map(transform),
                boardTile: {...wire.boardTile, id: id + ':' + wire.boardTile.id}});
        }
        const terminals = details.placements.flatMap(p => {
            const directions = componentLeadDirections(p, geometry.symbol({part: p.part, nodes: p.ports}));
            return p.ports.map(t => ({...t, inward: directions[t.port - 1].map(v => -v)}));
        });
        for (const tap of wireJunctions(plain, terminals).concat(details.result.assemblyJunctions ?? [])) {
            (result.assemblyJunctions ??= []).push({node: details.original(tap.node), at: transform(tap.at)});
        }
    }
}
