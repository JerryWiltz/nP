// Modified: 2026-12-21
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import * as nP from '../src/index';
import {schematicGraph as graph, schematicSvg} from '../src/np-chart/src/schematic';

nP.global.fList = [2e9];
const r = nP.R(75);
const pair = {pair: ['R1, R(75 ohm) 1 2', 'R2, R(75 ohm) 2 3']};
const rows = {pair: [['R1', r, 1, 2], ['R2', r, 2, 3]]};
const turn = ['pair', 'R1.1', 'R2.2', 45, 'rotate'];
const terminal = (drawing, id, number) => drawing.components.find(p => p.id === id).ports[number - 1].at;

test('group operations share coordinates across paths and nodal and leave RF unchanged', () => {
    const ops = [['out', 1, 4], turn, ['pair', 100, -40, 'move']];
    const input = {paths: [pair, 'R3, R(75 ohm) 3 4', ...ops]};
    const network = nP.nodal(rows, ['R3', r, 3, 4], ...ops);
    assert.deepEqual(network.spars, nP.nodal(rows, ['R3', r, 3, 4], ops[0]).spars);
    const drawing = graph(network);
    assert.deepEqual(drawing.wires, graph(input).wires);
    assert.deepEqual(terminal(drawing, 'R1', 1), [100, -40]);
    assert.deepEqual(terminal(drawing, 'R3', 1), [310, -210]);
    assert.deepEqual(drawing.wires.find(w => w.gridExtension).points[1], [270, -210]);
    assert.match(schematicSvg(input, {showBox: true}), /data-box-kind="component" transform="rotate/);
});

test('align groups by center and align a symbol with a group', () => {
    const a = graph({paths: [pair, {other: ['R3, R 4 5']}, ['out', 1, 3, 4, 5], ['pair', 'other', 'alignX']]});
    assert.equal(terminal(a, 'R3', 1)[0] + 50, terminal(a, 'R1', 1)[0] + 120);
    const b = graph(nP.nodal(rows, ['R3', r, 3, 4], ['out', 1, 4], ['pair', 'R3', 'alignY']));
    assert.equal(terminal(b, 'R3', 1)[1], terminal(b, 'R1', 1)[1]);
});

test('a coupled section turns with its grounds and can be aimed in any cardinal direction', () => {
    const group = {filter: ['CL1, Tclin 1 0 2 0, CL1.2 right corner up G1.1, CL1.4 left corner down G1.1',
        'G1, Ground 0']};
    const draw = op => graph({paths: [group, ['out', 1, 2], ['filter', ...op]]});
    const mirrored = draw(['horizontal', 'mirror']);
    assert.ok(terminal(mirrored, 'CL1', 3)[1] < terminal(mirrored, 'CL1', 1)[1]);
    for (const [direction, axis, sign] of [[0, 0, 1], [270, 1, 1], [180, 0, -1], [90, 1, -1]]) {
        const drawing = draw(['CL1.1', 'CL1.3', direction, 'rotate']);
        const start = terminal(drawing, 'CL1', 1), end = terminal(drawing, 'CL1', 3);
        assert.equal(start[1 - axis], end[1 - axis]);
        assert.ok(sign * (end[axis] - start[axis]) > 0);
        assert.equal(drawing.components.filter(c => c.symbol === 'ground').length, 2);
        for (const part of drawing.components) for (const port of part.ports) {
            assert.ok(drawing.wires.some(w => w.node === port.node &&
                w.points.some(p => p.every((v, i) => v === port.at[i]))));
        }
    }
});

test('a divider keeps its two junctions and extends each output to its own grid line', () => {
    const splitter = {divider: [
        'T1, Tee 1 10 11, T1.2 up corner right TL1.1, T1.3 down corner right TL2.1',
        'TL1, Tlin 10 2, TL1.2 right port 2', 'TL2, Tlin 11 3, TL2.2 right port 3',
        'R1, R 2 3, junction 2 down R1.1, junction 3 up R1.2'
    ]};
    const drawing = graph({paths: [splitter, ['out', 1, 2, 3], ['T1', 'R1', 'alignY'],
        ['divider', 'TL1.1', 'TL1.2', 45, 'rotate']]});
    assert.deepEqual(drawing.junctions.map(j => j.node).sort(), [2, 3]);
    const leads = drawing.wires.filter(w => w.gridExtension);
    assert.deepEqual(leads.map(w => w.node).sort(), [1, 2, 3]);
    for (const {node, points: [start, end]} of leads) {
        const rise = (start[1] - end[1]) * (node === 1 ? -1 : 1);
        assert.ok(rise > 0 && rise < 10);
        assert.ok(end[1] % 10 === 0);
        assert.ok(Math.abs(end[0] - start[0] + end[1] - start[1]) < 1e-7);
    }
});

test('vertical connections snap to the next column and bad group instructions fail clearly', () => {
    const drawing = graph({paths: [pair, 'R3, R 3 4, R3.1 down R2.2', ['out', 1, 4], turn]});
    assert.equal(terminal(drawing, 'R3', 1)[0], 170);
    assert.equal(drawing.wires.find(w => w.gridExtension).points[1][0], 170);
    const check = op => graph({paths: [pair, ['out', 1, 3], op]});
    assert.throws(() => check(['pair', 'R5.1', 'R2.2', 45, 'rotate']), /terminal in group/);
    assert.throws(() => check(['pair', 'R1.1', 'R1.1', 180, 'rotate']), /distinct/);
    assert.throws(() => check(['pair', 'diagonal', 'mirror']), /horizontal or vertical/);
    assert.throws(() => check(['pair', 'R1.1', 'R2.2', Infinity, 'rotate']), /angle/);
});

test('a crossing inside a rotated group keeps its overpass and gap', () => {
    const input = {paths: [{bridge: [
        'X1, Tee4 1 2 3 4, X1.2 up corner right R1.1',
        'R1, R 2 5, R1.2 right corner down corner right R2.1',
        'R2, R 5 4, R2.2 right corner down corner left corner up X1.4',
        'R3, R 3 6'
    ]}, ['out', 1, 6], [5, 3, 'cross'], ['R2.1', 'R3.1', 'alignX'],
    ['X1.4', 'R2.1', 'alignY'], ['bridge', 'R1.1', 'R1.2', -30, 'rotate']]};
    assert.equal(graph(input).crossovers[0].overNode, 3);
    assert.match(schematicSvg(input), /<g transform="rotate\([^"]+\)"><rect/);
});

