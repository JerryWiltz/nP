// Modified: 2026-12-10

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

export function parseComponentDrawingFields(fields, name, portCount, fail) {
    if (!fields.length) return {};
    const suffixes = fields.map(field => {
        if (typeof field !== 'string' || !field.trim()) fail('expected a nonempty drawing sentence.', 'syntax');
        return field.trim().split(/\s+/).join(' ');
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
        const route = /^(junction \S+|\S+) (?:(.+?) )?([A-Za-z_][\w-]*\.[1-9]\d*|junction \S+|port [1-9]\d*|open)$/.exec(text);
        if (!route) {
            approaches.push(text);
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
