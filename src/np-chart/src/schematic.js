// Modified: 2026-12-21
import {boundsOverlap, boxesClear} from './schematicBounds';
import {schematicSymbols} from './schematicSymbols';
import {saveSvg} from './chartControls';
import {nodalBlockSymbol, symbolForSchematicEntry} from './nodalBlockSymbol';
import {layoutAutomaticBoard} from './schematicBoardGraph';
import {anchorJunctionNodeMarkers, placeBoardNodeMarkers, wireJunctions} from './schematicNodeMarkers';
import {nodeLabelMetrics, nodeLabelBounds, nodeLabelPosition} from './schematicNodeLabels';
import {drawingError, nodalSchematicInput, parseSchematicInput, validateAnnotations} from './schematicInputParser';
import {rotateVector} from './schematicTerminalGeometry';
import {prepareAssemblies, expandAssemblies} from './schematicAssemblies';
import {moveSchematicGroups} from './schematicGroupMove';
import {layoutSchematicGroups, indexGroupWires} from './schematicGroupLayout';
import {layoutSchematicInput} from './schematicInputLayout';
import {annotateSchematicInput, renderSchematicInputAnnotations} from './schematicInputAnnotations';
import {CAPTION_LINE_HEIGHT, captionMetrics, componentCaption, componentLeadDirections, captionPackingBounds,
    captionBounds as labelBounds, PORT_DOT_RADIUS, portCaptionCandidates} from './schematicCaptions';

const GRID = 10;
// Keep annotation search coverage tied to text size, independently of placement resolution.
const ANNOTATION_STEP = 20;
const DEFAULT_SIGNIFICANT_DIGITS = 3;
const ENGINEERING_PREFIXES = ['f', 'p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T'];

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

function flattenCascade(node, parts = []) {
    if (!node) throw new TypeError('schematic() needs components with schematic metadata.');
    if (node.kind === 'component') {
        parts.push(node);
        return parts;
    }
    if (node.kind === 'nodal' && [1, 2].includes(node.externalNodes.length)) {
        parts.push({kind: 'component', symbol: 'nodal', portCount: node.externalNodes.length});
        return parts;
    }
    if (node.kind !== 'cascade') throw new TypeError(`schematic() cannot draw ${node.kind} yet.`);
    flattenCascade(node.left, parts);
    flattenCascade(node.right, parts);
    return parts;
}

function blockOperand(node) {
    return node?.kind === 'cascade' ? {kind: 'component', symbol: 'cascade', portCount: node.portCount} : node;
}

// A .cas() chain appends stages on the right. Stop at an explicit cascade()
// boundary or a subchain used again as a stage.
function chainedStageCount(root) {
    const operands = new Set();
    let count = 1;
    for (let node = root; node.kind === 'cascade' && !node.stageCount && !operands.has(node); node = node.left) {
        operands.add(node.right);
        count++;
    }
    return count;
}

function cascadeStageBlocks(node, count) {
    if (count === 1) return blockOperand(node);
    return {kind: 'cascade', left: cascadeStageBlocks(node.left, count - 1),
        right: blockOperand(node.right)};
}

function drawingRoot(root, view = 'blocks') {
    if (view === 'detail') return root;
    if (view !== 'blocks') throw new TypeError('schematic() view must be "detail" or "blocks".');
    if (root.kind !== 'cascade') return root;
    return cascadeStageBlocks(root, root.stageCount || chainedStageCount(root));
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
    const points = corners.map(point => transformedPoint(point, source, input, angle, mirrorX, mirrorY));
    return [Math.min(...points.map(point => point[0])), Math.min(...points.map(point => point[1])),
        Math.max(...points.map(point => point[0])), Math.max(...points.map(point => point[1]))];
}