test('aligned groups size their arms for two mirrored filters sharing one electrical ground', () => {
    const html = readFileSync(new URL('../examples/groupTransforms.html', import.meta.url), 'utf8');
    let rows;
    runInNewContext(html.split('<script>')[1].split('</script>')[0], {
        nP: {...nP, global: {...nP.global}, nodal(...args) { return args; },
            schematic(input, options) { if (options.mount === '#parallel') rows = input; }}
    });
    const network = nP.nodal(...rows);
    const plain = nP.nodal(...rows.slice(0, 4).flatMap(group => Object.values(group)[0]), rows[4], rows[5]);
    const drawing = graph(network);
    const symbols = {T: 'Tee', TL: 'Tlin', CL: 'Tclin', R: 'R'};
    const paths = rows.slice(0, 4).map(group => {
        const [name, parts] = Object.entries(group)[0];
        return {[name]: parts.map(([id, , ...fields]) => {
            const symbol = symbols[id.replace(/\d+$/, '')];
            const nodes = fields.filter(value => typeof value === 'number');
            return [id, symbol + ' ' + nodes.join(' '), ...fields.slice(nodes.length)].join(', ');
        })};
    });
    const illustration = graph({paths: [...paths, 'G1, Ground 0', ...rows.slice(5)]});
    assert.deepEqual(illustration.wires, drawing.wires);
    assert.deepEqual(network.spars, plain.spars);
    assert.ok(network.out('s21mag').slice(1).every(row => Number.isFinite(row[1])));
    // Equivalent alignment and orientation instructions must not change
    // spacing or force a dashed detour between already parallel arms.
    const explicit = rows.slice();
    explicit.splice(explicit.findIndex(row => row.at?.(-1) === 'rotate'), 0, ['upper', 'lower', 'alignX']);
    for (const variant of [explicit, [...rows, ['divider', 'TL1.1', 'TL1.2', 0, 'rotate']],
        [...rows, ['combiner', 'horizontal', 'mirror'], ['combiner', 'horizontal', 'mirror']]]) {
        const layout = graph(nP.nodal(...variant));
        assert.deepEqual(layout.wires, drawing.wires);
    }
    const renamed = rows.slice(0, 4).reverse().map(group => {
        const [name, parts] = Object.entries(group)[0];
        return {[name]: parts.slice().reverse().map(row => row.map(value =>
            typeof value === 'number' && value > 2 ? 'n' + value :
                typeof value === 'string' ? value.replace(/junction (\d+)/, 'junction n$1') : value))};
    });
    const variant = nP.nodal(...renamed, ...rows.slice(4));
    const wide = graph(variant, {boxClearance: 80});
    const span = g => Math.abs(terminal(g, 'CL4', 1)[1] - terminal(g, 'CL1', 1)[1]);
    assert.ok(span(wide) > span(drawing));
    for (const g of [drawing, graph(variant), wide]) {
        assert.equal(g.unresolvedRoutes, undefined);
        assert.equal(g.wires.some(w => w.provisional), false);
        assert.equal(g.groups.length, 4);
        assert.equal(g.junctions.length, 4);
        const [left, right] = g.externalPorts;
        assert.ok(left.at[0] < right.at[0]);
        assert.equal(left.at[1], right.at[1]);
        assert.equal(terminal(g, 'CL1', 1)[0], terminal(g, 'CL4', 1)[0]);
        assert.equal(terminal(g, 'CL1', 1)[1] + terminal(g, 'CL4', 1)[1], 2 * left.at[1]);
        const seen = new Set();
        for (const name of ['upper', 'lower']) {
            const group = g.groups.find(item => item.name === name);
            const grounds = g.components.filter(p => group.components.includes(p.id) && p.symbol === 'ground');
            assert.equal(grounds.length, 6);
            for (const part of grounds) {
                const [pin] = part.ports;
                assert.equal(pin.node, 0);
                assert.ok(group.internalWires.some(i => g.wires[i].points.some(at => at.every((v, j) => v === pin.at[j]))));
            }
            for (const i of group.internalWires) {
                assert.ok(!seen.has(i));
                seen.add(i);
            }
        }
        for (const wire of g.wires.filter(w => !w.assembly)) {
            assert.equal(wire.points[0][1], wire.points[1][1]);
            assert.ok(wire.boardTile.length >= 40);
        }
    }
});

