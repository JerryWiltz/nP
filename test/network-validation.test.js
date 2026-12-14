// Modified: 2026-12-13
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {solveConnection} from '../src/np-nport/src/intermod';

function context(referenceImpedance = 50, frequencies = [1e9]) {
    const settings = nP.global();
    settings.Ro = referenceImpedance;
    settings.fList = frequencies;
    return settings;
}

function forbidDcAccess(part) {
    Object.defineProperty(part, '_dcModel', {get() { throw new Error('DC model accessed before validation'); }});
    return part;
}

test('all public composition paths reject different construction reference impedances', () => {
    const saved = nP.global();
    try {
        context(50);
        const first = nP.R(50);
        context(75);
        const second = nP.R(50);
        for (const connect of [() => first.cas(second), () => nP.cascade(first, second),
            () => nP.nodal([first, 1, 2], [second, 2, 3], ['out', 1, 3]),
            () => nP.nodal({series: [[second, 'b', 'c'], [first, 'a', 'b']]}, ['out', 'a', 'c'])]) {
            assert.throws(connect, /same reference impedance Ro/);
        }
    } finally { nP.global(saved); }
});

test('composition uses compatible captured contexts rather than the currently selected global', () => {
    const saved = nP.global();
    try {
        context(50, [1e9, 2e9]);
        const first = nP.R(50);
        context(50, [1e9, 2e9]);
        const second = nP.R(50), before = structuredClone([first.spars, second.spars]);
        context(75, [3e9]);
        const results = [first.cas(second), nP.cascade(first, second),
            nP.nodal([first, 1, 2], [second, 2, 3], ['out', 1, 3])];
        for (const network of results) {
            assert.equal(network.global.Ro, 50);
            assert.deepEqual(network.spars.map(row => row[0]), [1e9, 2e9]);
            for (const row of network.spars) assert.ok(Math.abs(row[3].x - 0.5) < 1e-12);
        }
        assert.deepEqual(structuredClone([first.spars, second.spars]), before);
        assert.deepEqual(results[0].noise, results[1].noise);
    } finally { nP.global(saved); }
});

test('all cascade arguments and nodal compatibility are checked before DC inspection', () => {
    const saved = nP.global();
    try {
        context();
        const first = forbidDcAccess(nP.R()), second = nP.R();
        context(75);
        const mismatched = nP.R();
        assert.throws(() => first.cas(mismatched), /same reference impedance Ro/);
        assert.throws(() => nP.cascade(first, second, mismatched), /same reference impedance Ro/);
        assert.throws(() => nP.nodal([first, 1, 2], [mismatched, 2, 3], ['out', 1, 3]), /same reference impedance Ro/);
        context(50, [2e9]);
        const otherFrequency = nP.R();
        assert.throws(() => first.cas(otherFrequency), /matching frequency rows/);
        assert.throws(() => nP.cascade(first, second, otherFrequency), /matching frequency rows/);
        assert.throws(() => nP.nodal([first, 1, 2], [otherFrequency, 2, 3], ['out', 1, 3]), /matching frequency rows/);
    } finally { nP.global(saved); }
});

test('nodal rejects dangling and duplicate output labels', () => {
    const saved = nP.global();
    try {
        context();
        const r = nP.R(50);
        const cases = [
            [[r, 1, 2], ['out', 1, 9]],
            [[r, 1, 2], ['out', 1, 2, 3, 3]],
            [[r, 1, 2], [r, 2, 3], ['out', 1, 2, 2, 3]],
            [[r, 1, '1'], ['out', 1, 2]]
        ];
        for (const rows of cases) assert.throws(() => nP.nodal(...rows), /nodal\(\).*label/);
        assert.throws(() => nP.nodal([r, 1, NaN], ['out', 1, NaN]), /finite numbers/);
    } finally { nP.global(saved); }
});

test('a dangling node is rejected before DC inspection and independent of row order', () => {
    const saved = nP.global();
    try {
        context();
        const r = forbidDcAccess(nP.R(50));
        const rows = [[r, 1, 2], [r, 2, 3]];
        for (const ordered of [rows, rows.slice().reverse()]) {
            assert.throws(() => nP.nodal(...ordered, ['out', 1, 3, 9]), /label 9 appears once/);
        }
    } finally { nP.global(saved); }
});

