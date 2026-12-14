// Modified: 2026-12-13
import {schematicSymbols} from './schematicSymbols';
import {saveSvg} from './chartControls';
import {nodalBlockSymbol, symbolForSchematicEntry} from './nodalBlockSymbol';
import {schematicShapeBoards} from './schematicShapeBoards';
import {interpretSchematicBoard} from './schematicBoardInterpreter';
import {groupedSchematicShapes} from './schematicGroups';
import {anchorJunctionNodeMarkers, placeBoardNodeMarkers, wireJunctions} from './schematicNodeMarkers';
import {nodeLabelMetrics, nodeLabelBounds, nodeLabelPosition} from './schematicNodeLabels';
import {drawingError, nodalSchematicInput, parseSchematicInput, validateAnnotations} from './schematicInputParser';
import {matchesTerminalOrientation, terminalLeadPoint} from './schematicTerminalGeometry';
import {layoutSchematicInput} from './schematicInputLayout';
import {graphWireBoxes} from './schematicBoardGraph';
import {MIN_STRAIGHT_WIRE_LENGTH} from './schematicPlacementConstraints';
import {annotateSchematicInput, renderSchematicInputAnnotations} from './schematicInputAnnotations';
import {CAPTION_LINE_HEIGHT, captionMetrics, componentCaption, componentLeadDirections, captionPackingBounds,
    captionBounds as labelBounds, PORT_DOT_RADIUS, portCaptionCandidates} from './schematicCaptions';

const GRID = 10;
// Keep annotation search coverage tied to text size, independently of placement resolution.
const ANNOTATION_STEP = 20;
const DEFAULT_SIGNIFICANT_DIGITS = 3;
const ENGINEERING_PREFIXES = ['f', 'p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T'];
const JUNCTION_DIRECTIONS = {north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0]};
const COMPONENT_AXES = {horizontal: 0, vertical: 1};

function junctionDirections(root, hints) {
    if (hints === undefined) return new Map();
    if (!Array.isArray(hints)) throw new TypeError('schematic() junctions must be an array of {component, port1} hints.');
    const directions = new Map();
    for (const hint of hints) {
        const part = hint?.component?._schematic;
        if (typeof hint?.port1 !== 'string' || !Object.hasOwn(JUNCTION_DIRECTIONS, hint.port1)) {
            throw new TypeError('schematic() junction port1 must be north, east, south or west.');
        }
        const matches = root.components.filter(entry => entry.part === part);
        if (!part || matches.length !== 1 || matches[0].nodes.length < 3 ||
            !terminalLeadPoint(symbolForSchematicEntry(matches[0]), 1)) {
            throw new RangeError('schematic() junction component must identify one multiport placement in this network.');
        }
        if (directions.has(part)) throw new RangeError('schematic() junction component has more than one direction hint.');
        directions.set(part, {port1Direction: JUNCTION_DIRECTIONS[hint.port1]});
    }
    return directions;
}

function hasStraightTerminalAxis(symbol) {
    const [first, second] = symbol.ports;
    const axis = first[0] === second[0] ? 1 : 0;
    const a = terminalLeadPoint(symbol, 1), b = terminalLeadPoint(symbol, 2);
    return a && b && first[1 - axis] === second[1 - axis] &&
        a[1 - axis] === first[1 - axis] && b[1 - axis] === second[1 - axis] &&
        (first[axis] - a[axis]) * (second[axis] - b[axis]) < 0;
}

function layoutOrientations(root, options) {
    const orientations = junctionDirections(root, options.junctions);
    if (options.axes === undefined) return orientations;
    if (!Array.isArray(options.axes)) throw new TypeError('schematic() axes must be an array of {component, axis} constraints.');
    for (const hint of options.axes) {
        if (typeof hint?.axis !== 'string' || !Object.hasOwn(COMPONENT_AXES, hint.axis)) {
            throw new TypeError('schematic() component axis must be horizontal or vertical.');
        }
        const part = hint.component?._schematic;
        const matches = root.components.filter(entry => entry.part === part);
        if (!part || matches.length !== 1 || matches[0].nodes.length !== 2 ||
            !hasStraightTerminalAxis(symbolForSchematicEntry(matches[0]))) {
            throw new RangeError('schematic() axis component must identify one straight two-terminal placement in this network.');
        }
        if (orientations.has(part)) throw new RangeError('schematic() component has more than one orientation constraint.');
        orientations.set(part, {port1Axis: COMPONENT_AXES[hint.axis]});
    }
    return orientations;
}

function honorsLayoutOrientations(placements, orientations) {
    for (const [part, orientation] of orientations) {
        const placement = placements.find(candidate => candidate.part === part);
        if (!placement) return false;
        const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
        const [lead] = componentLeadDirections(placement, symbol);
        if (!matchesTerminalOrientation(orientation, lead)) return false;
    }
    return true;
}

function schematicDots(value) {
    const defaults = {ports: true, nodes: true, terminals: false, junctions: true};
    if (value === undefined) return defaults;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError('schematic() dots must be an object with boolean ports, nodes, terminals and junctions options.');
    }
    for (const [key, enabled] of Object.entries(value)) {
        if (!Object.prototype.hasOwnProperty.call(defaults, key) || typeof enabled !== 'boolean') {
            throw new TypeError('schematic() dots accepts only boolean ports, nodes, terminals and junctions options.');
        }
    }
    return {...defaults, ...value};
}

function schematicDot(point, kind) {
    return `<circle data-schematic-dot="${kind}" cx="${point[0]}" cy="${point[1]}" r="${PORT_DOT_RADIUS}" fill="#202020"/>`;
}

function schematicSignificantDigits(options) {
    const digits = options.significantDigits ?? DEFAULT_SIGNIFICANT_DIGITS;
    if (!Number.isInteger(digits) || digits < 1 || digits > 15) {
        throw new TypeError('schematic() significantDigits must be an integer from 1 to 15.');
    }
    return digits;
}

function formatSchematicNumber(value, digits) {
    return typeof value === 'number' && Number.isFinite(value) ?
        String(Number(value.toPrecision(digits))) : String(value);
}

function engineeringValue(value, unit, digits) {
    if (!Number.isFinite(value) || value === 0) return `${formatSchematicNumber(value, digits)} ${unit}`;
    let power = Math.max(-15, Math.min(12, 3 * Math.floor(Math.log10(Math.abs(value)) / 3)));
    let scaled = Number((value / 10 ** power).toPrecision(digits));
    if (Math.abs(scaled) >= 1000 && power < 12) { power += 3; scaled /= 1000; }
    return `${formatSchematicNumber(scaled, digits)} ${ENGINEERING_PREFIXES[power / 3 + 5]}${unit}`;
}

function numericCaption(value, unit, digits) {
    const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([fpnµumkKMGT]?)([ΩFH])$/.exec(value);
    if (!match || match[3] !== unit) return value;
    const [, magnitude, prefix] = match;
    const normalized = prefix === 'K' ? 'k' : prefix === 'u' ? 'µ' : prefix;
    const exponent = 3 * (ENGINEERING_PREFIXES.indexOf(normalized) - 5);
    const numeric = Number(magnitude) * 10 ** exponent;
    if (!Number.isFinite(numeric)) return value;
    const formatted = engineeringValue(numeric, unit, digits);
    return unit === 'Ω' ? formatted.replace(' kΩ', 'K').replace(' ', '').replace('Ω', '') : formatted;
}

function componentLabel(part, id, digits) {
    if (part.displayValue === undefined && (part.symbol === 'coupler-180' || part.value === undefined)) {
        return {text: id, lines: [id]};
    }
    const unit = ['resistor', 'parallel-resistor'].includes(part.symbol) ? ' Ω' :
        ['capacitor', 'parallel-capacitor'].includes(part.symbol) ? ' F' :
        ['inductor', 'parallel-inductor'].includes(part.symbol) ? ' H' : part.symbol === 'attenuator' ||
        part.symbol === 'amplifier' ? ' dB' : '';
    const name = part.displayValue === undefined ? id : part.displayName || id;
    let value;
    if (part.displayValue !== undefined) {
        value = part.displayValue.replace(/\bohms?\b/gi, 'Ω').replace(/\bVrms\b/g, 'V RMS').replace(/\s\*\s/g, ' × ');
    } else {
        value = typeof part.value === 'number' && [' Ω', ' F', ' H'].includes(unit) ?
            engineeringValue(part.value, unit.trim(), digits) : `${formatSchematicNumber(part.value, digits)}${unit}`;
    }
    return {text: `${name} = ${value}`, lines: [name, numericCaption(value, unit.trim(), digits)]};
}

function escapeXml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
    }[character]));
}

function flattenCascade(node, parts, expandNodal) {
    if (!node) throw new TypeError('schematic() needs components with schematic metadata.');
    if (node.kind === 'component') {
        parts.push(node);
        return parts;
    }
    if (node.kind === 'nodal' && [1, 2].includes(node.externalNodes.length)) {
        parts.push(expandNodal ? node : {kind: 'component', symbol: 'nodal', portCount: node.externalNodes.length});
        return parts;
    }
    if (node.kind !== 'cascade') throw new TypeError(`schematic() cannot draw ${node.kind} yet.`);
    flattenCascade(node.left, parts, expandNodal);
    flattenCascade(node.right, parts, expandNodal);
    return parts;
}

function blockOperand(node) {
    return node?.kind === 'cascade' ? {kind: 'component', symbol: 'cascade', portCount: node.portCount} : node;
}

function repeatedCascades(root) {
    const counts = new Map();
    function visit(node) {
        if (node?.kind !== 'cascade') return;
        counts.set(node, (counts.get(node) || 0) + 1);
        visit(node.left);
        visit(node.right);
    }
    visit(root);
    return new Set([...counts].filter(([, count]) => count > 1).map(([node]) => node));
}

function blockViewTree(node, repeated, depth) {
    if (node?.kind !== 'cascade') return node;
    if (depth > 0 && (repeated.has(node) || (depth === 1 && repeated.size === 0))) {
        return blockOperand(node);
    }
    return {kind: 'cascade', left: blockViewTree(node.left, repeated, depth + 1),
        right: blockViewTree(node.right, repeated, depth + 1)};
}

function cascadeStageBlocks(node, count) {
    if (count === 1) return blockOperand(node);
    return {kind: 'cascade', left: cascadeStageBlocks(node.left, count - 1),
        right: blockOperand(node.right)};
}

function drawingRoot(root, view) {
    if (view === 'detail') return root;
    if (view !== 'blocks') throw new TypeError('schematic() view must be "detail" or "blocks".');
    if (root.kind !== 'cascade') return root;
    return root.stageCount ? cascadeStageBlocks(root, root.stageCount) :
        blockViewTree(root, repeatedCascades(root), 0);
}

function rotateVector(vector, angle) {
    if (angle === 90) return [-vector[1], vector[0]];
    if (angle === 180) return [-vector[0], -vector[1]];
    if (angle === 270) return [vector[1], -vector[0]];
    return vector.slice();
}

function chooseSymbolOrientation(direction) {
    if (direction[0] === 1) return 0;
    if (direction[1] === 1) return 90;
    if (direction[0] === -1) return 180;
    return 270;
}