test('nested paths and nodal rows compose inside out, preserving each electrical placement once', () => {
    const outer = {outer: [{middle: [rows, ['R3', r, 3, 4]]}, ['R4', r, 4, 5]]};
    const paths = {outer: [{middle: [pair, 'R3, R(75 ohm) 3 4']}, 'R4, R(75 ohm) 4 5']};
    const out = ['out', 1, 6];
    const tail = ['R5', r, 5, 6];
    const ops = [['outer', 'R4.1', 'R4.2', -90, 'rotate'], ['middle', 'horizontal', 'mirror'], turn];
    const network = nP.nodal(outer, tail, out, ...ops);
    const flat = nP.nodal(...rows.pair, ['R3', r, 3, 4], ['R4', r, 4, 5], tail, out);
    assert.deepEqual(network.spars, flat.spars);
    assert.equal(network._dcModel.definition.components.length, 5);
    assert.deepEqual(network._dcModel.definition.groups, [
        {name: 'outer', components: [0, 1, 2, 3]}, {name: 'middle', parent: 0, components: [0, 1, 2]},
        {name: 'pair', parent: 1, components: [0, 1]}
    ]);
    const drawing = graph(network);
    assert.deepEqual(graph(nP.nodal(outer, tail, out)).wires, graph(flat).wires);
    const illustration = graph({paths: [paths, 'R5, R(75 ohm) 5 6', out, ...ops.slice().reverse()]});
    assert.deepEqual(drawing.wires, illustration.wires);
    assert.equal(drawing.unresolvedRoutes, undefined);
    assert.deepEqual(drawing.groups.map(g => g.parent), [undefined, 0, 1]);
    assert.deepEqual(drawing.groups.map(g => g.internalNodes), [[2, 3, 4], [2, 3], [2]]);
    assert.deepEqual(drawing.groups[0].externalTerminals, ['R1.1', 'R4.2']);
    assert.equal(drawing.components.find(p => p.id === 'R2').rotation, 135);
    assert.equal(drawing.components.find(p => p.id === 'R4').rotation, 90);
    assert.ok(drawing.groups[2].internalWires.every(i => drawing.groups[0].internalWires.includes(i)));
    const moved = graph(nP.nodal(outer, tail, out, ...ops, ['outer', 100, -40, 'move']));
    for (const id of drawing.groups[0].components) {
        const [x, y] = terminal(drawing, id, 1);
        const [u, v] = terminal(moved, id, 1);
        assert.ok(Math.abs(u - x - 100) < 1e-7 && Math.abs(v - y + 40) < 1e-7);
    }
});

