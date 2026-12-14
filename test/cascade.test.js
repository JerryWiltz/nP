// Modified: 2026-12-13
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';

const grid = {fList: [1e9]};
const detection = {frequencyHz: 1e9, inputPowerDbm: -Infinity, outputNodes: [1, 3]};

test('a single stage retains the DC drive for detection until explicitly replaced', () => {
    const diode = nP.D({model: '1N4148', ...grid});
    const stage = nP.nodal([diode, 1, 3], [nP.Short(grid), 3], [nP.R(75, undefined, grid), 1, 2], ['out', 1, 2]);
    const drive = {port: 1, voltage: 0.7};
    const original = nP.cascade(stage, {analysis: {dc: drive}});
    drive.voltage = 0.55;
    for (const dc of [true, drive]) {
        const result = nP.cascade(original, {analysis: {dc, detection}});
        const voltage = dc === true ? 0.7 : 0.55;
        assert.equal(result.analysis.dc.ports[0].voltage, voltage);
        assert.equal(result.analysis.dc, result.analysis.detection.operatingPoint);
        assert.equal(result.analysis.detection.baselineVoltage, voltage);
        const direct = nP.cascade(stage, {analysis: {dc: {port: 1, voltage}}});
        assert.deepEqual(result.out('s21mag'), direct.out('s21mag'));
    }
    assert.equal(original.operatingPoint.ports[0].voltage, 0.7);
});

test('a single stage owns its mutable numerical data', () => {
    const r = nP.R(75, undefined, grid);
    const before = structuredClone([r.spars, r.noise, r.global.fList]);
    const source = {mode: 'VNA-frequency', referenceImpedanceOhms: 50, fList: [1e9], spectrum: [nP.complex(1, 0)]};
    const driven = nP.cascade(r, {signal: source});
    const copy = nP.cascade(driven);
    const amplitude = driven.signal.rows[0].waves[0].x;
    copy.signal.rows[0].waves[0].setR(7);
    assert.equal(driven.signal.rows[0].waves[0].x, amplitude);
    copy.spars[0][1].setR(9);
    copy.noise[0].C[0][0].setI(2);
    copy.global.fList[0] = 8e9;
    assert.deepEqual(structuredClone([driven.spars, driven.noise, driven.global.fList]), before);
    assert.equal(copy.noise.covariance, copy.noise);
    assert.equal(copy.analysis.sParameters.rows, copy.spars);
});

test('cas and cascade share metadata, RF diagnostics and two-port math', () => {
    const a = nP.R(25, undefined, grid), b = nP.L(2e-9, grid);
    const method = a.cas(b), helper = nP.cascade(a, b);
    assert.deepEqual(method.analysis, helper.analysis);
    assert.deepEqual(method.noise, helper.noise);
    assert.throws(() => a.cas(nP.Short(grid)), /two-port.*cascade/);
    assert.throws(() => nP.Tee(grid).cas(a), /two-port/);
    const ground = nP.paR(0, undefined, grid);
    for (const run of [() => ground.cas(ground), () => nP.cascade(ground, ground)]) {
        assert.throws(run, /Singular cascade at 1000000000 Hz/);
    }
});

test('a source biases a nonlinear stage once with the final load connected', () => {
    const source = nP.paV(1, grid), diode = nP.D({model: '1N4148', ...grid});
    const r = nP.R(75, undefined, grid), load = nP.paR(75, undefined, grid);
    const options = {analysis: {dc: true}};
    const expected = nP.nodal([source, 1, 2], [diode, 2, 3], [r, 3, 4], [load, 4, 5], ['out', 1, 5], options);
    const recipe = diode._rfModel;
    let rebuilds = 0;
    diode._rfModel = {...recipe, atOperatingPoint(point) {
        rebuilds++;
        return recipe.atOperatingPoint(point);
    }};
    const actual = nP.cascade(source, diode, r, load, options);
    assert.equal(rebuilds, 1);
    assert.equal(actual.analysis.dc.operatingPoints[0].path, 'p1/p1/p2');
    assert.ok(Math.abs(actual.analysis.dc.ports[1].voltage - expected.analysis.dc.ports[1].voltage) < 1e-12);
    for (const [i, value] of actual.spars[0].entries()) {
        if (i) assert.ok(value.sub(expected.spars[0][i]).mag() < 1e-12);
    }
});
