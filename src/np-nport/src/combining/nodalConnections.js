// Modified: 2026-12-03
// Normalize once, before nodal builds Gamma and the frequency-dependent W matrices.
import {validateDcNode} from '../dcModel';
import {parseAlignmentRow, parseCrossoverRow, parseComponentDrawingFields} from '../../../schematicDirections';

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
        throw new TypeError('nodal() needs [nPort, node, ...] or [designator, nPort, node, ...]; shape groups contain only component rows.');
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
        if (entry.count !== 2) {
            throw new RangeError('nodal() label ' + label + ' appears ' + entry.count +
                ' times; each label must appear exactly twice. Use an explicit Tee(), Tee4() or Tee5() for branches.');
        }
        if (entry.outputs > 1) {
            throw new RangeError('nodal() output label ' + label + ' must connect one component terminal to one output port.');
        }
    }
}

export function nodalConnections(input) {
    const packed = input.length <= 2 && Array.isArray(input[0]) &&
        input[0].some(row => Array.isArray(row) && row[0] === 'out');
    const args = packed ? [...input[0], ...input.slice(1)] : input.slice();
    const connections = [], groups = [], placements = [], usedDesignators = new Set();
    const signalOptions = args.length > 1 && !Array.isArray(args.at(-1)) ? args.pop() : undefined;
    const alignments = popDrawingRows(args, parseAlignmentRow);
    const crossovers = popDrawingRows(args, parseCrossoverRow);
    const output = args.pop();
    if (!Array.isArray(output) || output[0] !== 'out' || output.length < 2) {
        throw new TypeError('nodal() needs an ["out", node, ...] row, optionally followed by crossovers, alignments and network options.');
    }
    for (const argument of args) {
        if (Array.isArray(argument)) {
            connections.push(connectionRow(argument, placements, usedDesignators));
            continue;
        }
        if (!argument || typeof argument !== 'object' || !Object.keys(argument).length) {
            throw new TypeError('nodal() shape groups must be nonempty objects containing arrays of component rows.');
        }
        for (const [name, rows] of Object.entries(argument)) {
            if (!name.trim() || !Array.isArray(rows) || !rows.length) {
                throw new TypeError('nodal() shape groups need a name and a nonempty array of component rows.');
            }
            const components = [];
            for (const row of rows) {
                components.push(connections.length);
                connections.push(connectionRow(row, placements, usedDesignators));
            }
            groups.push({name, components});
        }
    }
    if (!connections.length) throw new TypeError('nodal() requires at least one component row.');
    connections.push(output.slice());
    validateConnectionLabels(connections);
    return {connections, groups, placements, alignments, crossovers, signalOptions};
}