test('nested gallery example rotates all sections, taps and return symbols with the parent', () => {
    const html = readFileSync(new URL('../examples/groupTransforms.html', import.meta.url), 'utf8');
    const drawings = new Map();
    runInNewContext(html.split('<script>')[1].split('</script>')[0], {
        nP: {...nP, global: {...nP.global}, schematic(network, {mount}) {
            if (mount === '#parallel' || mount === '#nested') drawings.set(mount, graph(network));
        }}
    });
    const before = drawings.get('#parallel'), after = drawings.get('#nested');
    assert.equal(after.groups.length, 5);
    assert.ok(after.groups.slice(1).every(group => group.parent === 0));
    assert.equal(after.components.length, before.components.length + 2);
    assert.equal(after.wires.some(w => w.provisional), false);
    assert.equal(after.unresolvedRoutes, undefined);
    const angle = -20 * Math.PI / 180;
    const [x, y] = terminal(before, 'T1', 1), [u, v] = terminal(after, 'T1', 1);
    const check = ([a, b], [c, d]) => {
        assert.ok(Math.abs(c - u - (a - x) * Math.cos(angle) + (b - y) * Math.sin(angle)) < 1e-7);
        assert.ok(Math.abs(d - v - (a - x) * Math.sin(angle) - (b - y) * Math.cos(angle)) < 1e-7);
    };
    for (const part of before.components) for (const pin of part.ports) {
        check(pin.at, terminal(after, part.id, pin.port));
    }
    assert.equal(after.junctions.length, 4);
    for (const tap of before.junctions) check(tap.at, after.junctions.find(j => j.node === tap.node).at);
    for (const id of ['R3', 'R4']) assert.equal(terminal(after, id, 1)[1], terminal(after, id, 2)[1]);
});

test('nested groups reject recursion, invalid rows and ambiguous operations', () => {
    const cycle = {loop: []};
    cycle.loop.push(cycle);
    const out = ['out', 1, 3];
    assert.throws(() => nP.nodal(cycle, out), /itself/);
    assert.throws(() => graph({paths: [cycle, out]}), /itself/);
    assert.throws(() => nP.nodal({outer: [{inside: [out]}]}, out), /component/);
    assert.throws(() => graph({paths: [{outer: [{inside: [out]}]}, out]}), /path string/);
    assert.throws(() => nP.nodal({pair: [rows]}, out, turn), /unique group/);
    assert.throws(() => graph({paths: [{pair: [pair]}, out, turn]}), /unique group/);
});

