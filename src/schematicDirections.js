// Modified: 2026-12-21

// Both grammars keep one ordered component list. A group records a range
// in that list and its parent's index, so repeated names remain unambiguous.
export function readComponentGroup(value, groups, components, append, fail, parent, active = new Set()) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) {
        fail('component groups must be nonempty objects.');
    }
    if (active.has(value)) fail('a component group cannot contain itself.');
    active.add(value);
    for (const [name, rows] of Object.entries(value)) {
        if (!name.trim() || !Array.isArray(rows) || !rows.length) {
            fail('component groups need a name and a nonempty array of components or groups.');
        }
        const start = components.length, index = groups.length;
        const group = {name, components: [], ...(parent === undefined ? {} : {parent})};
        groups.push(group);
        for (const row of rows) {
            if (row && typeof row === 'object' && !Array.isArray(row)) {
                readComponentGroup(row, groups, components, append, fail, index, active);
            } else append(row);
        }
        for (let i = start; i < components.length; i++) group.components.push(i);
    }
    active.delete(value);
}

export const drawingDirections = {right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1]};
const oppositeDirection = {right: 'left', left: 'right', up: 'down', down: 'up'};

export function reverseWireDirections(directions) {
    return directions.slice().reverse().map(direction => oppositeDirection[direction]);
}

export function parseWireDirections(words, fail) {
    const directions = [];
    for (let index = 0; index < words.length; index += 2) {
        const direction = words[index];
        if (!Object.hasOwn(drawingDirections, direction)) return fail('"corner" must connect two directions.');
        directions.push(direction);
        if (index === words.length - 1) break;
        if (words[index + 1] !== 'corner') return fail('use "corner" between wire directions.');
        const before = drawingDirections[direction], after = drawingDirections[words[index + 2]];
        if (!after || before[0] * after[0] + before[1] * after[1] !== 0) {
            return fail('"corner" must connect perpendicular directions.');
        }
    }
    return directions;
}

export function parseDrawingHint(value, name, portCount, fail) {
    const match = /^(?:([A-Za-z_][\w-]*)\.([1-9]\d*)\s+)?((?:right|left|up|down)(?:\s+(?:right|left|up|down|corner))*)(\s+mirror)?$/.exec(value.trim());
    if (!match) fail('expected a drawing direction such as "right" or "T5.2 right corner down".', 'syntax');
    const port = match[2] && Number(match[2]);
    if (port && (match[1] !== name || port > portCount)) {
        fail('drawing approach must name a terminal on its own component row.', 'terminal');
    }
    const directions = parseWireDirections(match[3].split(/\s+/), message => fail(message, 'direction'));
    return {port: port || undefined, directions, mirror: Boolean(match[4])};
}

// A terminal-led sentence can stop between words while the engineer edits it.
// Resolve its destination only after all components and ports are known.
function partialRoute(text, multiple) {
    const [from, ...words] = text.split(' ');
    if (!/^[A-Za-z_][\w-]*\.[1-9]\d*$/.test(from) || words.at(-1) === 'mirror') return;
    const last = words.at(-1);
    const tail = last && last !== 'corner' && !Object.hasOwn(drawingDirections, last);
    if (tail && !/^[A-Za-z_][\w-]*\.?$/.test(last)) return;
    if (tail) words.pop();
    const turn = words.at(-1) === 'corner';
    if (turn) words.pop();
    const unfinished = !words.length || turn || Boolean(tail);
    if (!unfinished && !multiple) return;
    const directions = words.length ? parseWireDirections(words, () => null) : null;
    if (words.length && !directions) return;
    return {from, directions, text, unfinished};
}