test('shared nodes match explicit tees across the complex RF and noise matrices', () => {
    const saved = nP.global();
    try {
        context(75, [1e9, 2e9, 3e9]);
        for (const [index, tee] of [nP.Tee, nP.Tee4, nP.Tee5].entries()) {
            const parts = Array.from({length: index + 2}, (_, arm) => arm === 0 ? nP.R(20) : nP.Tlin(50, arm * 0.012));
            const nodes = parts.map((_, arm) => arm + 1);
            const exposed = ['out', ...nodes, 'junction'];
            const rows = parts.map((part, arm) => [part, nodes[arm], 'junction']);
            const implicit = nP.nodal([{branches: rows}, exposed]);
            const explicit = nP.nodal(...parts.map((part, arm) => [part, nodes[arm], `leg${arm}`]),
                [tee(), ...parts.map((_, arm) => `leg${arm}`), 'junction'], exposed);
            const reordered = nP.nodal(...rows.slice().reverse(), exposed);
            for (const actual of [implicit, reordered]) {
                for (const [row, entries] of actual.spars.entries()) {
                    assert.equal(entries[0], explicit.spars[row][0]);
                    entries.slice(1).forEach((value, column) => assert.ok(value.sub(explicit.spars[row][column + 1]).mag() < 1e-12));
                    actual.noise[row].C.forEach((entries, i) => entries.forEach((value, j) =>
                        assert.ok(value.sub(explicit.noise[row].C[i][j]).mag() < 1e-32)));
                }
            }
            assert.equal(implicit._schematic.components.length, parts.length);
            assert.deepEqual(implicit._schematic.externalNodes, exposed.slice(1));
            assert.deepEqual(rows.map(row => row[2]), parts.map(() => 'junction'));
        }
    } finally { nP.global(saved); }
});

test('a six-way shared node follows the ideal junction matrix', () => {
    const saved = nP.global();
    try {
        context(50, [1e9, 3e9]);
        const thru = nP.Thru();
        const ports = [1, 2, 3, 4, 5, 6];
        const rows = ports.map(port => [thru, port, 'star']);
        const network = nP.nodal(...rows, ['out', ...ports]);
        for (const row of network.spars) {
            assert.equal(row.length, 37);
            row.slice(1).forEach((value, index) => {
                assert.ok(Math.abs(value.getR() - (index % 7 === 0 ? -2 / 3 : 1 / 3)) < 1e-12);
                assert.ok(Math.abs(value.getI()) < 1e-12);
            });
        }
    } finally { nP.global(saved); }
});

test('shared DC nodes retain their labels and sum branch currents', () => {
    const saved = nP.global();
    try {
        context();
        const r1 = nP.R(100), r2 = nP.R(200), ground = nP.Short();
        const options = {analysis: {dc: {port: 1, voltage: 12}}};
        const network = nP.nodal([r1, 'input', 'return'], [r2, 'input', 'return'],
            [ground, 'return'], ['out', 'input'], options);
        const explicit = nP.nodal([nP.Tee(), 'input', 1, 2], [r1, 1, 3], [r2, 2, 4],
            [nP.Tee(), 'return', 3, 4], [ground, 'return'], ['out', 'input'], options);
        assert.deepEqual(network.analysis.dc.ports, explicit.analysis.dc.ports);
        const [{node, voltage, current}] = network.analysis.dc.ports;
        assert.equal(node, 'input');
        assert.equal(voltage, 12);
        assert.ok(Math.abs(current - 0.18) < 1e-12);
        for (const [part, expected] of [[r1, 0.12], [r2, 0.06]]) {
            const [, voltage, current] = network.out('v12', 'i1', {component: part})[1];
            assert.equal(voltage, 12);
            assert.ok(Math.abs(current - expected) < 1e-12);
        }
    } finally { nP.global(saved); }
});