test('a quarter-turned group keeps room for two inward-facing branches and their port leads', () => {
    const paths = [
        {fork: [
            'T1, Tee 1 2 3, T1.2 up corner right R1.1, T1.3 down corner right R2.1',
            'R1, R 2 4, R1.2 down A1.1',
            'R2, R 3 5, R2.2 down B1.1'
        ]},
        {first: ['A1, R 4 6', 'A2, R 6 7']},
        {second: ['B1, R 5 8', 'B2, R 8 9']},
        ['out', 1, 7, 9],
        ['fork', 'R1.1', 'R1.2', -90, 'rotate'],
        ['first', 'A1.1', 'A2.2', -135, 'rotate'],
        ['second', 'B1.1', 'B2.2', -45, 'rotate']
    ];
    for (const boxClearance of [0, 40, 80, 120]) {
        const g = graph({paths}, {boxClearance});
        assert.equal(g.unresolvedRoutes, undefined);
        assert.ok(!g.wires.some(w => w.provisional));
        const [input, right, left] = g.externalPorts;
        assert.equal(right.at[1], left.at[1]);
        assert.ok(right.at[0] - left.at[0] >= 2 * g.board.grid);
        assert.equal(right.at[0] + left.at[0], 2 * input.at[0]);
        assert.equal(terminal(g, 'A1', 1)[0], terminal(g, 'R1', 2)[0]);
        assert.equal(terminal(g, 'B1', 1)[0], terminal(g, 'R2', 2)[0]);
        assert.ok(terminal(g, 'A2', 2)[0] - terminal(g, 'B2', 2)[0] >= boxClearance);
    }
});

test('paths and nodal aim a diagonal at each five-degree bearing', () => {
    const cl = nP.Tclin();
    const out = ['out', 1, 2, 3, 4];
    const paths = {filter: ['CL1, Tclin 1 2 3 4']};
    const network = {filter: [['CL1', cl, 1, 2, 3, 4]]};
    for (let degrees = -45; degrees <= 360; degrees += 5) {
        const op = ['filter', 'CL1.1', 'CL1.3', degrees, 'rotate'];
        const drawing = graph({paths: [paths, out, op]});
        const other = graph(nP.nodal(network, out, op));
        const [x, y] = terminal(drawing, 'CL1', 1);
        const [u, v] = terminal(drawing, 'CL1', 3);
        const radians = degrees * Math.PI / 180;
        const length = Math.hypot(120, 40);
        assert.ok(Math.abs(u - x - length * Math.cos(radians)) < 1e-7);
        assert.ok(Math.abs(v - y + length * Math.sin(radians)) < 1e-7);
        for (const wire of drawing.wires.filter(w => w.gridExtension)) {
            const [a, b] = wire.points;
            assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) <= 40 + 1e-8);
            assert.ok(b.some(value => value % 10 === 0));
        }
        for (let pin = 1; pin <= 4; pin++) {
            assert.deepEqual(terminal(drawing, 'CL1', pin), terminal(other, 'CL1', pin));
        }
    }
});

test('both inputs reject invalid angles and retired rotation rows', () => {
    const out = ['out', 1, 3];
    for (const check of [op => graph({paths: [pair, out, op]}), op => nP.nodal(rows, out, op)]) {
        const rotate = value => check(['pair', 'R1.1', 'R2.2', value, 'rotate']);
        assert.throws(() => rotate(47), /multiple of 5 degrees.*47.*45 and 50/);
        assert.throws(() => rotate(-47), /-50 and -45/);
        assert.throws(() => rotate(0.001), /0 and 5/);
        assert.throws(() => rotate('right'), /numeric angle/);
        assert.throws(() => check(['pair', 'R1.1', 45, 'rotate']), /target terminal/);
    }
});

