// Modified: 2026-12-21
import {schematicDrawingSymbols} from './schematicDrawingSymbols';
import {schematicSymbols} from './schematicSymbols';
import {readComponentGroup, drawingDirections, parseAlignmentRow, parseCrossoverRow, parseComponentDrawingFields,
    parseWireDirections, reverseWireDirections, parseGroupOperation, validateGroupOperations} from '../../schematicDirections';

export function drawingError(line, message) {
    throw new TypeError(`${line ? `Path line ${line}` : 'Schematic input'}: ${message}`);
}

export function compareDrawingReferences(a, b) {
    // The second comparison distinguishes equal numeric spellings such as R09 and R9.
    return a.localeCompare(b, 'en', {numeric: true}) || a.localeCompare(b, 'en');
}

function tokensForLine(text, line) {
    const tokens = []; let start = 0, depth = 0;
    for (let index = 0; index <= text.length; index++) {
        const character = text[index];
        if (!depth && index === start && character === '"') {
            while (++index < text.length && text[index] !== '"') {
                if (text[index] === '\\') index++;
            }
            if (index >= text.length) drawingError(line, 'unclosed quoted node name.');
            continue;
        }
        if (character === '(' || character === '[') depth++;
        if (character === ')' || character === ']') depth--;
        if (depth < 0) drawingError(line, 'unmatched closing delimiter.');
        if (index === text.length || !depth && /[\s,]/.test(character)) {
            if (index > start) tokens.push(text.slice(start, index));
            if (character === ',') tokens.push(character);
            start = index + 1;
        }
    }
    if (depth) drawingError(line, 'unclosed value or terminal list.');
    return tokens;
}

function validNode(node) {
    return Number.isSafeInteger(node) || typeof node === 'string' && node.trim().length > 0;
}