export function parseComponentDrawingFields(fields, name, portCount, fail) {
    // The last field can be empty immediately after typing a comma.
    if (typeof fields.at(-1) === 'string' && !fields.at(-1).trim()) fields = fields.slice(0, -1);
    if (!fields.length) return {};
    const suffixes = fields.map(field => {
        if (typeof field !== 'string' || !field.trim()) fail('expected a nonempty drawing sentence.', 'syntax');
        return field.trim().replace(/"(?:[^"\\]|\\.)*"|\s+/g, word => word.startsWith('"') ? word : ' ');
    });
    const ownTerminal = reference => {
        const match = /^([A-Za-z_][\w-]*)\.([1-9]\d*)$/.exec(reference);
        const port = Number(match?.[2]);
        if (!match || match[1] !== name || !Number.isSafeInteger(port) || port > portCount) {
            fail(`drawing sentence must start at a terminal on its own component row; received "${reference}".`, 'terminal');
        }
        return port;
    };
    const routes = [], approaches = [];
    let mirrorPort;
    for (const text of suffixes) {
        const mirror = /^(\S+) mirror$/.exec(text);
        if (mirror && mirror[1].includes('.')) {
            if (mirrorPort !== undefined) fail('a component can declare only one mirror axis.', 'syntax');
            mirrorPort = ownTerminal(mirror[1]);
            continue;
        }
        const route = /^(junction (?:"(?:[^"\\]|\\.)*"|\S+)|\S+) (?:(.+?) )?([A-Za-z_][\w-]*\.[1-9]\d*|junction (?:"(?:[^"\\]|\\.)*"|\S+)|port [1-9]\d*|open)$/.exec(text);
        if (!route) {
            const partial = partialRoute(text, suffixes.length > 1);
            if (partial) {
                ownTerminal(partial.from);
                routes.push(partial);
            } else approaches.push(text);
            continue;
        }
        const [, from, words, to] = route;
        // Keep both endpoints even when the direction words cannot be drawn.
        const ownerTerminal = from.startsWith('junction ') ? to : from;
        const onOwnRow = ownerTerminal.slice(0, ownerTerminal.lastIndexOf('.')) === name ||
            (from.startsWith('junction ') && to.startsWith('port '));
        const tokens = words?.split(' ') ?? [];
        const directions = tokens.length && onOwnRow ? parseWireDirections(tokens, () => null) : null;
        const requestedDirections = directions ?? tokens.filter(token => Object.hasOwn(drawingDirections, token));
        routes.push({from, to, directions, requestedDirections, text});
    }
    if (approaches.length) {
        if (routes.length || mirrorPort !== undefined || approaches.length !== 1) {
            fail('use one approach hint or from-to wire sentences with an optional terminal mirror field.', 'syntax');
        }
        return {approach: parseDrawingHint(approaches[0], name, portCount, fail)};
    }
    return {wireSentences: routes, ...(mirrorPort !== undefined ? {mirrorPort} : {})};
}

export function parseGroupOperation(row, fail) {
    if (!Array.isArray(row) || row[0] === 'out') return null;
    const [name, pivot, target, angle] = row;
    const action = row.at(-1);
    if (action === 'move') return parseMoveRow(row, fail);
    if (!['mirror', 'rotate'].includes(action)) return null;
    if (typeof name !== 'string' || !name.trim()) fail(action + ' needs a group name.');
    if (action === 'mirror') {
        if (row.length !== 3 || !['horizontal', 'vertical'].includes(pivot)) {
            fail('group mirror needs a horizontal or vertical axis.');
        }
        return {name, action, axis: pivot};
    }
    const terminal = ref => typeof ref === 'string' && /^[A-Za-z_][\w-]*\.[1-9]\d*$/.test(ref);
    if (!terminal(pivot)) fail('rotate needs a pivot terminal in the group.');
    if (row.length !== 5 || !terminal(target) || !Number.isFinite(angle)) {
        fail('rotate needs a pivot terminal, a target terminal and a numeric angle in degrees.');
    }
    if (angle % 5 !== 0) {
        const lower = Math.floor(angle / 5) * 5;
        fail('Rotation angle must be a multiple of 5 degrees. Received ' + angle +
            '. Nearest valid angles are ' + lower + ' and ' + (lower + 5) + '.');
    }
    return {name, action, pivot, target, angle: angle % 360};
}

function parseMoveRow(row, fail) {
    if (!Array.isArray(row) || row[0] === 'out' || row.at(-1) !== 'move') return null;
    const [name, dx, dy] = row;
    if (row.length !== 4 || typeof name !== 'string' || !name.trim() ||
        ![dx, dy].every(value => Number.isSafeInteger(value) && value % 10 === 0)) {
        fail('move needs [groupName, dx, dy, "move"] with offsets in multiples of 10 SVG units.');
    }
    return {name, dx, dy};
}

export function validateGroupOperations(groups, moves, fail) {
    for (const move of moves) {
        const count = groups.filter(group => group.name === move.name).length;
        const verb = move.action ?? 'move';
        if (!count) fail(verb + ' names unknown group "' + move.name + '".', move.line);
        if (count > 1) fail(verb + ' needs a unique group name, found multiple "' + move.name + '" groups.', move.line);
    }
}

export function parseAlignmentRow(row, fail) {
    if (!Array.isArray(row) || row[0] === 'out' || !['alignX', 'alignY'].includes(row.at(-1))) return null;
    const references = row.slice(0, -1);
    if (references.length < 2 || references.some(ref =>
        typeof ref !== 'string' || !/^[A-Za-z_][\w-]*(?:\.[1-9]\d*)?$/.test(ref))) {
        fail('alignment needs at least two component or terminal references.');
    }
    return {axis: row.at(-1) === 'alignX' ? 0 : 1, references};
}

export function parseCrossoverRow(row, fail) {
    if (!Array.isArray(row) || row[0] === 'out' || row.at(-1) !== 'cross') return null;
    const [underNode, overNode] = row;
    if (row.length !== 3 || [underNode, overNode].some(node =>
        typeof node !== 'string' && !Number.isFinite(node)) || underNode === overNode) {
        fail('a crossover needs two distinct node labels, as in [36, 21, "cross"].');
    }
    return {underNode, overNode};
}
