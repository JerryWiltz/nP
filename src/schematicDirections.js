// Modified: 2026-12-02

export const drawingDirections = {right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1]};

export function parseWireDirections(words, fail) {
    const directions = [];
    for (let index = 0; index < words.length; index += 2) {
        const direction = words[index];
        if (!Object.hasOwn(drawingDirections, direction)) fail('"corner" must connect two directions.');
        directions.push(direction);
        if (index === words.length - 1) break;
        if (words[index + 1] !== 'corner') fail('use "corner" between wire directions.');
        const before = drawingDirections[direction], after = drawingDirections[words[index + 2]];
        if (!after || before[0] * after[0] + before[1] * after[1] !== 0) {
            fail('"corner" must connect perpendicular directions.');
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
