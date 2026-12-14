// Modified: 2026-12-13
import {drawingError} from './schematicInputParser';
import {nodeLabelBounds, nodeLabelPosition} from './schematicNodeLabels';
import {CAPTION_LINE_HEIGHT, portCaptionCandidates} from './schematicCaptions';

const NODE_LABEL_STEP = 20;

function union(boxes) {
    return [Math.min(...boxes.map(box => box[0])), Math.min(...boxes.map(box => box[1])),
        Math.max(...boxes.map(box => box[2])), Math.max(...boxes.map(box => box[3]))];
}

function sides(position, vertical = false) {
    return position ? [position] : vertical ? ['right', 'left', 'above', 'below'] : ['above', 'below', 'right', 'left'];
}

function arrowLabelAt(at, side, text) {
    const [x, y] = at, halfWidth = Math.ceil(text.length * 9 / 2);
    return side === 'below' ? [x, y + CAPTION_LINE_HEIGHT + 5] : side === 'above' ? [x, y - 20] :
        side === 'left' ? [x - halfWidth - 20, y + 6] : [x + halfWidth + 20, y + 6];
}

function intersects(a, b, gap = 8) {
    return a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
}

function compareDrawingPosition(a, b) {
    return a[1] - b[1] || a[0] - b[0];
}

function inside(a, b) {
    return a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
}

function rectangleEdges(rectangles) {
    return rectangles.flatMap(item => {
        const [x, y, right, bottom] = item.bounds;
        return [[x, y, right, y], [right, y, right, bottom], [x, bottom, right, bottom], [x, y, x, bottom]];
    });
}

// Group by geometric row/column and annotation role, never by label spelling
// or component identity. A candidate contains all members, so the shared beam
// search must accept or move the entire aligned group.
function clearBoxes(boxes, occupied) {
    return boxes.every((box, index) => !occupied.some(other => intersects(box, other)) &&
        !boxes.slice(index + 1).some(other => intersects(box, other)));
}

function alignedCandidates(tasks, axis, occupied) {
    const nearDots = tasks.length > 1 && tasks[0].role === 'node';
    const available = tasks.map(task => {
        const clear = task.candidates.filter(candidate => clearBoxes([candidate.bounds], occupied));
        if (!nearDots) return clear;
        const nearest = Math.min(...clear.map(candidate => candidate.distance));
        return clear.filter(candidate => candidate.distance <= nearest + NODE_LABEL_STEP);
    });
    const coordinates = [...new Set(available[0].map(candidate => axis === 0 ? candidate.x : candidate.y))];
    const options = [];
    for (const coordinate of coordinates) {
        let states = [{members: [], cost: 0}];
        for (let index = 0; index < tasks.length && states.length; index++) {
            const candidates = available[index].filter(candidate => (axis === 0 ? candidate.x : candidate.y) === coordinate)
                .sort((a, b) => a.cost - b.cost).slice(0, 16);
            const next = [];
            for (const state of states) for (const candidate of candidates) {
                if (clearBoxes([candidate.bounds], state.members.map(member => member.bounds))) {
                    next.push({members: state.members.concat({...candidate, task: tasks[index]}), cost: state.cost + candidate.cost});
                }
            }
            states = next.sort((a, b) => a.cost - b.cost).slice(0, 32);
        }
        options.push(...states.filter(state => state.members.length === tasks.length));
    }
    return options;
}