function transformedPoint(point, source, input, angle, mirrorX = false, mirrorY = false) {
    const rotated = rotateVector([point[0] - source[0], point[1] - source[1]], angle, mirrorX, mirrorY);
    return [input[0] + rotated[0], input[1] + rotated[1]];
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

function labelCandidates(text, bounds) {
    const centerX = Math.round((bounds[0] + bounds[2]) / (2 * GRID)) * GRID;
    const centerY = Math.round((bounds[1] + bounds[3]) / (2 * GRID)) * GRID;
    const {halfWidth, spread} = captionMetrics(text);
    const tall = bounds[3] - bounds[1] > bounds[2] - bounds[0];
    const candidates = [];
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
        if (!choice) throw new RangeError('schematic() could not place a readable annotation.');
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

function componentInkBounds(symbol, source, at, angle, body, mirrorX, mirrorY) {
    return [body, ...symbol.leads.map(lead => segmentBounds(
        lead.map(point => transformedPoint(point, source, at, angle, mirrorX, mirrorY)), 4))];
}

// Frame the finished drawing once, after all label and annotation placement.
// Keep construction-specific metadata alongside the common drawing fields.
function finishGraph(graph) {
    graph.layout ??= 'cascade';
    graph.cells ??= graph.components.length;
    graph.board.version ??= 1;
    graph.board.regions ??= [];
    graph.annotations ??= [];
    graph.nodeNumbers = graph.nodes.map(({id, numberAt: at}) => ({id, at, bounds: nodeLabelBounds(id, ...at)}));
    for (const label of graph.labels) label.bounds = labelBounds(label.lines ?? label.text, ...label.at);
    for (const part of graph.components) {
        const symbol = placementSymbol(part);
        const source = symbol.ports[part.sourcePort - 1];
        part.portCount ??= part.ports.length;
        part.value ??= part.part?.value ?? part.part?.displayValue ?? null;
        part.bodyBounds ??= treeLayoutBounds(part);
        part.inkBounds ??= componentInkBounds(symbol, source, part.at, part.rotation, part.bodyBounds, part.mirrorX, part.mirrorY);
        part.bounds ??= transformedBounds(symbol.bounds, source,
            part.at, part.rotation, part.mirrorY, part.mirrorX);
    }
    for (const wire of graph.wires) {
        wire.from ??= wire.points[0].slice();
        wire.to ??= wire.points.at(-1).slice();
    }
    const bounds = [...graph.components, ...graph.nodeNumbers, ...graph.labels, ...graph.annotations]
        .map(item => item.bounds).concat(graph.wires.map(wire => boardWireBounds(wire.points)));
    const edge = (axis, sign) => sign * Math.ceil((Math.max(...bounds.map(box => sign * box[axis])) + 40) / GRID) * GRID;
    const left = edge(0, -1), top = edge(1, -1);
    graph.viewBox = [left, top, edge(2, 1) - left, edge(3, 1) - top];
}

// A stage has one input and, unless it terminates the chain, one output.
// Use the same numbered terminals and straight-run constraints as flat nodal rows.
function placeComponents(parts, digits, spacing) {
    const counters = {};
    const components = parts.map((part, index) => {
        const geometry = part.portCount === 1 ?
            nodalBlockSymbol(1, undefined, part.symbol) : schematicSymbols[part.symbol];
        if (!geometry) throw new TypeError(`schematic() has no bundled symbol for ${part.symbol}.`);
        const terminated = geometry.ports.length === 1;
        if (geometry.ports.length !== 2 && !(index === parts.length - 1 && terminated)) {
            throw new RangeError('schematic() series layout needs two-port symbols or a final one-port termination.');
        }
        const prefix = part.labelPrefix || ({resistor: 'R', capacitor: 'C', inductor: 'L', cascade: 'CAS',
            'microstrip-right-bend': 'MB', 'microstrip-left-bend': 'MB',
            'transmission-line': 'TLIN', 'microstrip-line': 'MLIN', attenuator: 'ATT',
            amplifier: 'AMP', thru: 'THRU', 'microstrip-step': 'MSTEP',
            'microstrip-via-transition': 'MVIA', 'microstrip-thin-film-resistor': 'MTFR',
            'diode-1n4148': 'D', nodal: 'NODAL', ground: 'G', mod: 'MOD', demod: 'DEMOD'}[part.symbol] ||
            part.symbol.toUpperCase().replace(/[^A-Z]/g, ''));
        const id = `${prefix}${counters[prefix] = (counters[prefix] || 0) + 1}`;
        return {part, designator: id, geometry,
            nodes: terminated ? [index + 1] : [index + 1, index + 2]};
    });
    const externalNodes = components.at(-1).nodes.length === 1 ? [1] : [1, parts.length + 1];
    const parsed = nodalSchematicInput({components, externalNodes});
    const result = layoutSchematicInput(parsed, {
        symbol: entry => entry.geometry,
        placement: (entry, port, at, angle, mirrorY, mirrorX, id) =>
            nodalPlacement(id, entry, port, at, angle, mirrorY, mirrorX),
        bounds: placement => transformedBounds(placement.geometry.bodyBounds,
            placement.geometry.ports[placement.sourcePort - 1], placement.at, placement.rotation)
    }, spacing);
    if (result.missing?.size) throw new RangeError('schematic() could not connect all cascade stages.');
    const placements = result.placements.map(({id, part, ports, rotation: angle, geometry: symbol}) => {
        const input = ports[0].at, output = ports[1]?.at;
        const source = symbol.ports[0];
        const bodyBounds = transformedBounds(symbol.bodyBounds, source, input, angle);
        const inkBounds = componentInkBounds(symbol, source, input, angle, bodyBounds);
        return {part, symbol, inputPort: 1, outputPort: output && 2, input, output, angle,
            id, label: componentLabel(part, id, digits),
            bounds: transformedBounds(symbol.bounds, source, input, angle), bodyBounds, inkBounds};
    });
    const {externalPorts} = result;
    const end = externalPorts[1]?.at;
    // The graph API lists wires in electrical order, from input to output.
    const ordered = result.wires.sort((a, b) => a.node - b.node);
    if (ordered.length !== placements.length + Number(Boolean(end))) {
        throw new RangeError('schematic() cascade stages require one straight wire per connection.');
    }
    const wires = ordered.map(({points}, index) => {
        const from = index ? placements[index - 1].output : externalPorts[0].at;
        return points[0].every((value, axis) => from[axis] === value) ? points : points.slice().reverse();
    });
    const markers = placeBoardNodeMarkers(result);
    const nodes = ordered.map(wire => markers.get(wire.node));
    return {placements, wires, nodes, end, externalPorts, ordered};
}

function constructionTree(node, placements, cursor) {
    if (node.kind !== 'cascade') {
        return {kind: 'component', id: placements[cursor.index++].id};
    }
    return {
        kind: 'cascade',
        left: constructionTree(node.left, placements, cursor),
        right: constructionTree(node.right, placements, cursor)
    };
}

function buildSchematicGraph(root, layout) {
    const components = layout.placements.map((placement, index) => ({
        id: placement.id, part: {...placement.part}, mirrorY: false,
        symbol: placement.part.symbol, sourcePort: placement.inputPort, at: placement.input.slice(),
        portCount: placement.symbol.ports.length,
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
    const wires = layout.wires.map((points, index) => ({...layout.ordered[index], points,
        from: points[0].slice(), to: points[1].slice()}));
    const boxes = boardBoxes(components, wires, externalPorts, {}, component => component.bodyBounds);
    if (!boxes) throw new RangeError('schematic() could not form a straight-wire board for this series drawing.');
    return {
        kind: 'rf-cascade',
        components,
        junctions: [], crossings: [],
        nodes: layout.nodes.map((point, index) => ({id: index + 1, at: point.slice(),
            numberAt: [layout.nodeNumbers[index].x, layout.nodeNumbers[index].y]})),
        labels: layout.labels.concat(layout.externalLabels).map(({text, lines, x, y, bounds}) =>
            ({text, ...(lines && {lines}), at: [x, y], bounds: bounds.slice()})),
        connections,
        externalPorts,
        wires,
        board: {grid: GRID, interpreter: 'paths', boxes},
        construction: constructionTree(root, layout.placements, {index: 0})
    };
}

function nodalPlacement(id, entry, sourcePort, at, angle = 0, mirrorY = false, mirrorX = false) {
    const symbol = entry.geometry ?? symbolForSchematicEntry(entry);
    // A horizontal wire can terminate at the top of a downward reference.
    // A vertical wire arriving from below must leave the bars above the pin.
    if (entry.part.symbol === 'ground' && angle % 180) angle = 0;
    const source = symbol.ports[sourcePort - 1];
    const transformed = point => transformedPoint(point, source, at, angle, mirrorX, mirrorY);
    return {
        id, symbol: entry.part.symbol || entry.part.kind, part: entry.part,
        ...(entry.geometry ? {geometry: symbol} : {}),
        ...(entry.part.kind === 'nodal' ? {portCount: entry.nodes.length} : {}),
        rotation: angle, ...(mirrorX ? {mirrorX: true} : {}), mirrorY,
        ports: symbol.ports.map((point, index) => ({port: index + 1, node: entry.nodes[index], at: transformed(point)})),
        at: at.slice(), sourcePort
    };
}

function flowPartId(part, counters) {
    const symbol = part.symbol || part.kind;
    const prefix = part.labelPrefix || ({resistor: 'R', capacitor: 'C', inductor: 'L', tee: 'TEE',
        'series-tee': 'STEE', short: 'SHORT', ground: 'G', open: 'OPEN',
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

function placementSymbol(placement) {
    if (placement.geometry) return placement.geometry;
    if (placement.symbol === 'nodal' || placement.symbol === 'cascade' && placement.portCount === 1) {
        return nodalBlockSymbol(placement.portCount, undefined, placement.symbol);
    }
    return schematicSymbols[placement.symbol];
}

function treeLayoutBounds(placement) {
    const symbol = placementSymbol(placement);
    return transformedBounds(symbol.bodyBounds, symbol.ports[placement.sourcePort - 1],
        placement.at, placement.rotation, placement.mirrorY, placement.mirrorX);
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

function portLabelCandidates(port, wires) {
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
    return labelCandidates(text, [x - r, y - r, x + r, y + r]);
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

function applyCrossoverRows(graph, intersections, rows) {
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

function boardGeometry(digits, count) {
    const caption = placementCaption.bind(null, digits, count);
    return {
        bounds: treeLayoutBounds,
        packingBounds: placementPackingBounds.bind(null, caption),
        clearanceEnvelopes: placementClearanceEnvelopes.bind(null, caption),
        occupiedBounds: placementOccupiedBounds.bind(null, caption),
        preview(entry, inputPort, at, angle, mirrorY, mirrorX) {
            return nodalPlacement(entry.designator || '', entry, inputPort, at, angle, mirrorY, mirrorX);
        },
        symbol: symbolForSchematicEntry,
        placement(entry, inputPort, at, angle, mirrorY, mirrorX, id) {
            return nodalPlacement(id ?? entry.designator ?? entry.generatedDesignator, entry,
                inputPort, at, angle, mirrorY, mirrorX);
        }
    };
}

function finishNodalModel(root, result, layout, digits) {
    const {placements, wires, externalPorts} = result;
    const authoredLayout = layout !== 'automatic';
    const outerWires = wires.filter(w => !w.assembly && !w.gridExtension);
    const intersections = wireIntersections(result.wireRoutes ?? outerWires).concat(result.assemblyCrossings ?? []);
    const crossingGeometry = {crossings: [...new Map(intersections.map(({at}) => [at.join(','), at])).values()]};
    if (result.assemblyCrossings?.length) crossingGeometry.rotatedCrossings = result.assemblyCrossings;
    const crossoverRows = result.crossoverRows ?? root.crossovers;
    if (crossoverRows?.length) applyCrossoverRows(crossingGeometry, intersections, crossoverRows);
    const nodePoints = placeBoardNodeMarkers(authoredLayout ?
        {...result, wires: outerWires, externalPorts: externalPorts.filter(port => !port.onWire)} : result, crossingGeometry.crossovers);
    externalPorts.forEach(port => { if (port.onWire) port.at = nodePoints.get(port.node).slice(); });
    const terminals = placements.flatMap(placement => {
        const symbol = symbolForSchematicEntry({part: placement.part, nodes: placement.ports});
        const outward = componentLeadDirections(placement, symbol);
        return placement.ports.map(({node, at, port}) => ({node, at, inward: outward[port - 1].map(value => -value)}));
    });
    const junctions = wireJunctions(outerWires, terminals).concat(result.assemblyJunctions ?? []);
    anchorJunctionNodeMarkers(nodePoints, junctions);
    const board = {grid: GRID, allowOpenEnds: authoredLayout, missing: result.missing};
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
    const nodeTasks = nodeIds.map(node => ({candidates: treeNodeCandidates(nodePoints.get(node), authoredLayout ? 60 : 240, node)}));
    const portTasks = externalPorts.map(port => ({text: `Port ${port.port}`, candidates: portLabelCandidates(port, wires)}));
    const placementsBounds = placements.map(treeLayoutBounds);
    if (placementsBounds.some((bounds, index) => placementsBounds.slice(index + 1)
        .some((other, j) => !(placements[index].assembly && placements[index].assembly === placements[index + j + 1].assembly) &&
            boundsOverlap(bounds, other, GRID)))) return null;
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
    const boxes = addJunctionBoxes(wireAndSymbolBoxes, result.junctionBoxes?.concat(result.assemblyJunctions ?? []) ?? junctions);
    const graph = {kind: 'rf-nodal', layout,
        cells: result.cells ?? placements.length,
        components: placements, nodes, wires, junctions,
        ...crossingGeometry, labels: annotations, externalPorts,
        board: {grid: GRID, interpreter: authoredLayout ? 'paths' : 'automatic', version: 1,
            ...(result.regions ? {regions: result.regions} : {}), boxes}};
    return {graph};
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
        ...(placement.assembly && placement.rotation % 90 !== 0 && {outline: {
            origin: placement.at, angle: placement.rotation, bounds: boundsFor({...placement, rotation: 0})}}),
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
            ...wireOutline(points, wire),
            terminals: terminalsByNode.get(wire.node) || []}];
    });
    if (componentBoxes.some(box => box.tile?.kind !== 'component') ||
        wireBoxes.some(box => !['wire', 'cornerWire'].includes(box.tile?.kind) ||
        box.terminals.length < (board.allowOpenEnds ? 1 : 2) ||
        Math.abs(box.points.slice(1).reduce((length, point, index) => length +
            Math.hypot(point[0] - box.points[index][0], point[1] - box.points[index][1]), 0) - box.tile.length) > 1e-6)) return null;
    const wiredNodes = new Set(wireBoxes.map(box => box.node));
    if (terminals.some(terminal => !wiredNodes.has(terminal.node) && !board.missing?.has(terminal.node))) return null;
    return componentBoxes.concat(wireBoxes);
}

function buildStandaloneModel(part, options, digits) {
    if (options.view !== undefined && options.view !== 'detail') {
        throw new TypeError('schematic() standalone components support only the detail view.');
    }
    const nodes = schematicSymbols[part.symbol].ports.map((_, index) => index + 1);
    const root = assignNodalDesignators({kind: 'nodal', components: [{part, nodes}], externalNodes: nodes});
    const result = layoutAutomaticBoard(root, boardGeometry(digits, root.components.length));
    const model = finishNodalModel(root, result, 'automatic', digits);
    if (!model) throw new RangeError('schematic() could not finish the automatic drawing.');
    return model;
}

function buildSignalFlowModel(path, options, digits, spacing) {
    const {transmitter, circuit, receiver} = path;
    if (!transmitter || typeof transmitter.mode !== 'string' ||
        !circuit?._schematic || receiver !== undefined && typeof receiver.out !== 'function') {
        throw new TypeError('schematic() signal path needs a transmitter, circuit, and optional receiver.');
    }
    if (circuit.signal?.mode && circuit.signal.mode !== transmitter.mode) {
        throw new TypeError('schematic() transmitter mode does not match the circuit signal.');
    }
    const rfRoot = drawingRoot(circuit._schematic, options.view);
    if (rfRoot.kind === 'nodal') {
        throw new TypeError('schematic() signal path needs a two-port cascade circuit.');
    }
    const parts = [{kind: 'component', symbol: 'mod', value: transmitter.mode}]
        .concat(flattenCascade(rfRoot));
    if (receiver) parts.push({kind: 'component', symbol: 'demod', value: transmitter.mode});
    const construction = parts.slice(1).reduce((left, right) =>
        ({kind: 'cascade', left, right}), parts[0]);
    const model = buildCascadeModel(construction, parts, digits, spacing, []);
    model.graph.kind = 'signal-flow';
    return model;
}

function restoreGroundNodes(result, aliases) {
    const original = node => aliases.get(node) ?? node;
    for (const part of result.placements) {
        for (const port of part.ports) port.node = original(port.node);
    }
    for (const wire of [...result.wires, ...result.wireRoutes ?? []]) wire.node = original(wire.node);
    for (const [local, node] of aliases) {
        if (!result.nodePoints.has(node) && result.nodePoints.has(local)) result.nodePoints.set(node, result.nodePoints.get(local));
        result.nodePoints.delete(local);
        if (result.missing?.has(local)) {
            result.missing.set(node, [...result.missing.get(node) ?? [], ...result.missing.get(local)]);
            result.missing.delete(local);
        }
    }
}

function buildPathModel(parsed, digits, networkRoot, spacing, annotations) {
    const geometry = count => boardGeometry(digits, count);
    const details = new Map(), tools = geometry(parsed.parts.length);
    const solve = (input, scope, geometry) => {
        let prepared = prepareAssemblies(input, scope, details, geometry, spacing);
        let result = layoutSchematicInput(prepared.input, geometry, spacing);
        // The spacing solver has exhausted straight runs. Retry with natural
        // exits only when the horizontal preference left a dashed drawing.
        if (prepared.assemblies.some(part => part.assembly.preferred) &&
            (result.missing?.size || result.wires.some(w => w.provisional))) {
            const alternative = prepareAssemblies(input, scope, details, geometry, spacing, false);
            const retry = layoutSchematicInput(alternative.input, geometry, spacing);
            if (!retry.missing?.size && !retry.wires.some(w => w.provisional)) {
                prepared = alternative;
                result = retry;
            }
        }
        const moves = input.moves?.filter(op => !op.action);
        if (moves?.length) moveSchematicGroups(result, {...prepared.input, moves}, prepared.groups, geometry, spacing);
        expandAssemblies(result, prepared, geometry, wireIntersections);
        return result;
    };
    const {groups, outer} = layoutSchematicGroups(parsed, geometry, spacing, details, solve) ?? {};
    const result = solve(parsed, outer, tools);
    if (groups) indexGroupWires(groups, result.wires, parsed.groundNodes);
    if (parsed.groundNodes) restoreGroundNodes(result, parsed.groundNodes);
    const allPorts = parsed.annotations.filter(item => item.type === 'port');
    result.crossoverRows = parsed.crossovers.filter(({underNode, overNode}) =>
        !result.missing?.has(underNode) && !result.missing?.has(overNode));
    const root = networkRoot || {kind: 'nodal', components: result.placements.map(part =>
        ({part: part.part, nodes: part.ports.map(port => port.node)})),
    externalNodes: allPorts.map(port => port.node)};
    const name = networkRoot ? 'nodal-paths' : 'drawing-input';
    const model = finishNodalModel(root, result, name, digits);
    if (!model) throw new RangeError('Schematic input: could not finish the drawing graph.');
    if (!networkRoot) model.graph.kind = 'schematic-input';
    if (groups) {
        model.graph.groups = groups;
    }
    if (result.missing) {
        model.graph.unresolvedRoutes = [...result.missing].map(([node, terminals]) => ({node, terminals}));
        parsed = {...parsed, annotations: parsed.annotations.filter(annotation =>
            !result.missing.has(annotation.node) && !result.missing.has(annotation.extendTo?.node))};
    }
    if (annotations?.length) return annotateDrawing(model, annotations);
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
    const missing = new Set(graph.unresolvedRoutes?.map(route => route.node));
    const annotations = validateAnnotations(records, declarations, new Set([...nodes.keys(), ...missing]));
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

const schematicOptions = new Set([
    'annotations', 'boxClearance', 'wireClearance', 'showBox', 'showNodeNumbers', 'showLabels',
    'significantDigits', 'dots', 'view', 'mount', 'containerId',
    // Retain migration messages for retired options.
    'shapes', 'junctions', 'axes', 'flipVertical'
]);

function buildSchematicModel(circuit, options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)) {
        throw new TypeError('schematic() expects an options object.');
    }
    for (const key of Object.keys(options)) {
        if (!schematicOptions.has(key)) throw new TypeError('schematic() unknown option "' + key + '".');
    }
    const {wireClearance = 0, boxClearance = 0, annotations = []} = options;
    if (!Array.isArray(annotations)) throw new TypeError('schematic() annotations must be an array.');
    const spacing = {wireClearance, boxClearance};
    for (const [name, value] of Object.entries(spacing)) {
        if (!Number.isFinite(value) || value < 0) {
            throw new TypeError(`schematic() ${name} must be a finite, nonnegative number in drawing units.`);
        }
    }
    const {showBox = false, showNodeNumbers = true, showLabels = true} = options;
    for (const [name, value] of Object.entries({showBox, showNodeNumbers, showLabels})) {
        if (typeof value !== 'boolean') throw new TypeError(`schematic() ${name} must be boolean.`);
    }
    const digits = schematicSignificantDigits(options);
    const dots = schematicDots(options.dots);
    const model = layoutCircuit(circuit, options, digits, spacing, annotations);
    finishGraph(model.graph);
    return {...model, dots, showBox, showNodeNumbers, showLabels};
}

function layoutCircuit(circuit, options, digits, spacing, annotations) {
    if (options.shapes !== undefined) {
        throw new TypeError('schematic() has retired the shapes option. Use route sentences or omit shapes for automatic layout.');
    }
    if (options.junctions !== undefined) {
        throw new TypeError('schematic() has retired the junctions orientation option. Use a route sentence such as "T1.1 down R1.1".');
    }
    if (options.axes !== undefined) {
        throw new TypeError('schematic() has retired the axes option. Use a route sentence such as "R1.2 right corner down V1.1".');
    }
    if (options.flipVertical !== undefined) {
        throw new TypeError('schematic() has retired flipVertical. Use mirror on individual symbols and up or down in route sentences.');
    }
    const drawing = circuit && Object.prototype.hasOwnProperty.call(circuit, 'paths');
    const root = circuit?._schematic;
    if (drawing || root?.kind === 'nodal') {
        if (options.view !== undefined && options.view !== 'detail') {
            throw new TypeError('schematic() drawing objects and nodal networks support only the detail view.');
        }
        const named = drawing ? undefined : assignNodalDesignators(root);
        const parsed = drawing ? parseSchematicInput(circuit, annotations) : nodalSchematicInput(named, annotations);
        return buildPathModel(parsed, digits, named, spacing, annotations);
    }
    // A single-stage cascade retains the component's original metadata.
    const series = root?.kind === 'cascade' ||
        root?.kind === 'component' && schematicSymbols[root.symbol]?.ports.length === 2;
    if (annotations.length && !series) {
        throw new TypeError('schematic() annotations require a drawing object, nodal network or cascade.');
    }
    if (spacing.boxClearance && !series) throw new TypeError('schematic() boxClearance requires paths, nodal rows or a cascade.');
    if (circuit?.transmitter && circuit.circuit) {
        return buildSignalFlowModel(circuit, options, digits, spacing);
    }
    if (!root) throw new TypeError('schematic() needs components with schematic metadata.');
    if (root.kind === 'component' && !series) return buildStandaloneModel(root, options, digits);
    const shownRoot = drawingRoot(root, options.view);
    const parts = flattenCascade(shownRoot);
    return buildCascadeModel(shownRoot, parts, digits, spacing, annotations);
}

function buildCascadeModel(root, parts, digits, spacing, annotations) {
    const layout = annotateLayout(placeComponents(parts, digits, spacing));
    const graph = buildSchematicGraph(root, layout);
    const model = {graph};
    if (annotations.length) annotateDrawing(model, annotations);
    return model;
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

function wireOutline(points, wire) {
    const origin = points[0];
    const angle = wire.gridExtension ? Math.atan2(points[1][1] - origin[1], points[1][0] - origin[0]) * 180 / Math.PI :
        wire.rotation;
    if (!angle || angle % 90 === 0) return {};
    const local = points.map(point => rotateVector(point.map((v, i) => v - origin[i]), -angle)
        .map((v, i) => origin[i] + Math.round(v * 1e8) / 1e8));
    return {outline: {origin, angle, bounds: boardWireBounds(local)}};
}

function renderBoardBoxes(boxes) {
    const outlines = boxes.map(({kind, bounds, outline}) => {
        const [left, top, right, bottom] = outline?.bounds ?? bounds;
        const turn = outline ? ` transform="rotate(${outline.angle} ${outline.origin.join(' ')})"` : '';
        // Keep the outline clear of symbol ink when a symbol follows its box edges.
        const gap = kind === 'component' ? 3 : 0;
        return `<rect data-box-kind="${kind}"${turn} x="${left - gap}" y="${top - gap}" width="${right - left + 2 * gap}" height="${bottom - top + 2 * gap}"/>`;
    }).join('');
    return `<g class="schematic-boxes" aria-hidden="true" pointer-events="none" fill="none" stroke="#2563eb" stroke-width="1" stroke-opacity="0.8">${outlines}</g>`;
}

function renderStraightWire([[x1, y1], [x2, y2]], provisional) {
    const style = provisional ? ' data-provisional-route="true" stroke-dasharray="6 5"' : '';
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${style}/>`;
}

function renderSchematicSvg({graph, dots, showBox, showNodeNumbers, showLabels}) {
    const [minX, minY, width, height] = graph.viewBox;
    const wires = graph.wires.map(({points, provisional}) => {
        if (graph.board.interpreter === 'paths' && points.length === 2) {
            return renderStraightWire(points, provisional);
        }
        return `<path d="${points.map((point, index) => `${index ? 'L' : 'M'}${point[0]} ${point[1]}`).join(' ')}"/>`;
    }).join('');
    const verticalCrossovers = new Set((graph.crossovers || []).filter(crossing => crossing.vertical)
        .map(({at}) => at.join(',')));
    const rotations = new Map(graph.rotatedCrossings?.map(({at, rotation}) => [at.join(','), rotation]));
    const crossovers = (graph.crossings || []).map(([x, y]) => {
        const rotation = rotations.get([x, y].join(','));
        const bridge = verticalCrossovers.has(`${x},${y}`) ?
        `<rect x="${x - 7}" y="${y - 8}" width="14" height="16" fill="#ffffff" stroke="none"/>` +
        `<path d="M${x} ${y - 10} L${x} ${y + 10}"/>` :
        `<rect x="${x - 8}" y="${y - 7}" width="16" height="14" fill="#ffffff" stroke="none"/>` +
        `<path d="M${x - 10} ${y} L${x + 10} ${y}"/>`;
        return rotation ? `<g transform="rotate(${rotation} ${x} ${y})">${bridge}</g>` : bridge;
    }).join('');
    const junctionNodes = new Set(graph.junctions.map(({node}) => node));
    const visibleJunctions = dots.junctions ? graph.junctions : [];
    const junctionPositions = new Set(visibleJunctions.map(({at}) => at.join(',')));
    const junctions = visibleJunctions.map(({at}) => schematicDot(at, 'junction')).join('');
    const ports = dots.ports ? graph.externalPorts.filter(({at}) => !junctionPositions.has(at.join(',')))
        .map(port => schematicDot(port.at, 'port')).join('') : '';
    const symbols = graph.components.map(placement => {
        const symbol = placementSymbol(placement);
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
    const grounds = new Set(graph.components.filter(part => part.symbol === 'ground').map(part => part.ports[0].node));
    const nodes = graph.nodes.map(node => {
        if (grounds.has(node.id)) return '';
        const dot = dots.nodes && !junctionNodes.has(node.id) && graph.showNodeDots !== false && !dotExclusions.has(node.at.join(',')) ?
            schematicDot(node.at, 'node') : '';
        return dot + (showNodeNumbers ? nodeLabelSvg(node) : '');
    }).join('');
    const visibleLabels = graph.labels.filter((label, index) =>
        index >= graph.components.length || (showLabels && graph.components[index].symbol !== 'ground'));
    const labels = visibleLabels.map(label => captionSvg(label, ...label.at)).join('');
    const extra = renderSchematicInputAnnotations(graph.annotations, escapeXml);
    const name = graph.kind === 'schematic-input' ? 'Authored schematic' :
        graph.kind === 'rf-cascade' ? 'Cascaded nPort schematic' :
            graph.kind === 'signal-flow' ? 'Signal path schematic' : 'Nodal nPort schematic';
    const outlines = showBox === true ? renderBoardBoxes(graph.board.boxes) : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" role="img" aria-label="${name}"><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#ffffff"/><g fill="none" stroke="#202020" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${wires}${crossovers}</g><g fill="#202020" font-family="Arial, Helvetica, sans-serif" font-size="16">${symbols}${junctions}${ports}${nodes}${labels}${extra}</g>${outlines}</svg>`;
}

export function schematicGraph(circuit, options = {}) {
    return buildSchematicModel(circuit, options).graph;
}

export function schematicSvg(circuit, options = {}) {
    return renderSchematicSvg(buildSchematicModel(circuit, options));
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
    const markup = renderSchematicSvg(model);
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
    return {svg, svgText: markup, graph: model.graph, error: null};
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
    return {svg: null, svgText: null, graph: null, error: failure};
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