test('shallow filter exits reach the grid within 40 units without changing the bearing', () => {
    const html = readFileSync(new URL('../examples/groupTransforms.html', import.meta.url), 'utf8');
    let rows;
    runInNewContext(html.split('<script>')[1].split('</script>')[0], {
        nP: {...nP, global: {...nP.global}, nodal(...args) { return args; },
            schematic(input, {mount}) { if (mount === '#straight') rows = input; }}
    });
    for (const degrees of [75, 165, 255, 345]) {
        const op = ['filter', 'CL1.1', 'CL3.3', degrees, 'rotate'];
        const drawing = graph(nP.nodal(...rows.slice(0, -1), op));
        const [x, y] = terminal(drawing, 'CL1', 1);
        const [u, v] = terminal(drawing, 'CL3', 3);
        const radians = degrees * Math.PI / 180;
        assert.ok(Math.abs(u - x - Math.hypot(440, 120) * Math.cos(radians)) < 1e-7);
        assert.ok(Math.abs(v - y + Math.hypot(440, 120) * Math.sin(radians)) < 1e-7);
        const extension = drawing.wires.find(w => w.gridExtension && w.node === 4);
        const [a, b] = extension.points;
        assert.deepEqual(a, [u, v]);
        assert.ok(Math.abs(Math.hypot(b[0] - u, b[1] - v) - 40) < 1e-8);
        assert.ok(drawing.wires.some(w => w.node === 4 && !w.gridExtension &&
            w.points.some(p => p[0] === b[0] && p[1] === b[1])));
    }
});

test('tapped outputs infer one continuous exit each through a full turn', () => {
    const html = readFileSync(new URL('../examples/groupTransforms.html', import.meta.url), 'utf8');
    let args;
    runInNewContext(html.split('<script>')[1].split('</script>')[0], {
        nP: {...nP, global: {...nP.global}, nodal(...rows) { return rows; },
            schematic(input, {mount}) { if (mount === '#divider') args = input; }}
    });
    const fixed = args.slice(0, -1);
    const base = nP.nodal(...fixed);
    const turn = degrees => ['splitter', 'TL1.1', 'TL1.2', degrees, 'rotate'];
    for (let degrees = 0; degrees < 360; degrees += 5) {
        const network = nP.nodal(...fixed, turn(degrees));
        assert.deepEqual(network.spars, base.spars);
        const g = graph(network);
        assert.equal(g.unresolvedRoutes, undefined);
        assert.ok(!g.wires.some(w => w.provisional));
        assert.deepEqual(g.junctions.map(j => j.node).sort(), [2, 3]);
        for (const wire of g.wires.filter(w => w.gridExtension)) {
            const [a, b] = wire.points;
            assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) <= 40 + 1e-8);
            assert.ok(g.wires.some(other => other.node === wire.node && !other.gridExtension &&
                other.points.some(p => p[0] === b[0] && p[1] === b[1])));
        }
        const sides = g.externalPorts.map(p => p.side);
        if ([0, 45, 60, 75].includes(degrees)) assert.deepEqual(sides, ['left', 'right', 'right']);
        if ([85, 90].includes(degrees)) assert.deepEqual(sides, ['bottom', 'top', 'top']);
    }
    const paths = [{splitter: [
        'Z, R(100 ohm) a b, junction a down Z.1, junction b up Z.2',
        'B, Tlin y b', 'A, Tlin x a', 'T, Tee in x y, T.2 up corner right A.1, T.3 down corner right B.1'
    ]}, 'D, R b lower', 'C, R a upper', ['out', 'in', 'upper', 'lower'], ['T', 'Z', 'alignY'],
    ['splitter', 'A.1', 'A.2', 60, 'rotate']];
    const g = graph({paths}, {boxClearance: 80});
    assert.equal(g.unresolvedRoutes, undefined);
    assert.deepEqual(g.externalPorts.map(p => p.side), ['left', 'right', 'right']);
    assert.deepEqual(g.junctions.map(j => j.node).sort(), ['a', 'b']);
});