function nodeToken(token, line) {
    if (token?.startsWith('"')) {
        let name;
        try { name = JSON.parse(token); }
        catch { drawingError(line, 'invalid quoted node name.'); }
        if (validNode(name)) return name;
    } else if (/^-?\d+$/.test(token)) {
        const number = Number(token);
        if (Number.isSafeInteger(number)) return number;
    } else if (token && /^[^\s,()[\]="]+$/.test(token) && Number.isNaN(Number(token))) {
        return token;
    }
    drawingError(line, 'expected a safe integer or nonempty node name.');
}

function declaration(token, line, orderedNodes = false) {
    const match = /^([A-Za-z_][\w-]*)=([A-Za-z_]\w*)(?:\(([\s\S]*)\))?(?:\[([\d,\s]+)\])?$/.exec(token);
    if (!match) drawingError(line, `invalid component declaration "${token}".`);
    const [, id, name, caption, list] = match;
    if (!Object.prototype.hasOwnProperty.call(schematicDrawingSymbols, name)) drawingError(line, `unknown symbol "${name}".`);
    const symbol = schematicDrawingSymbols[name], count = schematicSymbols[symbol].ports.length;
    const terminals = list === undefined ? null : list.split(',').map(value => Number(value.trim()));
    if (terminals && (terminals.length !== count || new Set(terminals).size !== count ||
        terminals.some(port => !Number.isInteger(port) || port < 1 || port > count))) {
        drawingError(line, `${name} requires ${count} distinct terminal assignments numbered 1 through ${count}.`);
    }
    if (orderedNodes && terminals) drawingError(line, 'list the nodes in terminal order in a comma-form component line.');
    if (!orderedNodes && !terminals && count > 2) drawingError(line, `${name} requires an explicit terminal list.`);
    return {id, name, symbol, caption, terminals, count, line};
}

function parseCommaComponent(tokens, line) {
    const [id, , symbol] = tokens;
    if (!symbol || symbol === ',') drawingError(line, 'expected "designator, symbol nodes".');
    const part = declaration(`${id}=${symbol}`, line, true);
    const fields = [[]];
    for (const token of tokens.slice(3)) {
        if (token === ',') fields.push([]);
        else fields.at(-1).push(token);
    }
    const [nodeFields, ...hints] = fields;
    const nodes = nodeFields.map(token => nodeToken(token, line));
    if (nodes.length !== part.count) drawingError(line, `${part.name} requires ${part.count} terminal nodes in order.`);
    const {approach, ...drawing} = parseComponentDrawingFields(hints.map(hint => hint.join(' ')), id,
        part.count, message => drawingError(line, message));
    return {...part, nodes, ...drawing, ...(approach ?
        {approach, directions: approach.directions, mirror: approach.mirror, inputPort: approach.port ?? 1} : {})};
}

function addPart(part, parts, declarations) {
    if (declarations.has(part.id)) drawingError(part.line, `duplicate component "${part.id}".`);
    parts.push(part);
    declarations.set(part.id, part);
}

function pathDirections(tokens, line) {
    const words = [];
    while (Object.hasOwn(drawingDirections, tokens[0]) || tokens[0] === 'corner') words.push(tokens.shift());
    return parseWireDirections(words, message => drawingError(line, message));
}

function parseComponentLine(tokens, line, parts, declarations) {
    let node = nodeToken(tokens.shift(), line), previous = null;
    while (tokens.length) {
        const directions = pathDirections(tokens, line);
        if (!directions.length && !previous) drawingError(line, 'a component needs an approach direction.');
        const part = declaration(tokens.shift() || '', line);
        if (part.terminals && tokens.length < part.count) {
            drawingError(line, `${part.name} requires ${part.count} terminal node assignments; received ${tokens.length}.`);
        }
        const assignments = part.terminals ? part.terminals.map(() => nodeToken(tokens.shift(), line)) :
            part.count === 1 ? [node] : [node, nodeToken(tokens.shift(), line)];
        part.nodes = new Array(part.count);
        (part.terminals || Array.from({length: part.count}, (_, index) => index + 1))
            .forEach((terminal, index) => { part.nodes[terminal - 1] = assignments[index]; });
        const approaches = part.nodes.flatMap((value, index) => value === node ? [index + 1] : []);
        if (approaches.length !== 1) drawingError(line, 'the approach node must identify exactly one component terminal.');
        part.inputPort = approaches[0];
        part.outputPort = part.count === 2 ? 3 - part.inputPort : null;
        part.directions = directions;
        part.previous = previous;
        part.mirror = tokens[0] === 'mirror';
        if (part.mirror) tokens.shift();
        addPart(part, parts, declarations);
        node = part.outputPort ? part.nodes[part.outputPort - 1] : null;
        previous = part.id;
        if (tokens.length && node === null) drawingError(line, 'end a multi-terminal or termination declaration on its own line.');
    }
}

export function drawingTerminal(reference, declarations, line = 0) {
    const match = /^([A-Za-z_][\w-]*)\.([1-9]\d*)$/.exec(reference || '');
    const part = match && declarations.get(match[1]), port = match && Number(match[2]);
    if (!part || port > part.count) drawingError(line, `unknown component terminal "${reference}".`);
    return {part, port};
}

export function validateAnnotations(annotations, declarations, nodes) {
    const ports = new Set(), types = {
        label: ['type', 'node', 'label', 'position'],
        arrow: ['type', 'node', 'toward', 'label', 'position'],
        rectangle: ['type', 'around', 'extendTo', 'style', 'padding'],
        port: ['type', 'number', 'node', 'reference', 'side']
    };
    return annotations.map((annotation, index) => {
        const fail = message => drawingError(0, `annotation ${index + 1}: ${message}`);
        if (!annotation || !Object.hasOwn(types, annotation.type)) fail('unknown annotation type.');
        if (Object.keys(annotation).some(key => !types[annotation.type].includes(key))) fail('unknown annotation property.');
        if (annotation.type !== 'rectangle' && !nodes.has(annotation.node)) fail(`unknown node ${annotation.node}.`);
        if (['label', 'arrow'].includes(annotation.type) && typeof annotation.label !== 'string') fail('label must be text.');
        if (annotation.position !== undefined && !['above', 'below', 'left', 'right'].includes(annotation.position)) fail('invalid label position.');
        if (annotation.type === 'arrow') {
            const target = typeof annotation.toward === 'string' && annotation.toward.includes('.') ?
                drawingTerminal(annotation.toward, declarations) : null;
            const part = target?.part || declarations.get(annotation.toward);
            if (!part || (target ? part.nodes[target.port - 1] !== annotation.node : !part.nodes.includes(annotation.node))) {
                fail('arrow target must be a component or terminal on its node.');
            }
        }
        if (annotation.type === 'rectangle') {
            const targets = Array.isArray(annotation.around) ? annotation.around : [annotation.around];
            if (!targets.length || targets.some(id => !declarations.has(id))) fail('unknown enclosing component.');
            if (annotation.extendTo && (Object.keys(annotation.extendTo).some(key => !['node', 'segment'].includes(key)) ||
                !nodes.has(annotation.extendTo.node) || annotation.extendTo.segment !== 'bottom')) fail('extendTo needs a known node and bottom segment.');
            if (annotation.padding !== undefined && (!Number.isFinite(annotation.padding) || annotation.padding < 10 || annotation.padding % 10)) fail('padding must be a positive multiple of 10.');
            if (annotation.style !== undefined && !['solid', 'dotted', 'dashed'].includes(annotation.style)) fail('unknown rectangle style.');
        }
        if (annotation.type === 'port') {
            if (!Number.isInteger(annotation.number) || annotation.number < 1 || ports.has(annotation.number)) fail('port number must be a unique positive integer.');
            ports.add(annotation.number);
            if (annotation.reference !== undefined && (!nodes.has(annotation.reference) || annotation.reference === annotation.node)) fail('reference must name a different known node.');
            if (annotation.side !== undefined && !['left', 'right', 'top', 'bottom'].includes(annotation.side)) fail('invalid port side.');
        }
        return {...annotation, ...(annotation.extendTo ? {extendTo: {...annotation.extendTo}} : {})};
    });
}

function portAnnotations(nodes) {
    return nodes.map((node, index) => ({type: 'port', number: index + 1, node}));
}

function validateAlignments(alignments, declarations, groups = []) {
    for (const rule of alignments) for (const ref of rule.references) {
        if (rule.terminalOnly || ref.includes('.')) drawingTerminal(ref, declarations, rule.line);
        else if (groups.some(group => group.name === ref)) {
            if (declarations.has(ref) || groups.filter(group => group.name === ref).length > 1) {
                drawingError(rule.line, 'alignment needs a unique component or group name: ' + ref + '.');
            }
        } else if (!declarations.has(ref)) drawingError(rule.line, 'unknown component "' + ref + '" in alignment.');
    }
}

function bindWireSentences(parts, declarations, annotations) {
    const nodes = new Map();
    for (const part of parts) for (const [index, node] of part.nodes.entries()) {
        if (!nodes.has(node)) nodes.set(node, []);
        nodes.get(node).push(`${part.id}.${index + 1}`);
    }
    const ports = new Map(annotations.filter(annotation => annotation.type === 'port')
        .map(annotation => [`port ${annotation.number}`, annotation.node]));
    const portNodes = new Set(ports.values());
    const endpoints = new Map([...nodes].map(([node, refs]) => [node, refs.slice()]));
    for (const [port, node] of ports) endpoints.get(node)?.push(port);
    const routes = new Map(), junctionPlans = new Map(), pendingNodes = new Set();
    const plan = node => {
        if (!junctionPlans.has(node)) junctionPlans.set(node, {branches: []});
        return junctionPlans.get(node);
    };
    for (const part of parts) for (const sentence of part.wireSentences || []) {
        const {from, text} = sentence;
        let {to} = sentence;
        if (!to) {
            const source = drawingTerminal(from, declarations, part.line);
            const node = source.part.nodes[source.port - 1];
            const ends = endpoints.get(node);
            if (ends.length !== 2) {
                pendingNodes.add(node);
                continue;
            }
            to = ends.find(end => end !== from);
        }
        const fromJunction = from.startsWith('junction '), toJunction = to.startsWith('junction ');
        if (fromJunction || toJunction) {
            const terminal = fromJunction ? to : from;
            const external = fromJunction && to.startsWith('port ');
            if (external && !ports.has(to)) drawingError(part.line, `unknown external ${to} in "${text}".`);
            const end = external ? null : drawingTerminal(terminal, declarations, part.line);
            const node = external ? ports.get(to) : end.part.nodes[end.port - 1];
            const reference = fromJunction ? from : to;
            const label = reference.slice(9);
            const matches = label.startsWith('"') ? nodeToken(label, part.line) === node : label === String(node);
            if (!matches || (external ? !part.nodes.includes(node) : end.part !== part)) {
                drawingError(part.line, `"${text}" must connect to a junction on the same node listed on this row.`);
            }
            if (!sentence.directions?.length) drawingError(part.line, `"${text}" needs valid directions between the terminal and junction.`);
            const directions = fromJunction ? sentence.directions : reverseWireDirections(sentence.directions);
            plan(node).branches.push({terminal, directions, text, line: part.line,
                ...(external ? {port: Number(to.slice(5))} : {})});
            continue;
        }
        const fromTerminal = drawingTerminal(from, declarations, part.line);
        const node = fromTerminal.part.nodes[fromTerminal.port - 1];
        const open = to === 'open';
        const external = open || to.startsWith('port ');
        if (open && portNodes.has(node)) drawingError(part.line, `"${text}" ends on a declared port; name its port number.`);
        if (external && !open && !ports.has(to)) drawingError(part.line, `unknown external ${to} in "${text}".`);
        const toTerminal = external ? null : drawingTerminal(to, declarations, part.line);
        const toNode = open ? node : external ? ports.get(to) : toTerminal.part.nodes[toTerminal.port - 1];
        if (from === to || node !== toNode) drawingError(part.line,
            `"${text}" must connect two distinct endpoints on the same node (found ${node} and ${toNode}).`);
        const count = nodes.get(node).length;
        const legs = sentence.directions?.length;
        if (!open && count + Number(external) > 2 && (legs === 1 || legs === 3)) {
            const junction = plan(node);
            if (junction.rail) drawingError(part.line, `node ${node} already has a junction rail.`);
            junction.rail = {from, to, external, directions: sentence.directions,
                tapLeg: legs === 3 ? 1 : 0, text, line: part.line};
            continue;
        }
        if (count !== (external ? 1 : 2)) drawingError(part.line,
            `"${text}" needs a two-end wire or a junction rail with zero or two corners.`);
        // Normalize either sentence direction to the same geometry and marker.
        const reverse = !external && compareDrawingReferences(from, to) > 0;
        const requested = sentence.requestedDirections ?? sentence.directions ?? [];
        const route = {unfinished: sentence.unfinished, from: reverse ? to : from, to: reverse ? from : to, external, text, line: part.line,
            directions: reverse && sentence.directions ? reverseWireDirections(sentence.directions) : sentence.directions,
            requestedDirections: reverse ? reverseWireDirections(requested) : requested};
        const previous = routes.get(node);
        if (previous && (previous.from !== route.from || previous.to !== route.to)) {
            drawingError(part.line, `conflicting endpoints for node ${node}: "${previous.text}" and "${text}".`);
        }
        if (!previous || (previous.unfinished && !route.unfinished)) routes.set(node, route);
        else if (route.unfinished && !previous.unfinished) continue;
        else if (previous.directions?.join(' ') !== route.directions?.join(' ')) {
            if (!route.directions && route.requestedDirections.length) previous.requestedDirections = route.requestedDirections;
            previous.directions = null;
        }
    }
    for (const [node, {rail, branches}] of junctionPlans) {
        if (routes.has(node)) drawingError(rail?.line ?? branches[0].line, `node ${node} already has a separate route.`);
        const used = new Set(rail ? [rail.from, rail.to] : []);
        const directions = new Set();
        const railAxis = rail && (drawingDirections[rail.directions[rail.tapLeg]][0] ? 0 : 1);
        for (const branch of branches) {
            if (used.has(branch.terminal)) drawingError(branch.line, `${branch.terminal} already has a route on node ${node}.`);
            const direction = branch.directions[0];
            if (rail && drawingDirections[direction][railAxis]) {
                drawingError(branch.line, `junction ${node} must leave its rail at a right angle.`);
            }
            if (!rail && directions.has(direction)) {
                drawingError(branch.line, `branches at junction ${node} need distinct departure directions.`);
            }
            directions.add(direction);
            used.add(branch.terminal);
        }
        junctionPlans.get(node).missing = endpoints.get(node).filter(terminal => !used.has(terminal));
    }
    for (const [node, route] of routes) if (route.unfinished) pendingNodes.add(node);
    return {fromTo: routes, junctionPlans, pendingNodes};
}

// A common reference is one electrical node but may have a separate drawn
// lead at each terminal. Split only the layout input, retaining authored rails.
function distributeGrounds(parsed) {
    const {parts, declarations, annotations} = parsed;
    const grounds = parts.filter(part => (part.symbol ?? part.entry?.part.symbol) === 'ground');
    if (!grounds.length) return;
    const used = new Set(parts.flatMap(part => part.nodes));
    const aliases = new Map();
    for (const ground of grounds) {
        const [node] = ground.nodes;
        if (annotations.some(item => item.type === 'port' && item.node === node) ||
            grounds.some(other => other !== ground && other.nodes[0] === node)) continue;
        const ends = parts.flatMap(part => part === ground ? [] : part.nodes.flatMap((id, index) =>
            id === node ? [{part, index, terminal: part.id + '.' + (index + 1)}] : []));
        if (ends.length < 2) continue;
        const pin = ground.id + '.1';
        const terminals = new Set(ends.map(end => end.terminal).concat(pin));
        const routes = parts.flatMap(part => part.wireSentences ?? []);
        if (routes.some(({from, to}) => (terminals.has(from) || terminals.has(to)) &&
            from !== pin && to !== pin && to)) continue;
        ends.sort((a, b) => compareDrawingReferences(a.terminal, b.terminal));
        const outgoing = ground.wireSentences ?? [];
        if (outgoing.some(route => route.to && !ends.some(end => end.terminal === route.to))) continue;
        for (const [i, {part, index, terminal}] of ends.entries()) {
            let id = ground.id, local = node;
            if (i) {
                let suffix = i + 1;
                do { id = ground.id + '_' + suffix++; } while (declarations.has(id));
                local = id;
                while (used.has(local)) local += '_';
                used.add(local);
                aliases.set(local, node);
                part.nodes = part.nodes.slice();
                part.nodes[index] = local;
                if (part.entry) part.entry = {...part.entry, nodes: part.nodes};
                if (part.wireSentences) part.wireSentences = part.wireSentences.map(route =>
                    route.from === terminal && route.to === pin ? {...route, to: id + '.1'} : route);
            }
            const copy = i ? {...ground, id, groundSource: ground.id, nodes: [local]} : ground;
            copy.groundOwner = part.id;
            if (i && copy.entry) copy.entry = {...copy.entry, designator: id, nodes: copy.nodes};
            copy.wireSentences = outgoing.filter(route => route.to === terminal || (!i && !route.to))
                .map(route => ({...route, from: id + '.1'}));
            if (i) addPart(copy, parts, declarations);
        }
    }
    if (aliases.size) parsed.groundNodes = aliases;
}

function fromToInput(parsed) {
    // In a progressively routed drawing, a terminal followed by directions
    // starts at that terminal. Complete approach-only drawings stay compatible.
    for (const part of parsed.parts) {
        if (!part.approach?.port || part.approach.mirror) continue;
        const from = part.id + '.' + part.approach.port;
        const {directions} = part.approach;
        part.wireSentences = [{from, directions, text: from + ' ' + directions.join(' corner ')}];
        delete part.directions;
    }
    const approach = parsed.parts.find(part => part.directions);
    if (approach) drawingError(approach.line, 'use from-to wire sentences throughout this drawing, or use approach hints throughout.');
    distributeGrounds(parsed);
    return {...parsed, ...bindWireSentences(parsed.parts, parsed.declarations, parsed.annotations)};
}

function parsePathLine(text, line, parts, declarations, alignments) {
    if (typeof text !== 'string' || !text.trim()) drawingError(line, 'expected a nonempty path string.');
    const tokens = tokensForLine(text.trim(), line);
    if (['alignX', 'alignY'].includes(tokens[0])) {
        if (!alignments) drawingError(line, 'place alignments outside component groups.');
        if (tokens.length < 3) drawingError(line, 'alignment needs at least two component terminals.');
        alignments.push({axis: tokens.shift() === 'alignX' ? 0 : 1, references: tokens, line, terminalOnly: true});
    } else if (tokens[1] === ',') addPart(parseCommaComponent(tokens, line), parts, declarations);
    else parseComponentLine(tokens, line, parts, declarations);
}

// Bind measurement ports before resolving explicit port routes in closed
// circuits. Ordinary measurement labels must not change the wiring.
function drawingPorts(output, parts, declarations, records) {
    const ports = portAnnotations(output);
    if (!output.length && parts.some(part => part.wireSentences?.some(route => route.to?.startsWith('port ')))) {
        const nodes = new Set(parts.flatMap(part => part.nodes));
        ports.push(...validateAnnotations(records.filter(item => item?.type === 'port'), declarations, nodes));
    }
    return ports;
}

export function parseSchematicInput(input, records = []) {
    if (!input || !Array.isArray(input.paths) || !input.paths.length) drawingError(0, 'paths must be a nonempty array.');
    if (Object.hasOwn(input, 'annotations')) {
        drawingError(0, 'move annotations to the second argument: nP.schematic({paths}, {annotations}).');
    }
    if (Object.keys(input).some(key => key !== 'paths')) drawingError(0, 'unknown drawing-input property.');
    const parts = [], groups = [], moves = [], alignments = [], crossovers = [], declarations = new Map();
    let output;
    input.paths.forEach((text, index) => {
        const line = index + 1;
        if (Array.isArray(text)) {
            const move = parseGroupOperation(text, message => drawingError(line, message));
            if (move) {
                if (!output) drawingError(line, 'place group operation rows after "out".');
                moves.push({...move, line});
                return;
            }
        }
        if (moves.length) drawingError(line, 'group operation rows must come last.');
        if (Array.isArray(text)) {
            const crossover = parseCrossoverRow(text, message => drawingError(line, message));
            if (crossover) {
                if (!output || alignments.length) drawingError(line, 'place crossovers after "out" and before alignments.');
                crossovers.push({...crossover, line});
                return;
            }
            const alignment = parseAlignmentRow(text, message => drawingError(line, message));
            if (alignment) {
                if (!output) drawingError(line, 'place alignments after "out".');
                alignments.push({...alignment, line});
                return;
            }
            const [name, ...nodes] = text;
            if (name !== 'out' || nodes.some(node => !validNode(node))) {
                drawingError(line, 'expected ["out"] or an "out" row with safe integers or nonempty node names.');
            }
            if (output) drawingError(line, 'only one "out" row is allowed.');
            if (new Set(nodes).size !== nodes.length) drawingError(line, '"out" nodes must be distinct.');
            output = {nodes, line};
            return;
        }
        const legacyAlignment = typeof text === 'string' && /^align[XY]\s/.test(text.trim());
        if (legacyAlignment && !output) drawingError(line, 'place alignments after "out".');
        if (!legacyAlignment && output) drawingError(line, 'place components before "out".');
        if (!text || typeof text !== 'object') {
            parsePathLine(text, line, parts, declarations, alignments);
            return;
        }
        readComponentGroup(text, groups, parts, row => parsePathLine(row, line, parts, declarations),
            message => drawingError(line, message));
    });
    if (!parts.length) drawingError(0, 'at least one component is required.');
    validateAlignments(alignments, declarations, groups);
    const nodes = new Set(parts.flatMap(part => part.nodes));
    if (!output) drawingError(0, 'paths requires an "out" row. Use ["out"] for a drawing without external ports.');
    for (const node of output.nodes) if (!nodes.has(node)) drawingError(output.line, `unknown port node ${node}.`);
    const annotations = drawingPorts(output.nodes, parts, declarations, records);
    validateGroupOperations(groups, moves, (message, line) => drawingError(line, message));
    const parsed = {parts, groups, moves, declarations, alignments, crossovers, nodes, annotations};
    return parts.some(part => part.wireSentences || !part.directions) ?
        fromToInput(parsed) : parsed;
}

export function nodalSchematicInput(root, records = []) {
    const parts = [], declarations = new Map(), arrivals = new Map();
    const alignments = root.alignments || [];
    const parsed = {parts, groups: root.groups, moves: root.moves, declarations, alignments, crossovers: root.crossovers || []};
    const approaches = root.components.filter(entry => entry.approach);
    const sparse = approaches.length < root.components.length &&
        approaches.every(entry => entry.approach.port && !entry.approach.mirror);
    if (sparse || root.components.some(entry => entry.wireSentences)) {
        root.components.forEach((entry, index) => {
            const {nodes, approach, wireSentences, mirrorPort} = entry;
            addPart({id: entry.designator ?? entry.generatedDesignator, entry, nodes, count: nodes.length,
                line: index + 1, wireSentences, mirrorPort, approach, directions: approach?.directions}, parts, declarations);
        });
        validateAlignments(alignments, declarations, root.groups);
        parsed.annotations = drawingPorts(root.externalNodes, parts, declarations, records);
        return fromToInput(parsed);
    }
    for (const [index, entry] of root.components.entries()) {
        const id = entry.designator ?? entry.generatedDesignator;
        const {nodes, approach} = entry;
        const input = nodes.indexOf(root.externalNodes[0]) + 1;
        const candidates = nodes.flatMap((node, port) => arrivals.has(node) ? [port + 1] : []);
        const incoming = candidates.length === 1 ? candidates[0] : 0;
        const inferred = input || (nodes.length <= 2 ? (!approach && incoming || 1) : incoming);
        const inputPort = approach?.port || inferred;
        if (!inputPort && approach) {
            drawingError(index + 1, 'ambiguous approach for ' + id + '. Specify its terminal, for example "' + id + '.1 right".');
        }
        const port = inputPort || 1;
        const upstream = arrivals.get(nodes[port - 1]);
        const part = {id, entry, nodes, count: nodes.length, inputPort: port, line: index + 1,
            mirror: Boolean(approach?.mirror), directions: approach?.directions || (upstream ? [] : ['right']),
            ...(upstream && !approach ? {approachFrom: upstream} : {})};
        parts.push(part);
        declarations.set(id, part);
        nodes.forEach((node, index) => {
            if (index + 1 !== port) arrivals.set(node, {id, port: index + 1});
        });
    }
    validateAlignments(alignments, declarations, root.groups);
    parsed.annotations = portAnnotations(root.externalNodes);
    return parsed;
}