function transformedBounds(bounds, source, input, angle, mirrorY = false, mirrorX = false) {
    const corners = [[bounds[0], bounds[1]], [bounds[2], bounds[1]],
        [bounds[2], bounds[3]], [bounds[0], bounds[3]]];
    const points = corners.map(point => {
        const rotated = rotateVector([(mirrorX ? -1 : 1) * (point[0] - source[0]),
            (mirrorY ? -1 : 1) * (point[1] - source[1])], angle);
        return [input[0] + rotated[0], input[1] + rotated[1]];
    });
    return [Math.min(...points.map(point => point[0])), Math.min(...points.map(point => point[1])),
        Math.max(...points.map(point => point[0])), Math.max(...points.map(point => point[1]))];
}

function transformedPoint(point, source, input, angle, mirrorX = false, mirrorY = false) {
    const rotated = rotateVector([(mirrorX ? -1 : 1) * (point[0] - source[0]),
        (mirrorY ? -1 : 1) * (point[1] - source[1])], angle);
    return [input[0] + rotated[0], input[1] + rotated[1]];
}

function intersects(a, b, clearance = 0) {
    return a[0] < b[2] + clearance && a[2] > b[0] - clearance &&
        a[1] < b[3] + clearance && a[3] > b[1] - clearance;
}

function segmentBounds([start, end], thickness = 2) {
    return [Math.min(start[0], end[0]) - thickness, Math.min(start[1], end[1]) - thickness,
        Math.max(start[0], end[0]) + thickness, Math.max(start[1], end[1]) + thickness];
}

function portLeadSide([x, y], [innerX, innerY]) {
    if (y === innerY && x !== innerX) return x < innerX ? 'left' : 'right';
    if (x === innerX && y !== innerY) return y < innerY ? 'top' : 'bottom';
}

function nodeGroups(layout) {
    const groups = [];
    layout.nodes.forEach((point, index) => {
        const angle = index < layout.placements.length ? layout.placements[index].angle :
            chooseSymbolOrientation([
                Math.sign(layout.end[0] - layout.placements[layout.placements.length - 1].output[0]),
                Math.sign(layout.end[1] - layout.placements[layout.placements.length - 1].output[1])
            ]);
        const axis = angle % 180 === 0 ? 'horizontal' : 'vertical';
        const baseline = axis === 'horizontal' ? point[1] : point[0];
        const previous = groups.at(-1);
        if (previous && previous.axis === axis && previous.baseline === baseline) {
            previous.nodes.push({id: index + 1, point});
        } else {
            groups.push({axis, baseline, nodes: [{id: index + 1, point}]});
        }
    });
    return groups;
}

function nodeGroupCandidates(group) {
    const candidates = [];
    for (let distance = 40; distance <= 400; distance += ANNOTATION_STEP) {
        const members = group.nodes.map(node => {
            const x = group.axis === 'horizontal' ? node.point[0] : group.baseline + distance;
            const y = group.axis === 'horizontal' ? group.baseline - distance : node.point[1];
            return {id: node.id, x, y, bounds: nodeLabelBounds(node.id, x, y)};
        });
        candidates.push({members, cost: distance * members.length});
    }
    return candidates;
}

function labelCandidates(text, bounds, preferredAt = null) {
    const centerX = Math.round((bounds[0] + bounds[2]) / (2 * GRID)) * GRID;
    const centerY = Math.round((bounds[1] + bounds[3]) / (2 * GRID)) * GRID;
    const {halfWidth, spread} = captionMetrics(text);
    const tall = bounds[3] - bounds[1] > bounds[2] - bounds[0];
    const candidates = [];
    if (preferredAt) {
        candidates.push({x: preferredAt[0], y: preferredAt[1],
            bounds: labelBounds(text, preferredAt[0], preferredAt[1]), cost: 0});
    }
    for (let distance = ANNOTATION_STEP; distance <= 400; distance += ANNOTATION_STEP) {
        for (const offset of [0, -ANNOTATION_STEP, ANNOTATION_STEP, -2 * ANNOTATION_STEP, 2 * ANNOTATION_STEP]) {
            const horizontal = [
                [centerX + offset, bounds[1] - distance - 4 - spread],
                [centerX + offset, bounds[3] + distance + 16 + spread]
            ];
            const vertical = [
                [bounds[2] + distance + halfWidth, centerY + offset + 6],
                [bounds[0] - distance - halfWidth, centerY + offset + 6]
            ];
            const positions = tall ? vertical.concat(horizontal) : horizontal.concat(vertical);
            positions.forEach(([px, py], preference) => {
                const x = Math.round(px / GRID) * GRID, y = Math.round(py / GRID) * GRID;
                candidates.push({x, y, bounds: labelBounds(text, x, y),
                    cost: distance + Math.abs(offset) / 2 + preference * 4});
            });
        }
    }
    return candidates;
}

function candidateBounds(candidate) {
    return candidate.members ? candidate.members.map(member => member.bounds) : [candidate.bounds];
}

function boxesClear(boxes, occupied, gap = 8) {
    return boxes.every((box, index) =>
        !occupied.some(other => intersects(box, other, gap)) &&
        !boxes.slice(index + 1).some(other => intersects(box, other, gap)));
}

function annotationOptions(candidates, fixedBounds) {
    return candidates.filter(candidate => boxesClear(candidateBounds(candidate), fixedBounds))
        .sort((a, b) => a.cost - b.cost)
        .slice(0, 32);
}

function chooseAnnotations(tasks, fixedBounds) {
    let states = [{cost: 0, choices: [], occupied: fixedBounds}];
    for (const task of tasks) {
        const options = annotationOptions(task.candidates, fixedBounds);
        const next = [];
        for (const state of states) {
            for (const option of options) {
                const bounds = candidateBounds(option);
                if (!boxesClear(bounds, state.occupied)) continue;
                next.push({cost: state.cost + option.cost, choices: state.choices.concat(option),
                    occupied: state.occupied.concat(bounds)});
            }
        }
        if (!next.length) throw new RangeError('schematic() could not place annotations without a collision.');
        next.sort((a, b) => a.cost - b.cost);
        states = next.slice(0, 96);
    }
    return states[0].choices;
}

function chooseSpacedAnnotations(tasks, fixedBounds, preferredSpacing = 8) {
    const occupied = fixedBounds.slice(), choices = [];
    for (const task of tasks) {
        const clear = candidate => boxesClear(candidateBounds(candidate), occupied);
        let choice = task.candidates.find(clear);
        if (choice && preferredSpacing > 8 && !task.enclosure) {
            const previous = choices.flatMap(candidateBounds);
            const nearbyCost = Math.max(choice.cost, ANNOTATION_STEP) + preferredSpacing;
            // Try nearby alternatives before accepting the minimum text gap.
            choice = task.candidates.find(candidate => candidate.cost <= nearbyCost &&
                boxesClear(candidateBounds(candidate), previous, preferredSpacing) && clear(candidate)) || choice;
        }
        if (!choice && (!task.component || task.allowDistant)) {
            const base = task.candidates[0];
            const extent = Math.max(...occupied.flatMap(box => [Math.abs(box[0] - base.x),
                Math.abs(box[2] - base.x), Math.abs(box[1] - base.y), Math.abs(box[3] - base.y)]), 400) + 400;
            for (let distance = 40; distance <= extent && !choice; distance += 40) {
                for (const [dx, dy] of [[0, -distance], [distance, 0], [0, distance], [-distance, 0]]) {
                    const candidate = {...base, x: base.x + dx, y: base.y + dy,
                        bounds: [base.bounds[0] + dx, base.bounds[1] + dy,
                            base.bounds[2] + dx, base.bounds[3] + dy]};
                    if (boxesClear([candidate.bounds], occupied)) { choice = candidate; break; }
                }
            }
        }
        if (!choice) throw new RangeError('ORI could not place a readable annotation.');
        choices.push(choice);
        occupied.push(...candidateBounds(choice));
    }
    return choices;
}

function annotateLayout(layout) {
    const fixedBounds = layout.placements.flatMap(placement => placement.inkBounds)
        .concat(layout.wires.map(wire => segmentBounds(wire)));
    const labels = layout.placements.map(placement => ({
        ...placement.label, component: placement.id,
        candidates: labelCandidates(placement.label.lines, placement.bounds)
    }));
    const externalLabels = layout.externalPorts.map(({port, at}) => {
        const text = `Port ${port}`;
        const side = port === 1 ? 'left' : portLeadSide(at, layout.wires.at(-1)[0]);
        return {text, candidates: portCaptionCandidates(text, at, side)};
    });
    const groups = nodeGroups(layout);
    const tasks = groups.map(group => ({candidates: nodeGroupCandidates(group)}))
        .concat(labels, externalLabels);
    const choices = chooseAnnotations(tasks, fixedBounds);
    const placedNodeNumbers = choices.slice(0, groups.length).flatMap(choice => choice.members)
        .sort((a, b) => a.id - b.id);
    let cursor = groups.length;
    const placedLabels = labels.map(({text, lines, component}) => ({...choices[cursor++], text, lines, component}));
    const placedExternalLabels = externalLabels.map(label => ({...choices[cursor++], text: label.text}));
    return {...layout, nodeNumbers: placedNodeNumbers, labels: placedLabels,
        externalLabels: placedExternalLabels};
}

function layoutViewBox(layout) {
    const bounds = layout.placements.map(placement => placement.bounds)
        .concat(layout.wires.map(wire => segmentBounds(wire)))
        .concat(layout.nodeNumbers.map(number => number.bounds))
        .concat(layout.labels.map(label => label.bounds))
        .concat(layout.externalLabels.map(label => label.bounds));
    const minX = Math.floor((Math.min(...bounds.map(box => box[0])) - 40) / GRID) * GRID;
    const minY = Math.floor((Math.min(...bounds.map(box => box[1])) - 40) / GRID) * GRID;
    const maxX = Math.ceil((Math.max(...bounds.map(box => box[2])) + 40) / GRID) * GRID;
    const maxY = Math.ceil((Math.max(...bounds.map(box => box[3])) + 40) / GRID) * GRID;
    return [minX, minY, maxX - minX, maxY - minY];
}

