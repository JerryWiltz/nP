// Modified: 2026-12-21
import {drawingDirections, reverseWireDirections} from '../../schematicDirections';
import {completeStraightRoutes, layoutSchematicInput} from './schematicInputLayout';
import {componentLeadDirections} from './schematicCaptions';
import {compareDrawingReferences} from './schematicInputParser';

// Classify electrical nodes before cutting the drawing at the group boundary.
// Multiple drawn copies of a ground still refer to the same electrical node.
function classifyGroups({parts, groups, annotations}) {
    const members = groups.map(group => group.components.map(index => parts[index]));
    // The last declaration containing a part is its innermost group.
    const owners = new Map();
    members.forEach((list, i) => {
        for (const part of list) owners.set(part.id, i);
    });
    // A ground travels with its load and all that load's ancestors. Preserve
    // an explicit group consisting only of ground symbols.
    const standalone = members.map(list => list.every(p => p.groundOwner));
    for (const part of parts) {
        if (!part.groundOwner) continue;
        const source = owners.get(part.groundSource ?? part.id);
        let index = standalone[source] ? source : owners.get(part.groundOwner);
        const belongs = new Set();
        while (index !== undefined) {
            belongs.add(index);
            index = groups[index].parent;
        }
        members.forEach((list, i) => {
            const at = list.indexOf(part);
            if (belongs.has(i) && at < 0) list.push(part);
            if (!belongs.has(i) && at >= 0) list.splice(at, 1);
        });
    }
    const ports = new Set(annotations.filter(item => item.type === 'port').map(item => item.node));
    const counts = new Map();
    for (const part of parts) for (const node of part.nodes) counts.set(node, (counts.get(node) ?? 0) + 1);
    return members.map((list, index) => {
        const {name, parent} = groups[index];
        const internal = new Set(), externalTerminals = [], local = new Map();
        for (const part of list) for (const node of part.nodes) local.set(node, (local.get(node) ?? 0) + 1);
        for (const part of list) part.nodes.forEach((node, i) => {
            if (ports.has(node) || local.get(node) !== counts.get(node)) externalTerminals.push(part.id + '.' + (i + 1));
            else internal.add(node);
        });
        return {name, ...(parent === undefined ? {} : {parent}), components: list.map(part => part.id),
            internalNodes: [...internal], externalTerminals};
    });
}