function chooseAligned(tasks, occupied, geometry) {
    const groups = new Map();
    for (const task of tasks) {
        const key = `${task.role}:${task.axis}:${task.anchor[task.axis]}:${task.family}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(task);
    }
    const rows = [...groups.values()];
    const grouped = rows.flatMap(members => {
        const candidates = alignedCandidates(members, members[0].axis, occupied);
        if (candidates.length || members[0].role !== 'node') return [{candidates}];
        // A common baseline is optional when it pulls a number away from
        // its own dot. Keep the nearby candidates for each number available.
        return members.map(task => ({candidates: task.candidates.map(candidate =>
            ({members: [{...candidate, task}], cost: candidate.cost}))}));
    });
    let choices;
    try {
        choices = geometry.choose(grouped, occupied);
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        if (tasks[0]?.role === 'node') {
            const choices = geometry.space(tasks, occupied);
            return new Map(tasks.map((task, index) => [task, choices[index]]));
        }
        // Rebuild available positions after each group claims its space.
        const used = occupied.slice();
        choices = rows.map(members => {
            const candidates = alignedCandidates(members, members[0].axis, used);
            const [choice] = geometry.choose([{candidates}], used);
            used.push(...choice.members.map(member => member.bounds));
            return choice;
        });
    }
    const result = new Map();
    for (const choice of choices) for (const member of choice.members) result.set(member.task, member);
    return result;
}

function wireAxis(graph, node) {
    const [x, y] = node.at;
    const horizontal = graph.wires.some(wire => wire.node === node.id && wire.points.slice(1).some((end, index) => {
        const start = wire.points[index];
        return start[1] === y && end[1] === y && x >= Math.min(start[0], end[0]) && x <= Math.max(start[0], end[0]);
    }));
    return horizontal ? 1 : 0;
}

function nodeCandidates(at, axis, id, junction) {
    const choices = [];
    for (let distance = 40; distance <= 1200; distance += NODE_LABEL_STEP) {
        const offsets = axis === 1 ? [[0, -distance], [0, distance], [distance, 0], [-distance, 0]] :
            [[distance, 0], [-distance, 0], [0, -distance], [0, distance]];
        const shifts = distance <= 4 * NODE_LABEL_STEP ?
            [0, -NODE_LABEL_STEP / 2, NODE_LABEL_STEP / 2, -NODE_LABEL_STEP, NODE_LABEL_STEP] : [0];
        for (const [rank, [dx, dy]] of offsets.entries()) {
            for (const shift of shifts) {
                const [x, y] = nodeLabelPosition(id, at, [dx || shift, dy || shift]);
                const reach = Math.hypot(distance, shift);
                choices.push({x, y, distance: reach, bounds: nodeLabelBounds(id, x, y),
                    cost: reach + Math.abs(shift) / 2 + rank * NODE_LABEL_STEP / 4});
            }
        }
    }
    if (junction) for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const offset = [x * 2 * NODE_LABEL_STEP, y * 2 * NODE_LABEL_STEP];
        const [labelX, labelY] = nodeLabelPosition(id, at, offset);
        const distance = Math.hypot(...offset);
        choices.push({x: labelX, y: labelY, distance, cost: distance,
            bounds: nodeLabelBounds(id, labelX, labelY)});
    }
    return choices.sort((a, b) => a.cost - b.cost);
}

function annotationCandidates(text, at, position, geometry, arrow) {
    const choices = [];
    const width = Math.ceil(text.length * 9 / 40) * 20, normals = {above: [0, -1], below: [0, 1], left: [-1, 0], right: [1, 0]};
    for (const [rank, side] of sides(position, arrow?.vertical).entries()) {
        for (let distance = 30; distance <= 1200; distance += 10) {
            for (const shift of [0, -10, 10, -20, 20]) {
                const normal = normals[side];
                const x = at[0] + normal[0] * (distance + (arrow ? 0 : width)) + (normal[1] ? shift : 0);
                const y = at[1] + normal[1] * distance + (normal[0] ? shift : 0);
                const labelAt = arrow ? arrowLabelAt([x, y], side, text) : [x, y];
                const lineBox = arrow ? [x - (arrow.vertical ? 6 : arrow.length / 2),
                    y - (arrow.vertical ? arrow.length / 2 : 6), x + (arrow.vertical ? 6 : arrow.length / 2),
                    y + (arrow.vertical ? arrow.length / 2 : 6)] : null;
                const bounds = lineBox ? union([lineBox, geometry.textBounds(text, ...labelAt)]) : geometry.textBounds(text, ...labelAt);
                choices.push({x, y, side, bounds, cost: distance + rank * 20 + Math.abs(shift)});
            }
        }
    }
    return choices;
}

// Keep repeated arrows on one wire in a column (or row for vertical
// wires) when a common position clears the rest of the drawing.
function alignArrowStacks(tasks, choices, occupied) {
    const stacks = new Map();
    for (const task of tasks) {
        if (!task.arrow) continue;
        const key = JSON.stringify([task.annotation.node, task.anchor, choices.get(task).side]);
        if (!stacks.has(key)) stacks.set(key, []);
        stacks.get(key).push(task);
    }
    for (const stack of stacks.values()) {
        if (stack.length < 2) continue;
        const [along, across] = stack[0].axis ? ['x', 'y'] : ['y', 'x'];
        const fixed = occupied.concat(tasks.filter(task => !stack.includes(task)).map(task => choices.get(task).bounds));
        const rows = stack.map(task => {
            const current = choices.get(task);
            return task.candidates.filter(c => c.side === current.side && c[across] === current[across]);
        });
        for (const first of rows[0]) {
            const aligned = rows.map(row => row.find(c => c[along] === first[along]));
            if (aligned.every(Boolean) && clearBoxes(aligned.map(c => c.bounds), fixed)) {
                stack.forEach((task, index) => choices.set(task, aligned[index]));
                break;
            }
        }
    }
}

function rectangle(annotation, graph, geometry) {
    const indices = [annotation.around].flat().map(id => graph.components.findIndex(part => part.id === id));
    const bodies = graph.components.map(geometry.bounds);
    const interior = union(indices.map(index => bodies[index]));
    const occupied = bodies.concat(graph.wires.map(wire => geometry.wireBounds(wire.points)));
    // A caption that fits between the enclosed components need not widen
    // the DUT into an adjacent source or load.
    const captions = indices.map(index => {
        const caption = graph.labels[index];
        const current = geometry.textBounds(caption.lines, ...caption.at);
        return {index, caption, current};
    });
    const reserved = captions.filter(item => inside(item.current, interior)).map(item => item.current);
    for (const {index, caption, current} of captions) {
        if (inside(current, interior)) continue;
        const choice = geometry.captionCandidates(caption.lines, bodies[index]).find(candidate =>
            inside(candidate.bounds, interior) && clearBoxes([candidate.bounds], occupied.concat(reserved)));
        if (choice) caption.at = [choice.x, choice.y];
        reserved.push(choice?.bounds ?? current);
    }
    const bounds = union([interior, ...reserved]);
    if (annotation.extendTo) {
        const horizontal = graph.wires.filter(wire => wire.node === annotation.extendTo.node &&
            wire.points[0][1] === wire.points.at(-1)[1]);
        if (!horizontal.length) drawingError(0, `node ${annotation.extendTo.node} has no bottom horizontal segment.`);
        bounds[3] = Math.max(bounds[3], ...horizontal.map(wire => wire.points[0][1]));
    }
    const padding = annotation.padding ?? 20;
    return {...annotation, bounds: bounds.map((value, axis) =>
        axis < 2 ? Math.floor((value - padding) / 10) * 10 : Math.ceil((value + padding) / 10) * 10)};
}

function arrowWire(annotation, graph, rectangles) {
    const [id, number] = annotation.toward.split('.');
    const part = graph.components.find(part => part.id === id);
    const terminal = part.ports.find(port => number ? port.port === Number(number) : port.node === annotation.node);
    const wires = graph.wires.filter(wire => wire.node === annotation.node && wire.boardTile.kind === 'wire');
    wires.sort((a, b) => Math.min(...a.points.map(point => Math.abs(point[0] - terminal.at[0]) + Math.abs(point[1] - terminal.at[1]))) -
        Math.min(...b.points.map(point => Math.abs(point[0] - terminal.at[0]) + Math.abs(point[1] - terminal.at[1]))));
    // Prefer a segment parallel to the requested label side. At a DUT
    // boundary, keep the wave arrows on the external side of the enclosure.
    const side = annotation.position;
    const horizontal = side === 'above' || side === 'below';
    const parallel = wires.filter(({points: [a, b]}) => !side || horizontal === (a[1] === b[1]));
    const outside = parallel.find(({points: [a, b]}) => !rectangles.some(({bounds: [x, y, right, bottom]}) => {
        const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        return cx > x && cx < right && cy > y && cy < bottom;
    }));
    const [start, finish] = (outside ?? parallel[0] ?? wires[0]).points;
    const vertical = start[0] === finish[0], axis = vertical ? 1 : 0;
    const center = start.map((value, index) => Math.round((value + finish[index]) / 20) * 10);
    const direction = Math.sign(terminal.at[axis] - center[axis]) || 1;
    return {center, vertical, direction, length: 20};
}

export function annotateSchematicInput(model, parsed, geometry) {
    const {graph} = model, rectangles = parsed.annotations.filter(item => item.type === 'rectangle')
        .map(item => rectangle(item, graph, geometry));
    const captions = graph.labels.slice(0, graph.components.length);
    const occupied = graph.components.map(geometry.bounds)
        .concat(graph.wires.map(wire => geometry.wireBounds(wire.points)), rectangleEdges(rectangles));
    const junctionNodes = new Set(graph.junctions.map(junction => junction.node));
    const nodeTasks = graph.nodes.map(node => {
        const axis = wireAxis(graph, node);
        return {role: 'node', family: '', axis, anchor: node.at, node,
            candidates: nodeCandidates(node.at, axis, node.id, junctionNodes.has(node.id))};
    }).sort((a, b) => compareDrawingPosition(a.anchor, b.anchor));
    const numbers = chooseAligned(nodeTasks, occupied, geometry);
    const numberBounds = nodeTasks.map(task => {
        const choice = numbers.get(task);
        task.node.numberAt = [choice.x, choice.y];
        return choice.bounds;
    });
    occupied.push(...numberBounds);
    const fixedPortSides = new Set(parsed.annotations.filter(item => item.type === 'port' && item.side)
        .map(item => item.number));
    const portTasks = graph.externalPorts.map((port, index) => {
        const label = graph.labels[graph.components.length + index];
        return {label, candidates: port.side ?
            portCaptionCandidates(label.text, port.at, port.side, fixedPortSides.has(port.port)) :
            annotationCandidates(label.text, port.at, undefined, geometry)};
    });
    const portChoices = geometry.choose(portTasks, occupied);
    portChoices.forEach((choice, index) => { portTasks[index].label.at = [choice.x, choice.y]; });
    occupied.push(...portChoices.map(choice => choice.bounds));
    const occurrences = new Map();
    const tasks = parsed.annotations.filter(item => ['label', 'arrow'].includes(item.type)).map(annotation => {
        const arrow = annotation.type === 'arrow' ? arrowWire(annotation, graph, rectangles) : null;
        const at = arrow?.center || graph.nodes.find(node => node.id === annotation.node).at;
        const position = annotation.position;
        const key = JSON.stringify([annotation.type, annotation.node, position]);
        const row = occurrences.get(key) || 0;
        occurrences.set(key, row + 1);
        const axis = position === 'left' || position === 'right' || (!position && arrow?.vertical) ? 0 : 1;
        return {annotation, arrow, role: annotation.type, axis, anchor: at,
            family: `${row}:${position || 'auto'}:${arrow?.vertical || false}`,
            candidates: annotationCandidates(annotation.label, at, position, geometry, arrow)};
    });
    const choices = chooseAligned(tasks, occupied, geometry);
    alignArrowStacks(tasks, choices, occupied);
    const annotations = rectangles.concat(tasks.map(task => {
        const choice = choices.get(task), at = [choice.x, choice.y];
        if (!task.arrow) return {...task.annotation, at, bounds: choice.bounds};
        const {vertical, direction, length} = task.arrow, vector = vertical ? [0, direction] : [direction, 0];
        return {...task.annotation, bounds: choice.bounds, labelAt: arrowLabelAt(at, choice.side, task.annotation.label),
            start: at.map((value, axis) => value - vector[axis] * length / 2),
            end: at.map((value, axis) => value + vector[axis] * length / 2)};
    }));
    // Wire annotations have fixed directions. Move flexible captions around them.
    occupied.push(...tasks.map(task => choices.get(task).bounds));
    const captionTasks = captions.map((caption, index) => {
        const [x, y] = caption.at;
        const part = graph.components[index], enclosure = rectangles.find(item => [item.around].flat().includes(part.id));
        const bounds = geometry.bounds(part);
        const candidates = [{x, y, cost: 0, bounds: geometry.textBounds(caption.lines, x, y)},
            ...geometry.captionCandidates(caption.lines, bounds)];
        if (enclosure) candidates.sort((a, b) => Number(!inside(a.bounds, enclosure.bounds)) -
            Number(!inside(b.bounds, enclosure.bounds)));
        return {caption, bounds, enclosure, allowDistant: true, candidates};
    }).sort((a, b) => compareDrawingPosition(a.bounds, b.bounds));
    const captionChoices = geometry.space(captionTasks, occupied, CAPTION_LINE_HEIGHT);
    captionChoices.forEach((choice, index) => { captionTasks[index].caption.at = [choice.x, choice.y]; });
    graph.annotations = annotations;
    const extra = annotations.map(item => item.bounds)
        .concat(graph.labels.map(label => geometry.textBounds(label.lines ?? label.text, ...label.at)),
            graph.nodes.map(node => nodeLabelBounds(node.id, ...node.numberAt)))
        .map(box => [box[0] - 40, box[1] - 40, box[2] + 40, box[3] + 40]);
    const [x, y, width, height] = graph.viewBox;
    const extent = union([[x, y, x + width, y + height], ...extra]);
    const left = Math.floor(extent[0] / 10) * 10, top = Math.floor(extent[1] / 10) * 10;
    graph.viewBox = [left, top, Math.ceil(extent[2] / 10) * 10 - left, Math.ceil(extent[3] / 10) * 10 - top];
    return model;
}

export function renderSchematicInputAnnotations(annotations, escapeXml) {
    return (annotations || []).map((item, index) => {
        let content;
        if (item.type === 'rectangle') {
            const [x, y, right, bottom] = item.bounds;
            const dash = item.style === 'dotted' ? ' stroke-dasharray="1 7" stroke-linecap="round"' :
                item.style === 'dashed' ? ' stroke-dasharray="8 6"' : '';
            content = `<rect x="${x}" y="${y}" width="${right - x}" height="${bottom - y}" fill="none" stroke="#202020" stroke-width="2"${dash}/>`;
        } else if (item.type === 'arrow') {
            const [x, y] = item.end, dx = Math.sign(x - item.start[0]), dy = Math.sign(y - item.start[1]);
            content = `<path d="M${item.start[0]} ${item.start[1]} L${x} ${y} M${x - dx * 8 - dy * 5} ${y - dy * 8 + dx * 5} L${x} ${y} L${x - dx * 8 + dy * 5} ${y - dy * 8 - dx * 5}" fill="none" stroke="#202020" stroke-width="2"/>` +
                `<text x="${item.labelAt[0]}" y="${item.labelAt[1]}" text-anchor="middle">${escapeXml(item.label)}</text>`;
        } else content = `<text x="${item.at[0]}" y="${item.at[1]}" text-anchor="middle">${escapeXml(item.label)}</text>`;
        return `<g id="annotation-${index + 1}" data-annotation="${item.type}">${content}</g>`;
    }).join('');
}