function placeComponents(parts, digits) {
    const placements = [];
    const wires = [];
    const nodes = [[0, 0]];
    const counters = {};
    let direction = [1, 0];
    let previous = [0, 0];

    let end;
    for (const [index, item] of parts.entries()) {
        const part = item.part || item;
        const inputPort = item.inputPort ?? 1;
        const symbol = item.geometry ?? (part.portCount === 1 ?
            nodalBlockSymbol(1, undefined, part.symbol) : schematicSymbols[part.symbol]);
        if (!symbol) throw new TypeError(`schematic() has no bundled symbol for ${part.symbol}.`);
        const isLast = index === parts.length - 1;
        const terminated = symbol.ports.length === 1;
        if (symbol.ports.length !== 2 && !(isLast && terminated)) {
            throw new RangeError('schematic() series layout needs two-port symbols or a final one-port termination.');
        }
        const outputPort = terminated ? undefined : 3 - inputPort;
        const source = symbol.ports[inputPort - 1];
        const entry = inputPort === 1 ? symbol.entry || [1, 0] :
            symbol.exit.map(value => -value);
        const angle = (chooseSymbolOrientation(direction) -
            chooseSymbolOrientation(entry) + 360) % 360;
        const outputOffset = outputPort && rotateVector([
            symbol.ports[outputPort - 1][0] - source[0],
            symbol.ports[outputPort - 1][1] - source[1]
        ], angle);
        const exit = inputPort === 1 ? symbol.exit : (symbol.entry || [1, 0]).map(value => -value);
        const exitDirection = outputPort && rotateVector(exit, angle);
        let input;
        let output;
        let bounds;
        let bodyBounds;
        for (let gap = placements.length ? MIN_STRAIGHT_WIRE_LENGTH : 60;
            gap <= 1000; gap += GRID) {
            const candidate = [previous[0] + direction[0] * gap,
                previous[1] + direction[1] * gap];
            const candidateBody = transformedBounds(symbol.bodyBounds, source, candidate, angle);
            const collidesWithBody = placements.some(placed => intersects(candidateBody, placed.bodyBounds, 8));
            const collidesWithWire = wires.some(wire => intersects(candidateBody, segmentBounds(wire), 4));
            const connector = [previous, candidate];
            const connectorBounds = segmentBounds(connector);
            const blocksConnector =
                placements.slice(0, -1).some(placed => intersects(connectorBounds, placed.bodyBounds, 4)) ||
                wires.some(wire => intersects(connectorBounds, segmentBounds(wire), 4));
            if (collidesWithBody || collidesWithWire || blocksConnector) continue;
            const candidateOutput = outputOffset && [candidate[0] + outputOffset[0], candidate[1] + outputOffset[1]];
            if (isLast && candidateOutput) {
                // Reserve the outgoing lead and port marker before committing the last placement.
                const candidateEnd = [candidateOutput[0] + exitDirection[0] * 60,
                    candidateOutput[1] + exitDirection[1] * 60];
                const portLead = segmentBounds([candidateOutput, candidateEnd], 4);
                if (wires.some(wire => intersects(portLead, segmentBounds(wire), 4)) ||
                    placements.some(placed => placed.inkBounds.some(ink => intersects(portLead, ink, 4))) ||
                    intersects(portLead, connectorBounds, 4)) continue;
                end = candidateEnd;
            }
            input = candidate;
            output = candidateOutput;
            bodyBounds = candidateBody;
            bounds = transformedBounds(symbol.bounds, source, candidate, angle);
            break;
        }
        if (!input) throw new RangeError('schematic() could not place a component without a collision.');
        wires.push([previous, input]);
        if (placements.length) nodes.push(input.map((value, axis) => (previous[axis] + value) / 2));
        const prefix = part.labelPrefix || ({resistor: 'R', capacitor: 'C', inductor: 'L', cascade: 'CAS',
            'microstrip-right-bend': 'MB', 'microstrip-left-bend': 'MB',
            'transmission-line': 'TLIN', 'microstrip-line': 'MLIN', attenuator: 'ATT',
            amplifier: 'AMP', thru: 'THRU', 'microstrip-step': 'MSTEP',
            'microstrip-via-transition': 'MVIA', 'microstrip-thin-film-resistor': 'MTFR',
            'diode-1n4148': 'D', nodal: 'NODAL', mod: 'MOD', demod: 'DEMOD'}[part.symbol] ||
            part.symbol.toUpperCase().replace(/[^A-Z]/g, ''));
        const id = `${prefix}${counters[prefix] = (counters[prefix] || 0) + 1}`;
        const label = componentLabel(part, id, digits);
        const inkBounds = [bodyBounds].concat(symbol.leads.map(lead => segmentBounds(
            lead.map(point => transformedPoint(point, source, input, angle)), 4)));
        placements.push({part, symbol, inputPort, outputPort, input, output, angle, section: item.section,
            id, label, bounds, bodyBounds, inkBounds});
        previous = output;
        direction = exitDirection;
    }

    const externalPorts = [{port: 1, node: 1, at: nodes[0]}];
    if (end) {
        wires.push([previous, end]);
        nodes.push(end);
        externalPorts.push({port: 2, node: nodes.length, at: end});
    }
    return {placements, wires, nodes, end, externalPorts};
}

function renderSymbol(placement, dots) {
    const {symbol, input, angle} = placement;
    const source = symbol.ports[placement.inputPort - 1];
    const transform = `translate(${input[0]} ${input[1]}) rotate(${angle}) translate(${-source[0]} ${-source[1]})`;
    const terminals = dots.terminals ? symbol.ports.map(point => schematicDot(point, 'terminal')).join('') : '';
    return `<g transform="${transform}" fill="none" stroke="#202020" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbol.geometry}${terminals}</g>`;
}

function renderNodes(layout, dots, showNodeNumbers) {
    return layout.nodes.map((node, index) => {
        const number = layout.nodeNumbers[index];
        const external = layout.externalPorts.some(port => port.node === index + 1);
        const dot = (external ? dots.ports : dots.nodes) ? schematicDot(node, external ? 'port' : 'node') : '';
        return dot + (showNodeNumbers ? nodeLabelSvg({id: number.id, numberAt: [number.x, number.y]}) : '');
    }).join('');
}

function constructionTree(node, placements, cursor) {
    if (node.kind !== 'cascade') {
        const placement = placements[cursor.index++];
        return placement.kind === 'nodal' ? placement : {kind: 'component', id: placement.id};
    }
    return {
        kind: 'cascade',
        left: constructionTree(node.left, placements, cursor),
        right: constructionTree(node.right, placements, cursor)
    };
}

function buildSchematicGraph(root, layout, viewBox) {
    const components = layout.placements.map((placement, index) => ({
        id: placement.id,
        symbol: placement.part.symbol,
        value: placement.part.value ?? null,
        boardTile: {kind: 'component', id: placement.id},
        rotation: placement.angle,
        bounds: placement.bounds.slice(),
        bodyBounds: placement.bodyBounds.slice(),
        inkBounds: placement.inkBounds.map(bounds => bounds.slice()),
        ports: placement.symbol.ports.map((_, portIndex) => {
            const port = portIndex + 1;
            return {port, node: port === placement.inputPort ? index + 1 : index + 2,
                at: (port === placement.inputPort ? placement.input : placement.output).slice()};
        })
    }));
    const connections = components.slice(1).map((component, index) => ({
        node: index + 2,
        from: {component: components[index].id,
            port: layout.placements[index].outputPort},
        to: {component: component.id,
            port: layout.placements[index + 1].inputPort}
    }));
    const externalPorts = layout.externalPorts;
    const wireResult = {wires: []};
    layout.wires.forEach((wire, index) => {
        const node = index + 1;
        graphWireBoxes(wireResult, node, wire, {grid: GRID}, `series:${node}`);
    });
    const wires = wireResult.wires.map(wire =>
        ({...wire, from: wire.points[0].slice(), to: wire.points[1].slice()}));
    const boxes = boardBoxes(components, wires, externalPorts, {}, component => component.bodyBounds);
    if (!boxes) throw new RangeError('schematic() could not form a straight-wire board for this series drawing.');
    return {
        kind: 'rf-cascade',
        viewBox,
        components,
        nodes: layout.nodes.map((point, index) => ({id: index + 1, at: point.slice()})),
        nodeNumbers: layout.nodeNumbers.map(number => ({id: number.id, at: [number.x, number.y], bounds: number.bounds.slice()})),
        labels: layout.labels.concat(layout.externalLabels).map(({text, lines, x, y, bounds}) =>
            ({text, ...(lines && {lines}), at: [x, y], bounds: bounds.slice()})),
        connections,
        externalPorts,
        wires,
        board: {grid: GRID, interpreter: 'series', boxes},
        construction: constructionTree(root, layout.placements, {index: 0})
    };
}

function buildSchematicTopology(graph) {
    const parts = graph.components.map(component => ({id: component.id,
        type: component.symbol, value: component.value}));
    const firstPort = graph.components[0].ports.find(port =>
        port.node === graph.externalPorts[0].node).port;
    const connections = [[`Port ${graph.externalPorts[0].port}`, `${parts[0].id}.${firstPort}`]];
    for (const connection of graph.connections) {
        connections.push([
            `${connection.from.component}.${connection.from.port}`,
            `${connection.to.component}.${connection.to.port}`
        ]);
    }
    const output = graph.externalPorts[1];
    if (output) {
        const lastPort = graph.components.at(-1).ports.find(port => port.node === output.node).port;
        connections.push([`${parts.at(-1).id}.${lastPort}`, `Port ${output.port}`]);
    }
    return {parts, connections};
}

function nodalPlacement(id, entry, sourcePort, at, angle = 0, mirrorY = false, mirrorX = false) {
    const symbol = symbolForSchematicEntry(entry);
    const source = symbol.ports[sourcePort - 1];
    const transformed = point => transformedPoint(point, source, at, angle, mirrorX, mirrorY);
    return {
        id, symbol: entry.part.symbol || entry.part.kind, part: entry.part,
        ...(entry.part.kind === 'nodal' ? {portCount: entry.nodes.length} : {}),
        rotation: angle, ...(mirrorX ? {mirrorX: true} : {}), mirrorY,
        ports: symbol.ports.map((point, index) => ({port: index + 1, node: entry.nodes[index], at: transformed(point)})),
        at: at.slice(), sourcePort
    };
}

function hasShapeBoard(name) {
    return Object.prototype.hasOwnProperty.call(schematicShapeBoards, name);
}

function schematicNodeBoundary(boundary) {
    const nodes = Array.isArray(boundary) ? boundary : [boundary];
    return nodes.every(node => typeof node === 'string' || typeof node === 'number' && Number.isFinite(node)) &&
        new Set(nodes).size === nodes.length;
}

function requestedShape(options) {
    if (options.shapes === undefined) return null;
    const shapes = options.shapes;
    if (Array.isArray(shapes) && shapes.length === 1 &&
        (['series', 'ladder', 'powerDivider'].includes(shapes[0]) ||
            hasShapeBoard(shapes[0]))) return shapes[0];
    if (Array.isArray(shapes) && shapes.length && shapes.every(shape => shape &&
        hasShapeBoard(shape.name) && [shape.from, shape.to].every(schematicNodeBoundary))) {
        return shapes.map(shape => ({name: shape.name, from: shape.from, to: shape.to}));
    }
    const boardShapes = Object.keys(schematicShapeBoards).map(name => `"${name}"`);
    const acceptedShapes = [...new Set(['"series"', '"ladder"', '"powerDivider"',
        ...boardShapes])];
    throw new TypeError(`schematic() shapes accepts ${acceptedShapes.join(', ')}, or ` +
        'node-bounded shape sections with scalar or array from/to nodes.');
}

function flowPartId(part, counters) {
    const symbol = part.symbol || part.kind;
    const prefix = part.labelPrefix || ({resistor: 'R', capacitor: 'C', inductor: 'L', tee: 'TEE',
        'series-tee': 'STEE', short: 'SHORT', open: 'OPEN',
        'transmission-line': 'TLIN', amplifier: 'AMP', attenuator: 'ATT',
        'microstrip-tee': 'MTEE'}[symbol] || symbol.toUpperCase().replace(/[^A-Z]/g, ''));
    counters[prefix] = (counters[prefix] || 0) + 1;
    return `${prefix}${counters[prefix]}`;
}