// Give each cut connection a local port. Keep complete internal branches together.
function localInput(parsed, group, children) {
    const ids = new Set(group.components);
    const boundary = new Set(group.externalTerminals);
    const inside = new Set(), annotations = [], aliases = new Map();
    // Keep taps on a straight outgoing rail with the group when every
    // branch belongs to it. Cut once beyond the final tap.
    const rails = new Map();
    for (const [node, plan] of parsed.junctionPlans ?? []) {
        const {branches, missing} = plan;
        if (!branches.length || !branches.every(branch => boundary.has(branch.terminal))) continue;
        let rail = plan.rail;
        if (!rail && missing.length === 2 && missing.filter(ref => boundary.has(ref)).length === 1) {
            // One internal endpoint and one outside the group define a single
            // rail through the taps. Keep its outside continuation unclaimed.
            const from = missing.find(ref => boundary.has(ref));
            const axis = drawingDirections[branches[0].directions[0]][0] ? 1 : 0;
            if (branches.some(b => drawingDirections[b.directions[0]][axis])) continue;
            const direction = axis ? 'down' : 'right';
            rail = {from, directions: [direction], tapLeg: 0, inferred: true, line: branches[0].line};
        } else if (!rail || rail.directions.length !== 1 || missing.length) continue;
        const start = boundary.has(rail.from), end = boundary.has(rail.to);
        if (start === end) continue;
        const number = annotations.length + 1;
        annotations.push({type: 'port', number, node});
        const direction = start ? rail.directions[0] : reverseWireDirections(rail.directions)[0];
        rails.set(node, {...plan, missing: [], rail: {...rail, external: true, from: start ? rail.from : rail.to,
            to: 'port ' + number, directions: [direction]}, branches: start ? branches : branches.slice().reverse()});
    }
    const parts = group.components.slice().sort(compareDrawingReferences).map(id => {
        const part = parsed.declarations.get(id);
        const nodes = part.nodes.map((node, index) => {
            const terminal = id + '.' + (index + 1);
            if (rails.has(node) || !boundary.has(terminal)) {
                inside.add(node);
                if (parsed.groundNodes?.has(node)) aliases.set(node, parsed.groundNodes.get(node));
                return node;
            }
            let local = '@' + terminal;
            while (parsed.nodes?.has(local) || parsed.parts.some(p => p.nodes.includes(local))) local += '_';
            annotations.push({type: 'port', number: annotations.length + 1, node: local});
            aliases.set(local, parsed.groundNodes?.get(node) ?? node);
            return local;
        });
        const copy = {...part, nodes};
        if (part.entry) copy.entry = {...part.entry, nodes};
        if (part.approachFrom && !ids.has(part.approachFrom.id)) {
            delete copy.approachFrom;
            if (!copy.directions.length) copy.directions = ['right'];
        }
        if (part.previous && !ids.has(part.previous)) delete copy.previous;
        return copy;
    });
    const routes = map => new Map([...map].filter(([node]) => inside.has(node)));
    const names = new Set(children.map(child => child.name));
    const alignments = parsed.alignments.map(rule => ({...rule,
        references: rule.references.filter(ref => ids.has(ref.split('.')[0]) || names.has(ref))}))
        .filter(rule => rule.references.length > 1);
    const input = {parts, annotations, alignments, moves: parsed.moves?.filter(op => names.has(op.name)), declarations: new Map(parts.map(part => [part.id, part])),
        crossovers: parsed.crossovers.filter(row => inside.has(row.underNode) && inside.has(row.overNode))};
    if (parsed.fromTo) {
        input.fromTo = routes(parsed.fromTo);
        input.junctionPlans = routes(parsed.junctionPlans);
        for (const [node, plan] of rails) input.junctionPlans.set(node, plan);
        input.pendingNodes = new Set([...parsed.pendingNodes].filter(node => inside.has(node)));
    }
    if ([...aliases.keys()].some(node => inside.has(node))) input.groundNodes = aliases;
    return {input, inside, aliases, rails};
}