test('explicit junctions, reused objects, mixed label types and groups remain valid', () => {
    const saved = nP.global();
    try {
        context();
        const r = nP.R(50), tee = nP.Tee();
        const rows = [[tee, 'input', 1, '1'], [r, 1, 'left'], [r, '1', 'right']];
        const output = ['out', 'input', 'left', 'right'];
        const flat = nP.nodal(...rows, output), grouped = nP.nodal({junction: [rows[0]]}, {branches: rows.slice(1)}, output);
        const reversed = nP.nodal(...rows.slice().reverse(), output);
        assert.deepEqual(grouped.spars, flat.spars);
        assert.deepEqual(grouped.noise, flat.noise);
        for (let col = 1; col < flat.spars[0].length; col++) {
            assert.ok(flat.spars[0][col].sub(reversed.spars[0][col]).mag() < 1e-12);
        }
        assert.deepEqual(rows.map(row => row.slice(1)), [['input', 1, '1'], [1, 'left'], ['1', 'right']]);
        assert.deepEqual(output, ['out', 'input', 'left', 'right']);
    } finally { nP.global(saved); }
});

test('a link within one three-port preserves the open input in RF, noise and intermodulation', () => {
    const saved = nP.global();
    try {
        context(50, [1e9, 2e9]);
        for (const resistance of [25, 50, 75]) {
            const r = nP.R(resistance);
            const star = nP.nodal([r, 1, 4], [r, 2, 4], [r, 3, 4], ['out', 1, 2, 3]);
            const linked = nP.nodal([star, 'in', 'loop', 'loop'], ['out', 'in']);
            const through = nP.R(0);
            const equivalent = nP.nodal([star, 1, 2, 3], [through, 2, 3], ['out', 1]);
            for (const [i, [frequency, reflection]] of linked.spars.entries()) {
                assert.ok(Math.abs(reflection.x - 1) < 1e-12);
                assert.ok(reflection.sub(equivalent.spars[i][1]).mag() < 1e-12);
                assert.ok(linked.noise[i].C[0][0].mag() < 1e-32);
                const input = nP.complex(0.3, -0.4);
                const waves = solveConnection(linked._intermod, frequency, [input]);
                assert.ok(waves.outgoing[0].sub(input).mag() < 1e-12);
            }
        }
    } finally { nP.global(saved); }
});

test('singular RF connections report the offending frequency', () => {
    const saved = nP.global();
    try {
        context();
        const open = nP.Open();
        assert.throws(() => nP.nodal([open, 1], [open, 2], [open, 2], ['out', 1]),
            /Singular.*1000000000 Hz/);
        const ground = nP.Short();
        const rows = [[nP.Tee4(), 1, 2, 3, 4], [ground, 1], [ground, 4]];
        for (const order of [rows, rows.slice().reverse()]) {
            assert.throws(() => nP.nodal(...order, ['out', 2, 3]), /Singular.*1000000000 Hz/);
        }
        const closed = nP.nodal([open, 2], [open, 2], ['out']);
        assert.deepEqual(closed.spars, [[1e9]]);
    } finally { nP.global(saved); }
});

test('network composition rejects corrupted rows and misspelled options', () => {
    const saved = nP.global();
    try {
        context(50, [1e9, 2e9]);
        for (const [change, message] of [
            [r => r.spars[1].push(...r.spars[1].slice(1), r.spars[1][1]), /square S matrix/],
            [r => { r.spars[1][1].x = NaN; }, /finite complex S-parameters/],
            [r => r.noise.pop(), /frequency counts/],
            [r => { r.noise[1].frequency = 3e9; }, /Noise covariance/],
            [r => { r.noise[1].C[0][0].y = Infinity; }, /finite complex/],
            [r => { delete r.noise[0].C[1][0]; }, /finite complex/]
        ]) {
            const r = nP.R(75);
            change(r);
            assert.throws(() => nP.nodal([r, 1, 2], ['out', 1, 2]), message);
            assert.throws(() => nP.cascade(r), message);
        }
        const r = nP.R(75);
        const options = {analyis: {dc: true}};
        assert.throws(() => nP.nodal([r, 1, 2], ['out', 1, 2], options), /Unknown network option: analyis/);
        assert.throws(() => nP.cascade(r, options), /Unknown network option: analyis/);
    } finally { nP.global(saved); }
});