function assignNodalDesignators(root) {
    const assigned = new Set(root.components.map(entry => entry.designator).filter(name => name !== undefined));
    const counters = Object.create(null);
    const components = root.components.map(entry => {
        if (entry.designator !== undefined) return entry;
        let generated;
        do { generated = flowPartId(entry.part, counters); } while (assigned.has(generated));
        assigned.add(generated);
        return {...entry, generatedDesignator: generated};
    });
    return {...root, components};
}

function treeEdgePath(start, finish, tree) {
    const queue = [start];
    const previous = new Map([[start, null]]);
    for (let position = 0; position < queue.length; position++) {
        const vertex = queue[position];
        if (vertex === finish) break;
        for (const {neighbor, edge} of tree[vertex]) {
            if (previous.has(neighbor)) continue;
            previous.set(neighbor, {vertex, edge});
            queue.push(neighbor);
        }
    }
    const path = [];
    for (let vertex = finish; vertex !== start; vertex = previous.get(vertex).vertex) {
        path.unshift(previous.get(vertex).edge);
    }
    return path;
}

function nodalLoopAnalysis(root) {
    const nodeIds = [...new Set(root.components.flatMap(entry => entry.nodes))];
    const nodeVertices = new Map(nodeIds.map((node, index) =>
        [node, root.components.length + index]));
    const vertexCount = root.components.length + nodeIds.length;
    const parent = Array.from({length: vertexCount}, (_, index) => index);
    const tree = Array.from({length: vertexCount}, () => []);
    const spanningTree = [];
    const closingEdges = [];

    function representative(vertex) {
        while (parent[vertex] !== vertex) {
            parent[vertex] = parent[parent[vertex]];
            vertex = parent[vertex];
        }
        return vertex;
    }

    root.components.forEach((entry, index) => entry.nodes.forEach((node, port) => {
        const componentVertex = index;
        const nodeVertex = nodeVertices.get(node);
        const edge = {component: index + 1, port: port + 1, node};
        const componentRoot = representative(componentVertex);
        const nodeRoot = representative(nodeVertex);
        if (componentRoot === nodeRoot) {
            closingEdges.push({edge, componentVertex, nodeVertex});
            return;
        }
        parent[componentRoot] = nodeRoot;
        spanningTree.push(edge);
        tree[componentVertex].push({neighbor: nodeVertex, edge});
        tree[nodeVertex].push({neighbor: componentVertex, edge});
    }));

    return {
        hasLoops: closingEdges.length > 0,
        spanningTree,
        closingEdges: closingEdges.map(item => item.edge),
        cycles: closingEdges.map(item =>
            treeEdgePath(item.componentVertex, item.nodeVertex, tree).concat(item.edge))
    };
}

function flowTopology(root, placements, externalPorts) {
    const nodeIds = [...new Set(root.components.flatMap(entry => entry.nodes).concat(root.externalNodes))];
    const portsByNode = new Map(nodeIds.map(node => [node, []]));
    const externalByNode = new Map(nodeIds.map(node => [node, []]));
    for (const placement of placements) for (const port of placement.ports) {
        portsByNode.get(port.node)?.push(`${placement.id}.${port.port}`);
    }
    for (const port of externalPorts) externalByNode.get(port.node)?.push(port.port);
    return {
        parts: placements.map(placement => ({id: placement.id, type: placement.symbol,
            nodes: placement.ports.map(port => port.node), value: placement.part.value ?? null,
            impedance: placement.part.impedance ?? null, length: placement.part.length ?? null})),
        connections: nodeIds.map(node => ({node, ports: portsByNode.get(node),
            externalPorts: externalByNode.get(node)})),
        loopAnalysis: nodalLoopAnalysis(root)
    };
}

function treeLayoutBounds(placement) {
    const symbol = placement.symbol === 'nodal' ? nodalBlockSymbol(placement.portCount) :
        schematicSymbols[placement.symbol];
    return transformedBounds(symbol.bodyBounds, symbol.ports[placement.sourcePort - 1],
        placement.at, placement.rotation, placement.mirrorY, placement.mirrorX);
}

function placementInkBounds(placement) {
    const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
    const source = symbol.ports[placement.sourcePort - 1];
    const leads = placement.ports.map(port => {
        const inner = terminalLeadPoint(symbol, port.port);
        const at = transformedPoint(inner, source, placement.at, placement.rotation, placement.mirrorX, placement.mirrorY);
        return {bounds: segmentBounds([port.at, at]), node: port.node};
    });
    return [{bounds: treeLayoutBounds(placement)}, ...leads];
}

function treeNodeCandidates(point, reach = 60, id = '') {
    const offsets = [[0, -40], [0, 40], [40, 0], [-40, 0],
        [0, -60], [0, 60], [60, 0], [-60, 0]];
    for (let distance = 80; distance <= reach; distance += 20) {
        offsets.push([0, -distance], [0, distance], [distance, 0], [-distance, 0]);
    }
    return offsets.map((offset, index) => {
        const [x, y] = nodeLabelPosition(id, point, offset);
        return {x, y, bounds: nodeLabelBounds(id, x, y), cost: 40 + index * 4};
    });
}

function portLabelCandidates(port, board, wires) {
    const text = `Port ${port.port}`;
    if (port.side) return portCaptionCandidates(text, port.at, port.side);
    const atPort = ([x, y]) => port.at[0] === x && port.at[1] === y;
    for (const {node, points} of wires) {
        if (node !== port.node) continue;
        const inside = atPort(points[0]) ? points[1] : atPort(points.at(-1)) ? points.at(-2) : null;
        const side = inside && portLeadSide(port.at, inside);
        if (side) return portCaptionCandidates(text, port.at, side);
    }
    const [x, y] = port.at, r = PORT_DOT_RADIUS;
    return labelCandidates(text, [x - r, y - r, x + r, y + r], board.portLabelOffset ?
        [x + board.portLabelOffset[0], y + board.portLabelOffset[1]] : undefined);
}

function wireIntersections(wires) {
    const horizontal = [];
    const vertical = [];
    for (const wire of wires) {
        wire.points.slice(1).forEach((point, index) => {
            const previous = wire.points[index];
            if (previous[1] === point[1] && previous[0] !== point[0]) {
                horizontal.push({node: wire.node, y: point[1],
                    start: Math.min(previous[0], point[0]), end: Math.max(previous[0], point[0])});
            } else if (previous[0] === point[0] && previous[1] !== point[1]) {
                vertical.push({node: wire.node, x: point[0],
                    start: Math.min(previous[1], point[1]), end: Math.max(previous[1], point[1])});
            }
        });
    }
    const intersections = [];
    for (const across of horizontal) {
        for (const down of vertical) {
            if (across.node === down.node || down.x <= across.start || down.x >= across.end ||
                across.y <= down.start || across.y >= down.end) continue;
            intersections.push({at: [down.x, across.y], horizontalNode: across.node, verticalNode: down.node});
        }
    }
    return intersections;
}

function wireCrossings(wires) {
    return [...new Map(wireIntersections(wires).map(({at}) => [at.join(','), at])).values()];
}

function applyCrossoverRows(graph, wires, rows) {
    const intersections = wireIntersections(wires);
    const declared = new Map();
    for (const {underNode, overNode, line} of rows) {
        const matches = new Map();
        for (const {at, horizontalNode, verticalNode} of intersections) {
            if (horizontalNode === overNode && verticalNode === underNode) matches.set(at.join(','), {at, vertical: false});
            if (verticalNode === overNode && horizontalNode === underNode) matches.set(at.join(','), {at, vertical: true});
        }
        const pair = `crossover from wire ${JSON.stringify(underNode)} under wire ${JSON.stringify(overNode)}`;
        if (matches.size !== 1) {
            drawingError(line, `${pair} needs exactly one intersection; found ${matches.size}. Check the node labels and routes.`);
        }
        const [[key, match]] = matches;
        if (declared.has(key)) drawingError(line, `${pair} duplicates an existing crossover at this intersection.`);
        declared.set(key, {...match, underNode, overNode});
    }
    graph.crossovers = [...declared.values()];
    const points = new Map(graph.crossings.map(at => [at.join(','), at]));
    for (const [key, {at}] of declared) points.set(key, at);
    graph.crossings = [...points.values()];
}

function placementCaption(digits, count, placement) {
    const id = placement.id || flowPartId(placement.part, {}).replace(/1$/, '9'.repeat(String(count).length));
    return componentCaption(componentLabel(placement.part, id, digits).lines, placement,
        symbolForSchematicEntry({part: placement.part, nodes: placement.ports}), treeLayoutBounds(placement));
}

function placementPackingBounds(caption, placement) {
    const normals = componentLeadDirections(placement, symbolForSchematicEntry({part: placement.part, nodes: placement.ports}));
    const escapes = placement.ports.map((port, index) => port.at.map((value, axis) => value + normals[index][axis] * 40));
    return captionPackingBounds(treeLayoutBounds(placement), caption(placement), escapes);
}

function placementFootprint(caption, placement) {
    return captionPackingBounds(treeLayoutBounds(placement), caption(placement));
}

function placementOccupiedBounds(caption, placement) {
    const body = treeLayoutBounds(placement);
    const pins = placement.ports.map(port => port.at);
    const ink = [Math.min(body[0], ...pins.map(p => p[0])), Math.min(body[1], ...pins.map(p => p[1])),
        Math.max(body[2], ...pins.map(p => p[0])), Math.max(body[3], ...pins.map(p => p[1]))];
    return [ink, caption(placement).bounds];
}

function placementClearanceEnvelopes(caption, placement) {
    const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
    const normals = componentLeadDirections(placement, symbol);
    return [...placementOccupiedBounds(caption, placement), ...placement.ports.map(({at: point}, index) => {
        const end = point.map((value, axis) => value + normals[index][axis] * 40);
        return [Math.min(point[0], end[0]), Math.min(point[1], end[1]), Math.max(point[0], end[0]), Math.max(point[1], end[1])];
    })];
}

function buildInterpretedBoardModel(root, shapeDefinition, digits, flipVertical = false, orientations) {
    if (flipVertical) shapeDefinition = {...shapeDefinition,
        transform: {...shapeDefinition.transform, mirrorY: !shapeDefinition.transform?.mirrorY}};
    const caption = placementCaption.bind(null, digits, root.components.length);
    const result = interpretSchematicBoard(root, shapeDefinition, {
        boards: schematicShapeBoards,
        bounds: treeLayoutBounds,
        packingBounds: placementPackingBounds.bind(null, caption),
        clearanceEnvelopes: placementClearanceEnvelopes.bind(null, caption),
        occupiedBounds: placementOccupiedBounds.bind(null, caption),
        footprintBounds: placementFootprint.bind(null, caption),
        captionBounds: placement => caption(placement).bounds,
        preview(entry, inputPort, at, angle, mirrorY, mirrorX) {
            return nodalPlacement(entry.designator || '', entry, inputPort, at, angle, mirrorY, mirrorX);
        },
        symbol: symbolForSchematicEntry,
        placement(entry, inputPort, at, angle, mirrorY, mirrorX) {
            return nodalPlacement(entry.designator ?? entry.generatedDesignator, entry,
                inputPort, at, angle, mirrorY, mirrorX);
        }
    });
    if (!result || orientations?.size && !honorsLayoutOrientations(result.placements, orientations)) return null;
    shapeDefinition = result.definition || shapeDefinition;
    return finishNodalModel(root, result, shapeDefinition, digits);
}

