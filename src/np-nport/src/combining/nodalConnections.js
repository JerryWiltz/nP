// Modified: 2026-12-20
// Normalize once, before nodal builds Gamma and the frequency-dependent W matrices.
import {validateDcNode} from '../dcModel';
import {readComponentGroup, parseAlignmentRow, parseCrossoverRow, parseComponentDrawingFields, parseGroupOperation, validateGroupOperations} from '../../../schematicDirections';

function drawingSuffix(fields, name, portCount) {
    return parseComponentDrawingFields(fields, name, portCount, (message, kind) => {
        if (kind === 'terminal') throw new RangeError('nodal() ' + message);
        const context = kind === 'direction' ? 'drawing hint' + (name ? ' for ' + name : '') + ': ' : '';
        throw new TypeError('nodal() ' + context + message);
    });
}

function connectionRow(row, placements, usedDesignators) {
    const name = typeof row?.[0] === 'string' ? row[0] : undefined;
    const offset = name === undefined ? 0 : 1;
    if (!Array.isArray(row) || row.length < offset + 2 || name === 'out' ||
        !Array.isArray(row[offset]?.spars)) {
        throw new TypeError('nodal() needs [nPort, node, ...] or [designator, nPort, node, ...]; groups contain component rows or other groups.');
    }
    if (name !== undefined) {
        if (!/^[A-Za-z_][\w-]*$/.test(name)) {
            throw new TypeError('nodal() invalid designator ' + JSON.stringify(name) + '.');
        }
        if (usedDesignators.has(name)) throw new RangeError('nodal() duplicate designator ' + JSON.stringify(name) + '.');
        usedDesignators.add(name);
    }
    const nodesEnd = offset + 1 + Math.sqrt((row[offset].spars[0]?.length ?? 1) - 1);
    const fields = row.slice(nodesEnd);
    const hasDrawing = fields.length && fields.every(field => typeof field === 'string');
    placements.push({name, ...(hasDrawing ? drawingSuffix(fields, name, nodesEnd - offset - 1) : {})});
    return row.slice(offset, hasDrawing ? nodesEnd : undefined);
}

function popDrawingRows(args, parse) {
    const rows = [];
    const fail = message => { throw new TypeError('nodal() ' + message); };
    for (let rule = parse(args.at(-1), fail); rule; rule = parse(args.at(-1), fail)) {
        rows.unshift(rule);
        args.pop();
    }
    return rows;
}

function validateConnectionLabels(connections) {
    const labels = new Map();
    const junctions = new Map();
    connections.forEach((row, rowIndex) => {
        for (const node of row.slice(1)) {
            validateDcNode(node);
            const entry = labels.get(node) || {count: 0, outputs: 0};
            entry.count++;
            if (rowIndex === connections.length - 1) entry.outputs++;
            labels.set(node, entry);
        }
    });
    for (const [node, entry] of labels) {
        const label = JSON.stringify(node);
        if (entry.outputs > 1) {
            throw new RangeError('nodal() output label ' + label + ' must be unique.');
        }
        if (entry.count < 2) {
            throw new RangeError('nodal() label ' + label + ' appears once; each label needs at least two connections.');
        }
        if (entry.count > 2) junctions.set(node, entry.count);
    }
    return junctions;
}

export function nodalConnections(input) {
    const packed = input.length <= 2 && Array.isArray(input[0]) &&
        input[0].some(row => Array.isArray(row) && row[0] === 'out');
    const args = packed ? [...input[0], ...input.slice(1)] : input.slice();
    const connections = [], groups = [], placements = [], usedDesignators = new Set();
    const signalOptions = args.length > 1 && !Array.isArray(args.at(-1)) ? args.pop() : undefined;
    const moves = popDrawingRows(args, parseGroupOperation);
    const alignments = popDrawingRows(args, parseAlignmentRow);
    const crossovers = popDrawingRows(args, parseCrossoverRow);
    const output = args.pop();
    if (!Array.isArray(output) || output[0] !== 'out') {
        throw new TypeError('nodal() needs an ["out", ...nodes] row, optionally followed by crossovers, alignments, group operations and network options.');
    }
    const append = row => connections.push(connectionRow(row, placements, usedDesignators));
    for (const argument of args) {
        if (Array.isArray(argument)) append(argument);
        else readComponentGroup(argument, groups, connections, append, message => {
            throw new TypeError('nodal() ' + message);
        });
    }
    if (!connections.length) throw new TypeError('nodal() requires at least one component row.');
    validateGroupOperations(groups, moves, message => { throw new TypeError('nodal() ' + message); });
    connections.push(output.slice());
    const junctions = validateConnectionLabels(connections);
    return {connections, junctions, groups, placements, alignments, crossovers, moves, signalOptions};
}