export function localLayout(parsed, group, geometry, spacing, details, spans, scope) {
    const {input, inside, aliases, rails} = localInput(parsed, group, scope?.children ?? []);
    // Read the local lead orientation before imposing any inferred rail.
    // A receiving arm may face left even when the signal travels right.
    const inferred = [...rails].filter(([, plan]) => plan.rail.inferred);
    if (inferred.length && !scope) {
        const junctionPlans = new Map(input.junctionPlans);
        for (const [node] of inferred) junctionPlans.delete(node);
        const {orient} = completeStraightRoutes({...input, junctionPlans}, geometry);
        for (const [, {rail}] of inferred) {
            const [id, pin] = rail.from.split('.');
            const outward = orient(input.declarations.get(id)).outward[pin - 1];
            const direction = drawingDirections[rail.directions[0]];
            if (outward.some((v, i) => v * direction[i] < 0)) {
                rail.directions = reverseWireDirections(rail.directions);
            }
        }
    }
    input.spans = spans;
    const result = scope ? scope.solve(input, geometry) : layoutSchematicInput(input, geometry, spacing);
    const placements = result.placements.slice().sort((a, b) => compareDrawingReferences(a.id, b.id));
    const original = node => aliases.get(node) ?? node;
    const wires = result.wires.filter(wire => inside.has(wire.node));
    const bounds = placements.map(geometry.bounds);
    const points = placements.flatMap(p => p.ports.map(port => port.at)).concat(wires.flatMap(w => w.points));
    for (const [x, y] of points) bounds.push([x, y, x, y]);
    const [left, top, right, bottom] = [0, 1, 2, 3].map(i =>
        (i < 2 ? Math.min : Math.max)(...bounds.map(box => box[i])));
    const exposed = new Set(group.externalTerminals);
    const anchor = placements.flatMap(p => p.ports.filter(port => exposed.has(p.id + '.' + port.port)))[0];
    const [x, y] = (anchor ?? placements[0].ports[0]).at;
    const relative = at => [at[0] - x, at[1] - y];
    const terminals = new Map();
    const components = placements.map(p => {
        const symbol = geometry.symbol({part: p.part, nodes: p.ports});
        const directions = componentLeadDirections(p, symbol);
        const ports = p.ports.map(({port, node, at}) => {
            const terminal = p.id + '.' + port;
            const data = {port, node: original(node), at: relative(at)};
            terminals.set(terminal, {terminal, node: data.node, at: data.at, direction: directions[port - 1].map(value => value || 0)});
            return data;
        });
        return {id: p.id, at: relative(p.at), sourcePort: p.sourcePort, rotation: p.rotation,
            mirrorX: Boolean(p.mirrorX), mirrorY: Boolean(p.mirrorY), ports};
    });
    if (details) {
        const outlets = new Map();
        for (const [node, {rail}] of rails) {
            const port = result.externalPorts.find(p => p.node === node);
            if (port) outlets.set(node, {terminal: rail.from, node, at: relative(port.at),
                direction: drawingDirections[rail.directions[0]]});
        }
        details.set(group, {scope, placements, wires, relative, original, result, outlets});
    }
    const unresolved = new Set([...result.missing?.keys() ?? [], ...wires.filter(w => w.provisional).map(w => w.node)]);
    return {bounds: [left - x, top - y, right - x, bottom - y], components,
        wires: wires.map(w => ({node: original(w.node), points: w.points.map(relative)})),
        terminals: group.externalTerminals.map(ref => terminals.get(ref)),
        ...(unresolved.size ? {unresolvedNodes: [...unresolved].map(original)} : {})};
}

// Only an operated group needs to replace its descendants in the outside
// solve. A documentation wrapper must not change the drawing.
export function layoutSchematicGroups(parsed, geometryForCount, spacing, details, solve) {
    if (!parsed.groups?.length) return;
    const groups = classifyGroups(parsed);
    const active = new Set(parsed.alignments.flatMap(rule => rule.references).concat(
        (parsed.moves ?? []).map(op => op.name)));
    const scopes = new Map();
    for (const group of groups) {
        if (!active.has(group.name)) continue;
        let parent = groups[group.parent];
        while (true) {
            if (!scopes.has(parent)) scopes.set(parent, []);
            scopes.get(parent).push(group);
            if (!parent || active.has(parent.name)) break;
            parent = groups[parent.parent];
        }
    }
    for (const group of groups.slice().reverse()) {
        const children = scopes.get(group);
        const scope = children && {children, solve: (input, geometry) => solve(input, children, geometry)};
        try {
            group.localLayout = localLayout(parsed, group, geometryForCount(group.components.length), spacing, details,
                undefined, scope);
        } catch (error) {
            // A documentation group may depend on constraints outside its boundary.
            if (!(error instanceof TypeError || error instanceof RangeError) ||
                !/^(Path line \d+:|Schematic input:|Automatic layout )/.test(error.message)) throw error;
            group.localLayout = {error: error.message};
        }
    }
    return {groups, outer: scopes.get(undefined) ?? []};
}

export function indexGroupWires(groups, wires, aliases) {
    const indices = new Map();
    wires.forEach(({node}, index) => {
        if (!indices.has(node)) indices.set(node, []);
        indices.get(node).push(index);
    });
    for (const group of groups) {
        group.internalWires = group.internalNodes.flatMap(node => indices.get(node) ?? []);
        if (aliases) group.internalNodes = [...new Set(group.internalNodes.map(node => aliases.get(node) ?? node))];
    }
}