function finishNodalModel(root, result, shapeDefinition, digits) {
    const {placements, wires, externalPorts} = result;
    const authoredLayout = shapeDefinition.interpreter === 'paths';
    const crossingGeometry = {crossings: result.crossings || wireCrossings(result.wireRoutes ?? wires)};
    if (result.crossovers?.length) crossingGeometry.crossovers = result.crossovers;
    const crossoverRows = result.crossoverRows ?? root.crossovers;
    if (crossoverRows?.length) applyCrossoverRows(crossingGeometry, result.wireRoutes ?? wires, crossoverRows);
    const nodePoints = placeBoardNodeMarkers(authoredLayout ?
        {...result, externalPorts: externalPorts.filter(port => !port.onWire)} : result, crossingGeometry.crossovers);
    externalPorts.forEach(port => { if (port.onWire) port.at = nodePoints.get(port.node).slice(); });
    const terminals = placements.flatMap(placement => {
        const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
        const outward = componentLeadDirections(placement, symbol);
        return placement.ports.map(({node, at, port}) => ({node, at, inward: outward[port - 1].map(value => -value)}));
    });
    const junctions = wireJunctions(wires, terminals);
    anchorJunctionNodeMarkers(nodePoints, junctions);
    const {board} = shapeDefinition;
    const labelTasks = placements.map(placement => {
        const label = componentLabel(placement.part, placement.id, digits);
        const bounds = treeLayoutBounds(placement);
        const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
        const preferred = componentCaption(label.lines, placement, symbol, bounds);
        return {...label, component: placement.id, allowDistant: authoredLayout,
            candidates: [preferred,
            ...labelCandidates(label.lines, bounds).filter(candidate => candidate.cost <= 100)]};
    });
    const nodeIds = [...new Set(root.components.flatMap(entry => entry.nodes)
        .concat(root.externalNodes))].filter(node => !result.missing?.has(node));
    if (nodeIds.some(node => !nodePoints.has(node))) return null;
    const nodeTasks = nodeIds.map(node => ({candidates: treeNodeCandidates(nodePoints.get(node), shapeDefinition.automatic ? 240 : 60, node)}));
    const portTasks = externalPorts.map(port => ({text: `Port ${port.port}`, candidates: portLabelCandidates(port, board, wires)}));
    const placementsBounds = placements.map(treeLayoutBounds);
    if (placementsBounds.some((bounds, index) => placementsBounds.slice(index + 1)
        .some(other => intersects(bounds, other, GRID)))) return null;
    const fixedBounds = placementsBounds.concat(wires.flatMap(wire => wire.points.slice(1)
        .map((point, index) => segmentBounds([wire.points[index], point], 4))));
    const tasks = labelTasks.concat(nodeTasks, portTasks);
    let choices = tasks.map(task => task.candidates[0]);
    if (!authoredLayout) {
        try {
            choices = chooseAnnotations(tasks, fixedBounds);
        } catch (error) {
            if (!(error instanceof RangeError)) throw error;
            choices = chooseSpacedAnnotations(tasks, fixedBounds);
        }
    }
    const nodes = nodeIds.map((node, index) => ({id: node, at: nodePoints.get(node),
        numberAt: [choices[labelTasks.length + index].x, choices[labelTasks.length + index].y]}));
    const annotationChoices = choices.slice(0, labelTasks.length).concat(choices.slice(labelTasks.length + nodeIds.length));
    const annotations = labelTasks.concat(portTasks).map((task, index) => ({text: task.text, ...(task.lines && {lines: task.lines}),
        at: [annotationChoices[index].x, annotationChoices[index].y]}));
    const wireAndSymbolBoxes = boardBoxes(placements, wires, externalPorts, board);
    if (!wireAndSymbolBoxes) return null;
    const boxes = addJunctionBoxes(wireAndSymbolBoxes, result.junctionBoxes ?? junctions);
    const allPoints = placements.flatMap(placement => placement.ports.map(port => port.at))
        .concat(wires.flatMap(wire => wire.points), nodes.flatMap(node => [node.at, node.numberAt]),
            choices.slice(labelTasks.length, labelTasks.length + nodeIds.length).flatMap(label =>
                [[label.bounds[0], label.bounds[1]], [label.bounds[2], label.bounds[3]]]),
            annotationChoices.flatMap(label => [[label.bounds[0], label.bounds[1]], [label.bounds[2], label.bounds[3]]]), placementsBounds.flatMap(bounds =>
                [[bounds[0], bounds[1]], [bounds[2], bounds[3]]]));
    const minX = Math.floor((Math.min(...allPoints.map(point => point[0])) - 100) / GRID) * GRID;
    const minY = Math.floor((Math.min(...allPoints.map(point => point[1])) - 100) / GRID) * GRID;
    const maxX = Math.ceil((Math.max(...allPoints.map(point => point[0])) + 100) / GRID) * GRID;
    const maxY = Math.ceil((Math.max(...allPoints.map(point => point[1])) + 100) / GRID) * GRID;
    const graph = {kind: 'rf-nodal', layout: shapeDefinition.layout || shapeDefinition.name,
        ...(!shapeDefinition.automatic ? {shape: shapeDefinition.name} : {}),
        ...(shapeDefinition.variant ? {pattern: shapeDefinition.variant} : {}),
        ...(result.sections ? {shapes: result.sections.map(({name, from, to}) => ({name, from, to}))} : {}),
        cells: result.cells ?? placements.length, viewBox: [minX, minY, maxX - minX, maxY - minY],
        components: placements, nodes, wires, junctions,
        ...crossingGeometry, labels: annotations, externalPorts,
        board: {grid: GRID, interpreter: shapeDefinition.interpreter || 'ORI', version: shapeDefinition.version,
            ...(result.sections ? {sections: result.sections} : {}),
            ...(result.regions ? {regions: result.regions} : {}), boxes}};
    return {graph, topology: flowTopology(root, placements, result.topologyPorts ?? externalPorts)};
}

function measureCascadeStage(part, digits) {
    const {graph} = buildSchematicModel({_schematic: part}, {significantDigits: digits});
    if (graph.unresolvedRoutes?.length) {
        throw new RangeError('schematic() cascade detail needs a complete nodal stage. Draw the stage separately to see its unresolved wires.');
    }
    if (new Set(graph.externalPorts.map(port => port.node)).size !== graph.externalPorts.length) {
        throw new RangeError('schematic() cascade detail needs distinct nodal stage port nodes. Use block view for shared port nodes.');
    }
    const ports = graph.externalPorts.map(port => port.at);
    const leads = graph.externalPorts.map(({node, at, onWire}) => {
        const matches = graph.wires.filter(wire => wire.node === node).flatMap(wire =>
            wire.points.length === 2 ? wire.points.flatMap((end, index) =>
                at.every((value, axis) => value === end[axis]) ? [{wire, inner: wire.points[1 - index]}] : []) : []);
        if (onWire || matches.length !== 1 || matches[0].wire.boardTile.kind !== 'wire') {
            throw new RangeError('schematic() cascade detail needs each nodal stage port at the end of one wire. Use block view for a port on an internal wire.');
        }
        const {wire, inner} = matches[0];
        return {wire, inner, direction: at.map((value, axis) => Math.sign(value - inner[axis]))};
    });
    const occupied = graph.components.flatMap(placementInkBounds).map(ink => ink.bounds)
        .concat(graph.wires.map(wire => boardWireBounds(wire.points)));
    const bounds = occupied[0].map((_, axis) => (axis < 2 ? Math.min : Math.max)(...occupied.map(box => box[axis])));
    return {part: {kind: 'component', symbol: 'nodal'}, section: {...graph, leads},
        geometry: {ports, entry: leads[0].direction.map(value => -value), exit: leads[1]?.direction,
            bounds, bodyBounds: bounds, leads: []}};
}

function cascadeDetailModel(root, parts, digits) {
    const measured = new Map();
    const layout = placeComponents(parts.map(part => {
        if (part.kind !== 'nodal') return part;
        if (!measured.has(part)) measured.set(part, measureCascadeStage(part, digits));
        return measured.get(part);
    }), digits);
    const result = {grid: GRID, placements: [], wires: [], junctionBoxes: [], crossovers: [], crossings: [],
        nodePoints: new Map(layout.nodes.map((at, index) => [index + 1, at])),
        externalPorts: layout.externalPorts};
    const stageNames = new Set(layout.placements.flatMap(({section}) => section?.components.map(part => part.id) ?? []));
    const usedNames = new Set();
    const usedNodes = new Set(layout.nodes.map((_, index) => String(index + 1)));
    const joinedWires = layout.wires.map(wire => wire.slice());
    const importedWires = [];
    const stages = [];
    layout.placements.forEach((placed, index) => {
        const number = index + 1;
        const {section, part, input, angle, symbol} = placed;
        const nodes = placed.outputPort ? [number, number + 1] : [number];
        if (!section) {
            let id = placed.id;
            for (let suffix = 1; stageNames.has(id) || usedNames.has(id); suffix++) id = `${placed.id}_${suffix}`;
            usedNames.add(id);
            const placement = nodalPlacement(id, {part, nodes}, 1, input, angle);
            placement.boardTile = {kind: 'component', id};
            result.placements.push(placement);
            stages.push({kind: 'component', id});
            return;
        }
        const point = at => transformedPoint(at, symbol.ports[0], input, angle);
        const prefix = `stage${number}`;
        const localNodes = new Map(section.externalPorts.map((port, index) => [port.node, nodes[index]]));
        for (const {id, at} of section.nodes) {
            if (localNodes.has(id)) continue;
            let node = id;
            while (usedNodes.has(String(node))) node = `${prefix}:${node}`;
            usedNodes.add(String(node));
            localNodes.set(id, node);
            result.nodePoints.set(node, point(at));
        }
        const components = section.components.map(placement => {
            let id = placement.id;
            while (usedNames.has(id)) id = `${prefix}.${id}`;
            usedNames.add(id);
            result.placements.push({...placement, id, at: point(placement.at),
                boardTile: {...placement.boardTile, id: `${prefix}:${placement.boardTile.id}`},
                rotation: (placement.rotation + angle) % 360,
                ports: placement.ports.map(port => ({...port, at: point(port.at), node: localNodes.get(port.node)}))});
            return id;
        });
        // The imported port lead and the joining wire are one continuous wire box.
        section.leads.forEach(({inner}, port) => { joinedWires[index + port][1 - port] = point(inner); });
        for (const wire of section.wires) {
            const placedWire = {...wire, node: localNodes.get(wire.node), points: wire.points.map(point),
                boardTile: {...wire.boardTile, id: `${prefix}:${wire.boardTile.id}`}};
            importedWires.push(placedWire);
            if (!section.leads.some(lead => lead.wire === wire)) result.wires.push(placedWire);
        }
        result.junctionBoxes.push(...section.board.boxes.filter(box => box.kind === 'junction').map(box =>
            ({node: localNodes.get(box.node), at: point(box.at)})));
        result.crossings.push(...section.crossings.map(point));
        result.crossovers.push(...(section.crossovers ?? []).map(crossing => ({...crossing, at: point(crossing.at),
            vertical: angle % 180 ? !crossing.vertical : crossing.vertical,
            underNode: localNodes.get(crossing.underNode), overNode: localNodes.get(crossing.overNode)})));
        stages.push({kind: 'nodal', components});
    });
    const componentBounds = result.placements.flatMap(placementInkBounds);
    layout.wires.forEach((wire, index) => {
        const node = index + 1, bounds = segmentBounds(wire);
        // The seam may meet its own terminal but must clear ink belonging to other nets.
        if (componentBounds.some(ink => ink.node !== node && intersects(bounds, ink.bounds, 4)) ||
            importedWires.some(segment => segment.node !== node &&
                intersects(bounds, boardWireBounds(segment.points), 4))) {
            throw new RangeError('schematic() could not join the expanded cascade with straight wires. Use block view for this layout.');
        }
        const joined = joinedWires[index];
        graphWireBoxes(result, node, joined, result, `seam:${node}`);
        if (index && (!layout.end || index < layout.wires.length - 1)) {
            result.nodePoints.set(node, joined[0].map((value, axis) => (value + joined[1][axis]) / 2));
        }
    });
    const model = finishNodalModel({
        components: result.placements.map(placement => ({nodes: placement.ports.map(port => port.node)})),
        externalNodes: result.externalPorts.map(port => port.node)
    }, result, {name: 'cascade-detail', automatic: true, interpreter: 'cascade-series', version: 1,
        board: {grid: GRID}}, digits);
    if (!model) throw new RangeError('schematic() could not finish the expanded cascade drawing.');
    model.graph.kind = 'rf-cascade';
    model.graph.construction = constructionTree(root, stages, {index: 0});
    return model;
}

function boardWireBounds(points) {
    const halfWidth = GRID / 2;
    const x = points.map(point => point[0]);
    const y = points.map(point => point[1]);
    const minX = Math.min(...x);
    const maxX = Math.max(...x);
    const minY = Math.min(...y);
    const maxY = Math.max(...y);
    if (minY === maxY) return [minX, minY - halfWidth, maxX, maxY + halfWidth];
    if (minX === maxX) return [minX - halfWidth, minY, maxX + halfWidth, maxY];
    return [minX - halfWidth, minY - halfWidth, maxX + halfWidth, maxY + halfWidth];
}

function addJunctionBoxes(boxes, junctions = []) {
    if (!junctions.length) return boxes;
    const byNode = new Map();
    for (const {node, at} of junctions) {
        if (!byNode.has(node)) byNode.set(node, new Set());
        byNode.get(node).add(at.join(','));
    }
    const fitted = boxes.map(box => {
        const taps = byNode.get(box.node);
        if (box.kind !== 'wire' || !taps || box.points.length !== 2) return box;
        const points = box.points.map((at, index) => taps.has(at.join(',')) ?
            at.map((value, axis) => value + Math.sign(box.points[1 - index][axis] - value) * GRID) : at);
        const length = Math.abs(points[1][0] - points[0][0]) + Math.abs(points[1][1] - points[0][1]);
        return {...box, points, tile: {...box.tile, length}, bounds: boardWireBounds(points)};
    });
    return fitted.concat(junctions.map(({node, at: [x, y]}) => ({kind: 'junction', node, at: [x, y],
        bounds: [x - GRID, y - GRID, x + GRID, y + GRID]})));
}

function boardBoxes(placements, wires, externalPorts, board, boundsFor = treeLayoutBounds) {
    const terminals = placements.flatMap(placement => placement.ports.map(port => ({
        component: placement.id,
        port: port.port,
        node: port.node
    }))).concat(externalPorts.map(port => ({
        externalPort: port.port,
        node: port.node
    })));
    const terminalsByComponent = new Map();
    const terminalsByNode = new Map();
    for (const terminal of terminals) {
        if (terminal.component !== undefined) {
            if (!terminalsByComponent.has(terminal.component)) terminalsByComponent.set(terminal.component, []);
            terminalsByComponent.get(terminal.component).push(terminal);
        }
        if (!terminalsByNode.has(terminal.node)) terminalsByNode.set(terminal.node, []);
        terminalsByNode.get(terminal.node).push(terminal);
    }
    const wiresByTile = new Map();
    for (const wire of wires) {
        const id = wire.boardTile?.id;
        if (id === undefined) continue;
        if (!wiresByTile.has(id)) wiresByTile.set(id, []);
        wiresByTile.get(id).push(wire);
    }
    const componentBoxes = placements.map(placement => ({
        kind: 'component',
        tile: placement.boardTile,
        id: placement.id,
        symbol: placement.symbol,
        bounds: boundsFor(placement),
        terminals: terminalsByComponent.get(placement.id) || []
    }));
    const cornerIds = new Set();
    const wireBoxes = wires.flatMap(wire => {
        const corner = wire.boardTile?.kind === 'cornerWire';
        if (corner && cornerIds.has(wire.boardTile.id)) return [];
        if (corner) cornerIds.add(wire.boardTile.id);
        const segments = corner ? wiresByTile.get(wire.boardTile.id) || [] : [wire];
        if (corner && (segments.length !== 2 || segments.some(segment => segment.node !== wire.node))) return [];
        const points = corner ? [segments[0].points[0], segments[0].points[1], segments[1].points[1]] : wire.points;
        // Boxes describe geometry on a node. Its single numbered marker is in graph.nodes.
        return [{kind: corner ? 'cornerWire' : 'wire', tile: wire.boardTile, node: wire.node,
            points, bounds: boardWireBounds(points),
            terminals: terminalsByNode.get(wire.node) || []}];
    });
    if (componentBoxes.some(box => box.tile?.kind !== 'component') ||
        wireBoxes.some(box => !['wire', 'cornerWire'].includes(box.tile?.kind) ||
        box.terminals.length < (board.allowOpenEnds ? 1 : 2) ||
        box.points.slice(1).reduce((length, point, index) => length +
            Math.abs(point[0] - box.points[index][0]) +
            Math.abs(point[1] - box.points[index][1]), 0) !== box.tile.length)) return null;
    const wiredNodes = new Set(wireBoxes.map(box => box.node));
    if (terminals.some(terminal => !wiredNodes.has(terminal.node) && !board.missing?.has(terminal.node))) return null;
    return componentBoxes.concat(wireBoxes);
}

function buildNodalModel(root, options, digits) {
    if (options.view && options.view !== 'detail') {
        throw new TypeError('schematic() nodal circuits currently support only the detail view.');
    }
    const orientations = layoutOrientations(root, options);
    if (orientations.size) root = {...root, components: root.components.map(entry => {
        const orientation = orientations.get(entry.part);
        return orientation ? {...entry, ...orientation} : entry;
    })};
    root = assignNodalDesignators(root);
    const constraints = options.axes?.length ? 'orientation constraints' : 'junction directions';
    const shape = requestedShape(options);
    if (shape) {
        if (Array.isArray(shape)) {
            const definition = {name: 'composite', layout: 'board-composition', version: 1,
                sections: shape, board: {grid: GRID}};
            const model = buildInterpretedBoardModel(root, definition, digits, options.flipVertical, orientations);
            if (!model) throw new RangeError('schematic() network does not fit the requested board sections.');
            return model;
        }
        if (hasShapeBoard(shape)) {
            const definition = schematicShapeBoards[shape];
            const model = buildInterpretedBoardModel(root, definition, digits, options.flipVertical, orientations);
            if (!model && orientations.size) throw new RangeError(`schematic() could not fit the ${constraints} on the "${shape}" board.`);
            if (!model) throw new RangeError(`schematic() network does not match the "${shape}" pattern.`);
            return model;
        }
        throw new RangeError(`schematic() has no board definition for "${shape}".`);
    }
    const generic = buildInterpretedBoardModel(root, schematicShapeBoards.generic, digits, options.flipVertical, orientations);
    if (!generic) throw new RangeError(orientations.size ?
        `ORI could not finish the drawing with the requested ${constraints}.` :
        'ORI could not finish the generic board drawing.');
    return generic;
}

function buildSignalFlowModel(path, options, digits) {
    const {transmitter, circuit, receiver} = path;
    if (!transmitter || typeof transmitter.mode !== 'string' ||
        !circuit?._schematic || receiver !== undefined && typeof receiver.out !== 'function') {
        throw new TypeError('schematic() signal path needs a transmitter, circuit, and optional receiver.');
    }
    if (circuit.signal?.mode && circuit.signal.mode !== transmitter.mode) {
        throw new TypeError('schematic() transmitter mode does not match the circuit signal.');
    }
    const rfRoot = drawingRoot(circuit._schematic, options.view || 'detail');
    if (rfRoot.kind === 'nodal') {
        throw new TypeError('schematic() signal path needs a two-port cascade circuit.');
    }
    const parts = [{kind: 'component', symbol: 'mod', value: transmitter.mode}]
        .concat(flattenCascade(rfRoot, [], options.view !== 'blocks'));
    if (receiver) parts.push({kind: 'component', symbol: 'demod', value: transmitter.mode});
    const construction = parts.slice(1).reduce((left, right) =>
        ({kind: 'cascade', left, right}), parts[0]);
    if (parts.some(part => part.kind === 'nodal')) {
        const model = cascadeDetailModel(construction, parts, digits);
        model.graph.kind = 'signal-flow';
        return model;
    }
    const layout = annotateLayout(placeComponents(parts, digits));
    const graph = buildSchematicGraph(construction, layout, layoutViewBox(layout));
    graph.kind = 'signal-flow';
    return {layout, graph, topology: buildSchematicTopology(graph)};
}

function buildPathModel(parsed, digits, networkRoot, spacing, annotations) {
    const result = layoutSchematicInput(parsed, {
        symbol: symbolForSchematicEntry, bounds: treeLayoutBounds,
        placement(entry, inputPort, at, angle, mirrorY, mirrorX, id) {
            return nodalPlacement(id, entry, inputPort, at, angle, mirrorY, mirrorX);
        }
    }, spacing);
    const allPorts = parsed.annotations.filter(item => item.type === 'port');
    result.crossoverRows = parsed.crossovers.filter(({underNode, overNode}) =>
        !result.missing?.has(underNode) && !result.missing?.has(overNode));
    if (result.missing) result.topologyPorts = allPorts.map(({number, node}) => ({port: number, node}));
    const root = networkRoot || {kind: 'nodal', components: result.placements.map(part =>
        ({part: part.part, nodes: part.ports.map(port => port.node)})),
    externalNodes: allPorts.map(port => port.node)};
    const name = networkRoot ? 'nodal-paths' : 'drawing-input';
    const model = finishNodalModel(root, result, {name, layout: name, interpreter: 'paths', version: 1,
        board: {grid: GRID, allowOpenEnds: true, missing: result.missing}}, digits);
    if (!model) throw new RangeError('Schematic input: could not finish the drawing graph.');
    if (!networkRoot) model.graph.kind = 'schematic-input';
    if (result.missing) {
        model.graph.unresolvedRoutes = [...result.missing].map(([node, terminals]) => ({node, terminals}));
        parsed = {...parsed, annotations: parsed.annotations.filter(annotation =>
            !result.missing.has(annotation.node) && !result.missing.has(annotation.extendTo?.node))};
    }
    if (annotations?.length) {
        const inline = parsed.annotations.filter(item => item.type !== 'port');
        return annotateDrawing(model, inline.concat(annotations));
    }
    return placeAnnotations(model, parsed.annotations);
}

function placeAnnotations(model, annotations) {
    return annotateSchematicInput(model, {annotations}, {bounds: treeLayoutBounds, textBounds: labelBounds,
        wireBounds: boardWireBounds, choose: chooseAnnotations,
        captionCandidates: labelCandidates, space: chooseSpacedAnnotations});
}

function annotateDrawing(model, records) {
    const {graph} = model;
    const declarations = new Map(graph.components.map(({id, ports}) =>
        [id, {nodes: ports.map(port => port.node), count: ports.length}]));
    const nodes = new Map(graph.nodes.map(node => [node.id, node]));
    const annotations = validateAnnotations(records, declarations, nodes);
    const missing = new Set(graph.unresolvedRoutes?.map(route => route.node));
    const visible = annotations.filter(item => !missing.has(item.node) && !missing.has(item.extendTo?.node));
    for (const item of visible) {
        if (item.type !== 'port') continue;
        const existing = graph.externalPorts.find(port => port.port === item.number);
        if (existing && existing.node !== item.node) {
            throw new RangeError(`Port ${item.number} is connected to node ${existing.node} in the network.`);
        }
        if (existing) {
            if (item.side) existing.side = item.side;
            if (item.reference !== undefined) existing.reference = item.reference;
        } else {
            const at = nodes.get(item.node).at;
            graph.externalPorts.push({port: item.number, node: item.node, at, onWire: true,
                side: item.side, reference: item.reference});
            graph.labels.push({text: `Port ${item.number}`, at});
        }
    }
    return placeAnnotations(model, visible);
}

function buildSchematicModel(circuit, options = {}) {
    const {wireClearance = 0, boxClearance = 0, annotations = []} = options;
    if (!Array.isArray(annotations)) throw new TypeError('schematic() annotations must be an array.');
    const spacing = {wireClearance, boxClearance};
    for (const [name, value] of Object.entries(spacing)) {
        if (!Number.isFinite(value) || value < 0) {
            throw new TypeError(`schematic() ${name} must be a finite, nonnegative number in drawing units.`);
        }
    }
    const hasOrientations = options.junctions !== undefined || options.axes !== undefined;
    if (circuit && Object.prototype.hasOwnProperty.call(circuit, 'paths')) {
        if (options.shapes !== undefined || hasOrientations ||
            options.flipVertical === true || options.view && options.view !== 'detail') {
            throw new TypeError('Drawing input uses path directions, mirror and alignment instead of nPort shape/view options.');
        }
        const hasOutput = Array.isArray(circuit.paths) && circuit.paths.some(row => Array.isArray(row) && row[0] === 'out');
        const parsed = parseSchematicInput(circuit, hasOutput ? [] : annotations);
        const model = buildPathModel(parsed, schematicSignificantDigits(options), undefined, spacing,
            hasOutput ? annotations : undefined);
        return {...model, dots: schematicDots(options.dots)};
    }
    const root = circuit?._schematic;
    if (root?.kind === 'nodal' && (root.alignments?.length || root.components.some(entry => entry.approach || entry.wireSentences))) {
        if (options.shapes !== undefined || hasOrientations ||
            options.flipVertical === true || options.view && options.view !== 'detail') {
            throw new TypeError('Nodal drawing rows supply the directions and alignments for this schematic.');
        }
        const named = assignNodalDesignators(root);
        const model = buildPathModel(nodalSchematicInput(named), schematicSignificantDigits(options), named, spacing, annotations);
        return {...model, dots: schematicDots(options.dots)};
    }
    if (annotations.length && root?.kind !== 'nodal') {
        throw new TypeError('schematic() annotations require a drawing object or nodal network.');
    }
    if (boxClearance) throw new TypeError('schematic() boxClearance requires paths or nodal drawing rows.');
    if (options.shapes === undefined) {
        const guidance = groupedSchematicShapes(root, schematicShapeBoards, {symbol: symbolForSchematicEntry});
        if (guidance) options = {...options, ...guidance};
    }
    if (options.flipVertical !== undefined && typeof options.flipVertical !== 'boolean') {
        throw new TypeError('schematic() flipVertical must be boolean.');
    }
    const digits = schematicSignificantDigits(options);
    const dots = schematicDots(options.dots);
    const shape = requestedShape(options);
    if (circuit?.transmitter && circuit.circuit) {
        if (hasOrientations) throw new TypeError('schematic() orientation constraints require a nodal circuit.');
        if (options.flipVertical) throw new TypeError('schematic() flipVertical requires an ORI board layout.');
        if (shape && shape !== 'series') {
            throw new RangeError(`schematic() signal path does not match the "${shape}" shape.`);
        }
        const model = buildSignalFlowModel(circuit, options, digits);
        if (shape) model.graph.shape = shape;
        return {...model, dots};
    }
    if (!root) throw new TypeError('schematic() needs components with schematic metadata.');
    if (root.kind === 'nodal') {
        const model = buildNodalModel(root, options, digits);
        if (annotations.length) annotateDrawing(model, annotations);
        return {...model, dots};
    }
    if (hasOrientations) throw new TypeError('schematic() orientation constraints require a nodal circuit.');
    if (root.kind === 'component' && schematicSymbols[root.symbol]?.ports.length !== 2) {
        const portCount = schematicSymbols[root.symbol].ports.length;
        const nodes = Array.from({length: portCount}, (_, index) => index + 1);
        return {...buildNodalModel({kind: 'nodal', components: [{part: root, nodes}],
            externalNodes: nodes}, options, digits), dots};
    }
    const shownRoot = drawingRoot(root, options.view || 'detail');
    if (options.flipVertical) throw new TypeError('schematic() flipVertical requires an ORI board layout.');
    if (shape && shape !== 'series') {
        throw new RangeError(`schematic() network does not match the "${shape}" shape.`);
    }
    const parts = flattenCascade(shownRoot, [], options.view !== 'blocks');
    if (parts.some(part => part.kind === 'nodal')) {
        const model = cascadeDetailModel(shownRoot, parts, digits);
        if (shape) model.graph.shape = shape;
        return {...model, dots};
    }
    const layout = annotateLayout(placeComponents(parts, digits));
    const graph = buildSchematicGraph(shownRoot, layout, layoutViewBox(layout));
    if (shape) graph.shape = shape;
    return {layout, graph, topology: buildSchematicTopology(graph), dots};
}

function nodeLabelSvg(node) {
    const [x, y] = node.numberAt, {width, fontSize} = nodeLabelMetrics(node.id);
    const enclosure = width === 24 ? `<circle cx="${x}" cy="${y}" r="12"` :
        `<rect x="${x - width / 2}" y="${y - 12}" width="${width}" height="24" rx="12"`;
    return `${enclosure} fill="#ffffff" stroke="#202020" stroke-width="2"/>` +
        `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="${fontSize}">${escapeXml(node.id)}</text>`;
}

function captionSvg({text, lines}, x, y) {
    const start = `<text x="${x}" y="${y}" text-anchor="middle"`;
    if (!lines || lines.length === 1) return `${start}>${escapeXml(text)}</text>`;
    const first = y - (lines.length - 1) * CAPTION_LINE_HEIGHT / 2;
    const rows = lines.map((line, index) =>
        `<tspan x="${x}" y="${first + index * CAPTION_LINE_HEIGHT}">${escapeXml(line)}</tspan>`).join('');
    return `${start} aria-label="${escapeXml(text)}">${rows}</text>`;
}

function renderBoardBoxes(boxes) {
    const outlines = boxes.map(({kind, bounds: [left, top, right, bottom]}) => {
        // Keep the outline clear of symbol ink when a symbol follows its box edges.
        const gap = kind === 'component' ? 3 : 0;
        return `<rect data-box-kind="${kind}" x="${left - gap}" y="${top - gap}" width="${right - left + 2 * gap}" height="${bottom - top + 2 * gap}"/>`;
    }).join('');
    return `<g class="schematic-boxes" aria-hidden="true" pointer-events="none" fill="none" stroke="#2563eb" stroke-width="1" stroke-opacity="0.8">${outlines}</g>`;
}

function renderStraightWire([[x1, y1], [x2, y2]], provisional) {
    const style = provisional ? ' data-provisional-route="true" stroke-dasharray="6 5"' : '';
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${style}/>`;
}

function renderNodalSvg(model, {showBox, showNodeNumbers = true, showLabels = true}) {
    const {graph, dots} = model;
    const [minX, minY, width, height] = graph.viewBox;
    const wires = graph.wires.map(({points, provisional}) => {
        if (['paths', 'cascade-series'].includes(graph.board.interpreter) && points.length === 2) {
            return renderStraightWire(points, provisional);
        }
        return `<path d="${points.map((point, index) => `${index ? 'L' : 'M'}${point[0]} ${point[1]}`).join(' ')}"/>`;
    }).join('');
    const verticalCrossovers = new Set((graph.crossovers || []).filter(crossing => crossing.vertical)
        .map(({at}) => at.join(',')));
    const crossovers = (graph.crossings || []).map(([x, y]) => verticalCrossovers.has(`${x},${y}`) ?
        `<rect x="${x - 7}" y="${y - 8}" width="14" height="16" fill="#ffffff" stroke="none"/>` +
        `<path d="M${x} ${y - 10} L${x} ${y + 10}"/>` :
        `<rect x="${x - 8}" y="${y - 7}" width="16" height="14" fill="#ffffff" stroke="none"/>` +
        `<path d="M${x - 10} ${y} L${x + 10} ${y}"/>`).join('');
    const junctionNodes = new Set(graph.junctions.map(({node}) => node));
    const visibleJunctions = dots.junctions ? graph.junctions : [];
    const junctionPositions = new Set(visibleJunctions.map(({at}) => at.join(',')));
    const junctions = visibleJunctions.map(({at}) => schematicDot(at, 'junction')).join('');
    const ports = dots.ports ? graph.externalPorts.filter(({at}) => !junctionPositions.has(at.join(',')))
        .map(port => schematicDot(port.at, 'port')).join('') : '';
    const symbols = graph.components.map(placement => {
        const symbol = placement.symbol === 'nodal' ? nodalBlockSymbol(placement.portCount) :
            schematicSymbols[placement.symbol];
        const source = symbol.ports[placement.sourcePort - 1];
        const scaleX = placement.mirrorX ? -1 : 1;
        const scaleY = placement.mirrorY ? -1 : 1;
        const transform = `translate(${placement.at[0]} ${placement.at[1]}) rotate(${placement.rotation}) ` +
            `scale(${scaleX} ${scaleY}) translate(${-source[0]} ${-source[1]})`;
        const terminals = dots.terminals ? placement.ports.filter(({node, at}) =>
            !junctionPositions.has(at.join(',')) && graph.wires.some(wire => wire.node === node &&
                wire.points.some(point => point[0] === at[0] && point[1] === at[1])))
            .map(({port}) => schematicDot(symbol.ports[port - 1], 'terminal')).join('') : '';
        const identity = graph.kind === 'schematic-input' ? ` id="component-${escapeXml(placement.id)}" data-component="${escapeXml(placement.id)}"` : '';
        return `<g${identity} transform="${transform}" fill="none" stroke="#202020" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbol.geometry}${terminals}</g>`;
    }).join('');
    const dotExclusions = new Set((graph.crossovers || []).map(({at}) => at.join(',')));
    if (graph.layout === 'cascade-detail') {
        graph.externalPorts.forEach(port => dotExclusions.add(port.at.join(',')));
    }
    const nodes = graph.nodes.map(node => {
        const dot = dots.nodes && !junctionNodes.has(node.id) && graph.showNodeDots !== false && !dotExclusions.has(node.at.join(',')) ?
            schematicDot(node.at, 'node') : '';
        return dot + (showNodeNumbers ? nodeLabelSvg(node) : '');
    }).join('');
    const visibleLabels = showLabels ? graph.labels : graph.labels.slice(graph.components.length);
    const labels = visibleLabels.map(label => captionSvg(label, ...label.at)).join('');
    const extra = renderSchematicInputAnnotations(graph.annotations, escapeXml);
    const name = graph.kind === 'schematic-input' ? 'Authored schematic' :
        graph.kind === 'rf-cascade' ? 'Cascaded nPort schematic' :
            graph.kind === 'signal-flow' ? 'Signal path schematic' : 'Nodal nPort schematic';
    const outlines = showBox === true ? renderBoardBoxes(graph.board.boxes) : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" role="img" aria-label="${name}"><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff"/><g fill="none" stroke="#202020" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${wires}${crossovers}</g><g fill="#202020" font-family="Arial, Helvetica, sans-serif" font-size="16">${symbols}${junctions}${ports}${nodes}${labels}${extra}</g>${outlines}</svg>`;
}

function renderSchematicSvg(model, options) {
    if (!model.layout) return renderNodalSvg(model, options);
    const {showNodeNumbers = true, showLabels = true} = options;
    const {layout} = model;
    const [minX, minY, width, height] = model.graph.viewBox;
    const wires = model.graph.wires.map(wire => renderStraightWire(wire.points)).join('');
    const symbols = layout.placements.map(placement => renderSymbol(placement, model.dots)).join('');
    const visibleLabels = showLabels ? layout.labels.concat(layout.externalLabels) : layout.externalLabels;
    const labels = visibleLabels.map(label => captionSvg(label, label.x, label.y)).join('');
    const description = model.graph.kind === 'signal-flow' ? 'Signal path schematic' :
        model.graph.kind === 'rf-series' ? 'Series of two-port networks' :
            'Cascaded nPort schematic';
    const metadata = model.graph.kind === 'rf-series' ?
        `<title>Series of two-port networks</title><desc>${description}</desc>` : '';
    const outlines = options.showBox === true ? renderBoardBoxes(model.graph.board.boxes) : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" role="img" aria-label="${description}">${metadata}<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff"/><g fill="none" stroke="#202020" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${wires}</g><g fill="#202020" font-family="Arial, Helvetica, sans-serif" font-size="16">${symbols}${renderNodes(layout, model.dots, showNodeNumbers)}${labels}</g>${outlines}</svg>`;
}

export function schematicGraph(circuit, options = {}) {
    return buildSchematicModel(circuit, options).graph;
}

export function schematicTopology(circuit, options = {}) {
    return buildSchematicModel(circuit, options).topology;
}

export function schematicSvg(circuit, options = {}) {
    return renderSchematicSvg(buildSchematicModel(circuit, options), options);
}

function schematicPngBlob(svg) {
    const source = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([source], {type: 'image/svg+xml;charset=utf-8'}));
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
            try {
                const viewBox = svg.viewBox.baseVal;
                const canvas = document.createElement('canvas');
                canvas.width = Math.ceil(viewBox.width);
                canvas.height = Math.ceil(viewBox.height);
                const context = canvas.getContext('2d');
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Failed to create schematic PNG.')), 'image/png');
            } catch (error) {
                reject(error);
            } finally {
                URL.revokeObjectURL(url);
            }
        };
        image.onerror = error => {
            URL.revokeObjectURL(url);
            reject(error);
        };
        image.src = url;
    });
}

function copySchematicPng(svg) {
    if (!navigator.clipboard || !window.ClipboardItem) {
        console.error('Clipboard API for images is not supported in this browser/context.');
        return;
    }
    const pngBlob = schematicPngBlob(svg);
    navigator.clipboard.write([new ClipboardItem({'image/png': pngBlob})])
        .catch(error => console.error('Failed to copy schematic PNG:', error));
}

function copyButtonHover(event) {
    event.currentTarget.style.background = '#ccf2ff';
}

function copyButtonPress(event) {
    event.currentTarget.style.background = '#00ace6';
}

function copyButtonLeave(event) {
    event.currentTarget.style.background = 'none';
}

function styleSchematicButton(button) {
    button.type = 'button';
    button.style.background = 'none';
    button.style.border = 'none';
    button.style.padding = '4px 8px';
    button.style.cursor = 'pointer';
    button.style.display = 'inline-flex';
    button.style.alignItems = 'center';
    button.style.gap = '4px';
    button.style.borderRadius = '6px';
    button.style.fontFamily = 'Arial, Helvetica, sans-serif';
    button.style.fontSize = '13px';
    button.addEventListener('mouseover', copyButtonHover);
    button.addEventListener('mouseout', copyButtonLeave);
    button.addEventListener('mousedown', copyButtonPress);
    button.addEventListener('mouseup', copyButtonHover);
}

function sizeSchematicSvg(svg, scale) {
    const viewBox = svg.viewBox.baseVal;
    svg.style.width = `${Math.max(1, Math.floor(viewBox.width * scale))}px`;
    svg.style.height = `${Math.max(1, Math.floor(viewBox.height * scale))}px`;
}

function updateFittedSchematic(svg, viewport, button) {
    if (button.dataset.fit !== 'true') return;
    const viewBox = svg.viewBox.baseVal;
    const scale = Math.min(1, viewport.clientWidth / viewBox.width);
    if (Number.isFinite(scale) && scale > 0) {
        sizeSchematicSvg(svg, scale);
    }
}

function toggleSchematicFit(svg, viewport, button) {
    if (button.dataset.fit === 'true') {
        button.dataset.fit = 'false';
        button.textContent = 'Fit drawing';
        button.setAttribute('aria-label', 'Fit drawing');
        sizeSchematicSvg(svg, 1);
    } else {
        button.dataset.fit = 'true';
        button.textContent = 'Actual size';
        button.setAttribute('aria-label', 'Actual size');
        updateFittedSchematic(svg, viewport, button);
        viewport.scrollLeft = 0;
        viewport.scrollTop = 0;
    }
}

function mountSchematic(circuit, options = {}) {
    const model = buildSchematicModel(circuit, options);
    const markup = renderSchematicSvg(model, options);
    const mount = typeof options.mount === 'string' ? document.querySelector(options.mount) : options.mount || document.body;
    if (!mount) throw new TypeError('schematic() mount was not found.');
    const container = document.createElement('div');
    if (options.containerId) container.id = options.containerId;
    container.style.display = 'block';
    container.style.position = 'relative';
    const toolbar = document.createElement('div');
    toolbar.style.display = 'flex';
    toolbar.style.justifyContent = 'flex-end';
    toolbar.style.gap = '8px';
    toolbar.style.flexWrap = 'wrap';
    const viewport = document.createElement('div');
    viewport.style.width = '100%';
    viewport.style.overflow = 'auto';
    viewport.innerHTML = markup;
    const svg = viewport.querySelector('svg');
    svg.style.display = 'block';
    svg.style.maxWidth = 'none';
    sizeSchematicSvg(svg, 1);
    toolbar.style.width = '100%';
    toolbar.style.maxWidth = svg.style.width;
    const button = document.createElement('button');
    button.setAttribute('aria-label', 'Copy PNG');
    styleSchematicButton(button);
    button.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="5" y="5" width="11" height="12" rx="2" fill="none" stroke="currentColor"/><path d="M3 13 V4 Q3 2 5 2 H13" fill="none" stroke="currentColor"/></svg>Copy as png';
    button.addEventListener('click', copySchematicPng.bind(null, svg));
    const fitButton = document.createElement('button');
    fitButton.setAttribute('aria-label', 'Fit drawing');
    fitButton.textContent = 'Fit drawing';
    fitButton.dataset.fit = 'false';
    styleSchematicButton(fitButton);
    fitButton.addEventListener('click', toggleSchematicFit.bind(null, svg, viewport, fitButton));
    toolbar.appendChild(button);
    toolbar.appendChild(fitButton);
    const saveButton = document.createElement('button');
    saveButton.textContent = 'Save SVG';
    saveButton.setAttribute('aria-label', 'Save SVG');
    styleSchematicButton(saveButton);
    saveButton.addEventListener('click', saveSvg.bind(null, markup, 'schematic.svg'));
    toolbar.appendChild(saveButton);
    container.appendChild(toolbar);
    if (model.graph.unresolvedRoutes?.length) {
        const status = document.createElement('p');
        status.setAttribute('role', 'status');
        const [{node, terminals}, ...remaining] = model.graph.unresolvedRoutes;
        const next = terminals.length === 1 ? `from ${terminals[0]} to its open end` :
            terminals.length === 2 ? `${terminals[0]} to ${terminals[1]}` : `junction at ${terminals.join(', ')}`;
        const instruction = terminals.length > 2 ? ' Add a straight rail and junction routes, or draw a Tee.' : '';
        status.textContent = `Partial schematic. Next wire: ${next} (node ${node}).${instruction}` +
            (remaining.length ? ` Other unresolved wires: ${remaining.length}.` : '');
        container.appendChild(status);
    }
    container.appendChild(viewport);
    mount.appendChild(container);
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(updateFittedSchematic.bind(null, svg, viewport, fitButton))
            .observe(viewport);
    }
    return {svg, svgText: markup, graph: model.graph, topology: model.topology, detected: null, error: null};
}

function schematicErrorMount(options) {
    if (typeof options.mount !== 'string') return options.mount || document.body;
    try { return document.querySelector(options.mount) || document.body; }
    catch { return document.body; }
}

function reportSchematicFailure(error, options) {
    const failure = error instanceof Error ? error : new Error(String(error));
    console.error('Schematic could not be drawn:', failure);
    try {
        if (typeof document !== 'undefined') {
            const mount = schematicErrorMount(options);
            const message = document.createElement('div');
            message.setAttribute('role', 'alert');
            message.style.display = 'block';
            message.style.fontFamily = 'Arial, Helvetica, sans-serif';
            message.style.padding = '12px';
            message.style.border = '1px solid currentColor';
            message.textContent = `Schematic could not be drawn: ${failure.message}`;
            (mount || document.body)?.appendChild(message);
        }
    } catch (displayError) {
        console.error('Schematic error message could not be mounted:', displayError);
    }
    return {svg: null, svgText: null, graph: null, topology: null, detected: null, error: failure};
}

export function schematic(circuit = {
    paths: [
        'R1, R(75 Ω) 1 2',
        'L1, L(5 nH) 2 3',
        'C1, C(1 pF) 3 4',
        ['out', 1, 4]
    ]
}, options = {}) {
    try {
        return mountSchematic(circuit, options);
    } catch (error) {
        return reportSchematicFailure(error, options || {});
    }
}
