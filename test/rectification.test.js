// Modified: 2026-11-27
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {singleDetector, differentialDetector} from './fixtures/rectification-networks';
import {rectificationReferences, rectificationRelativeTolerance} from './fixtures/schottky-detector-reference';

function setup() { nP.global.fList = [1e9]; nP.global.twoTone = undefined; nP.global.Ro = 50; }
function options(inputPowerDbm = -70) {
    return {frequencyHz: 1e9, inputPowerDbm, outputNodes: ['load', 'ground']};
}
function close(a, b, relative = 1e-8, absolute = 1e-15) {
    assert.ok(Math.abs(a - b) <= absolute + relative * Math.max(Math.abs(a), Math.abs(b)), `${a} != ${b}`);
}

test('passive detector solves RF-off bias and has square-law output without mutating its template', () => {
    setup();
    const network = singleDetector(), before = structuredClone({spars: network.spars, dc: nP.cascade(network, {analysis: {dc: true}}).analysis.dc});
    const low = nP.cascade(network, {analysis: {detection: options()}}).analysis.detection, high = nP.cascade(network, {analysis: {detection: options(-60)}}).analysis.detection;
    assert.equal(low.baselineVoltage, 0);
    assert.ok(low.deltaVoltage > 0);
    close(high.deltaVoltage / low.deltaVoltage, 10);
    close(high.sensitivityVoltsPerWatt, low.sensitivityVoltsPerWatt);
    assert.ok(Math.abs(low.operatingPoint.components.find(row => row.qPoint).qPoint.vd) < 1e-12);
    assert.deepEqual(structuredClone({spars: network.spars, dc: nP.cascade(network, {analysis: {dc: true}}).analysis.dc}), before);
    assert.ok(Object.isFrozen(low.sources[0]));
    const off = nP.cascade(network, {analysis: {detection: options(-Infinity)}}).analysis.detection;
    assert.equal(off.deltaVoltage, 0); assert.equal(off.sensitivityVoltsPerWatt, null);
    const reversed = nP.cascade(network, {analysis: {detection: {...options(), outputNodes: ['ground', 'load']}}}).analysis.detection;
    close(reversed.deltaVoltage, -low.deltaVoltage);
});

test('ideal diode detector agrees with independently derived RMS square-law loading', () => {
    setup();
    const temperature = 300.15, is = 5e-6, n = 1.05, ro = 50, load = 10000;
    const record = {name: 'Ideal detector', parameters: {IS: is, N: n, RS: 0, CJO: 0, TT: 0}};
    const diode = nP.D({model: record, temperature, qPoint: {vd: 0}});
    const t = nP.Tee(), choke = nP.L(1e-6), ground = nP.Short(), r = nP.R(load);
    const network = nP.nodal([t, 1, 2, 3], [choke, 1, 4], [ground, 4], [diode, 3, 5], [r, 5, 6], [ground, 6], ['out', 2]);
    const result = nP.cascade(network, {analysis: {detection: {frequencyHz: 1e9, inputPowerDbm: -70, outputNodes: [5, 6]}}}).analysis.detection;
    // Independent resistor/choke admittance solution; no nP RF/current helpers.
    const vt = 1.380649e-23 * temperature / 1.602176634e-19;
    const g = is / (n * vt), second = is / (n * vt) ** 2;
    const denominatorReal = 1 + ro / (1 / g + load), denominatorImag = -ro / (2 * Math.PI * 1e9 * 1e-6);
    const inputSquared = 4 * ro * 1e-10 / (denominatorReal ** 2 + denominatorImag ** 2);
    const junctionSquared = inputSquared / (1 + load * g) ** 2;
    const expected = 0.5 * second * junctionSquared / (g + 1 / load);
    close(result.deltaVoltage, expected, 1e-9);
});

test('common bias and reference diode respond together; row order and supplied records retain results', () => {
    setup();
    const opt = {...options(), outputNodes: ['detector', 'reference']};
    for (const temperature of [273.15, 300.15, 338.15]) {
        const network = differentialDetector('SMS7630', temperature), result = nP.cascade(network, {analysis: {detection: opt}}).analysis.detection;
        close(result.baselineVoltage, 0, 0, 1e-10);
        assert.ok(result.deltaVoltage > 0);
        assert.equal(result.sources.length, 2);
        assert.notEqual(result.sources[0].path, result.sources[1].path);
        const reference = result.dcResponse.nodes.find(row => row.node === 'reference' && row.path === '');
        assert.ok(Math.abs(reference.deltaVoltage) > 1e-12);
        const record = nP.D({model: 'SMS7630'}).model;
        const supplied = nP.cascade(differentialDetector(record, temperature, true), {analysis: {detection: opt}}).analysis.detection;
        close(supplied.deltaVoltage, result.deltaVoltage);
    }
});

test('nested cascade retains DC/RF paths and differential output namespaces', () => {
    setup();
    const d = nP.D({model: 'SMS7630'}), r = nP.R(1e4), branch = nP.cascade(d, r), t = nP.Tee(), g = nP.Short(), l = nP.L(1e-6);
    const network = nP.nodal([t, 1, 2, 3], [l, 1, 4], [g, 4], [branch, 3, 5], [g, 5], ['out', 2]);
    const result = nP.cascade(network, {analysis: {detection: {...options(), outputNodes: [2, 3], outputPath: 'p4'}}}).analysis.detection;
    assert.ok(result.deltaVoltage > 0);
    assert.equal(result.sources[0].path, 'p4/p1');
});

test('weak detector output agrees with independent full-diode ngspice transient averages', () => {
    setup();
    for (const reference of rectificationReferences) {
        nP.global.fList = [reference.frequencyHz];
        const single = reference.kind === 'single';
        const network = single ? singleDetector('SMS7630', reference.temperature, reference.loadOhms) :
            differentialDetector('SMS7630', reference.temperature);
        const result = nP.cascade(network, {analysis: {detection: {frequencyHz: reference.frequencyHz, inputPowerDbm: reference.inputPowerDbm,
            outputNodes: single ? ['load', 'ground'] : ['detector', 'reference']}}}).analysis.detection;
        const expected = single ? reference.detectormean : reference.differentialmean;
        close(result.deltaVoltage, expected, rectificationRelativeTolerance);
        const early = single ? reference.detectorearly : reference.differentialearly;
        close(early, expected, 1e-5);
    }
});

test('a linear resistor generates no detected DC and invalid reference impedance rejects', () => {
    setup();
    const r = nP.R(50);
    const result = nP.cascade(r, {analysis: {detection: {...options(), outputNodes: [1, 2]}}}).analysis.detection;
    assert.equal(result.deltaVoltage, 0);
    assert.equal(result.sources.length, 0);
    r.setglobal({...r.global, Ro: 0});
    assert.throws(() => nP.cascade(r, {analysis: {detection: {...options(), outputNodes: [1, 2]}}}).analysis.detection, /positive finite reference impedance/);
});

test('rectification rejects unsupported analyses, undefined measurements and excessive drive', () => {
    setup();
    const network = singleDetector();
    for (const override of [{frequencyHz: 2e9}, {inputPort: 2}, {inputPowerDbm: NaN},
        {inputPowerDbm: 4000}, {inputPowerDbm: -4000}, {outputNodes: ['load']}, {outputNodes: ['absent', 'ground']}, {typo: 1}]) {
        assert.throws(() => nP.cascade(network, {analysis: {detection: {...options(), ...override}}}).analysis.detection);
    }
    assert.throws(() => nP.cascade(network, {analysis: {detection: options(-20)}}).analysis.detection, /weak-signal/);
    const npn = nP.NPN();
    assert.throws(() => nP.cascade(npn, {analysis: {detection: {...options(), outputNodes: [1, 2]}}}).analysis.detection, /no detection adapter/);
    const missing = nP.Amp();
    assert.throws(() => nP.cascade(missing, {analysis: {detection: {...options(), outputNodes: [1, 2]}}}).analysis.detection, /physical DC model/);
    const floating = nP.C();
    assert.throws(() => nP.cascade(floating, {analysis: {detection: {...options(), outputNodes: [1, 2]}}}).analysis.detection, /undetermined/);
    const tx = nP.mod({mode: 'VNA-frequency', fList: [1e9]});
    const driven = nP.nodal([network, 'rf'], ['out', 'rf'], {signal: tx});
    assert.throws(() => nP.cascade(driven, {analysis: {detection: {...options(), outputPath: 'p1'}}}).analysis.detection, /without attached/);
});

test('power sweeps preserve scalar results, bias, polarity and caller-owned settings', () => {
    setup();
    for (const [network, outputNodes] of [[singleDetector(), ['load', 'ground']],
        [differentialDetector(), ['detector', 'reference']]]) {
        const inputPowerDbm = [-60, -90, -70];
        const opt = {...options(), outputNodes, inputPowerDbm};
        const before = structuredClone(nP.cascade(network, {analysis: {dc: true}}).analysis.dc);
        const sweep = nP.cascade(network, {analysis: {detection: opt}}).analysis.detection;
        assert.equal(sweep.kind, 'weak-signal-rectification-sweep');
        assert.deepEqual(sweep.inputPowerDbm, inputPowerDbm);
        inputPowerDbm[0] = -80;
        assert.equal(sweep.inputPowerDbm[0], -60);
        for (const result of sweep.results) {
            const scalar = nP.cascade(network, {analysis: {detection: {...opt, inputPowerDbm: result.inputPowerDbm}}}).analysis.detection;
            assert.deepEqual(result, scalar);
            assert.strictEqual(result.operatingPoint, sweep.results[0].operatingPoint);
            assert.ok(Object.isFrozen(result.sources[0]));
        }
        assert.deepEqual(nP.cascade(network, {analysis: {dc: true}}).analysis.dc, before);
        assert.ok(Object.isFrozen(sweep.results));
        assert.doesNotThrow(() => structuredClone(sweep));
        const reverse = nP.cascade(network, {analysis: {detection: {...opt, outputNodes: [...outputNodes].reverse()}}}).analysis.detection;
        close(reverse.results[0].deltaVoltage, -nP.cascade(network, {analysis: {detection: {...opt, inputPowerDbm: inputPowerDbm[0]}}}).analysis.detection.deltaVoltage);
    }
});

test('power ranges include both endpoints; output tables convert units without changing results', () => {
    setup();
    const network = singleDetector();
    const sweep = nP.cascade(network, {analysis: {detection: options({start: -90, stop: -60, points: 7})}}).analysis.detection;
    assert.deepEqual(sweep.inputPowerDbm, [-90, -85, -80, -75, -70, -65, -60]);
    const descending = nP.cascade(network, {analysis: {detection: options({start: -60, stop: -90, points: 7})}}).analysis.detection;
    assert.deepEqual(descending.inputPowerDbm, [...sweep.inputPowerDbm].reverse());
    const table = sweep.out('deltaVoltageuV', {label: 'Single diode'});
    assert.deepEqual(table[0], ['Input (dBm)', 'Single diode (µV)']);
    for (let index = 0; index < sweep.results.length; index++) {
        assert.equal(table[index + 1][0], sweep.results[index].inputPowerDbm);
        close(table[index + 1][1], sweep.results[index].deltaVoltage * 1e6);
    }
    table[1][1] = -1;
    assert.ok(sweep.out('deltaVoltageuV')[1][1] > 0);
    const scalar = sweep.results[0];
    assert.equal(scalar.out('deltaVoltage')[1][1], scalar.deltaVoltage);
    for (const result of [scalar, sweep]) {
        const before = JSON.stringify(result);
        for (const args of [[], [Object.freeze({label: 'Detector'})]]) {
            assert.throws(() => result.out(...args), {name: 'TypeError', message: /requires a measurement selector.*deltaVoltageuV/});
        }
        assert.equal(JSON.stringify(result), before);
    }
    for (const field of ['baselineVoltage', 'deltaVoltage', 'voltage']) {
        assert.equal(scalar.out(field + 'mV')[1][1], scalar[field] * 1e3);
        assert.equal(scalar.out(field + 'uV')[1][1], scalar[field] * 1e6);
    }
    const multi = sweep.out('voltage', 'deltaVoltagemV', 'sensitivityVoltsPerWatt', {label: 'Detector'});
    assert.equal(multi[0][1], 'Detector: DC output (V)');
    assert.equal(multi[1][3], scalar.sensitivityVoltsPerWatt);
    assert.equal(nP.cascade(network, {analysis: {detection: options([-70])}}).analysis.detection.results.length, 1);
});

test('invalid sweep settings, excessive points of drive and invalid table selectors reject', () => {
    setup();
    const network = singleDetector();
    for (const power of [[], [-70, NaN], [-70, undefined], new Array(2), [-70, 4000],
        {start: -90, stop: -60, points: 1}, {start: -90, stop: -60, points: 2.5},
        {start: -90, stop: -60, points: 3, step: 5}, {start: -70, stop: -70, points: 2},
        {start: -Infinity, stop: -60, points: 2}, 'sweep']) {
        assert.throws(() => nP.cascade(network, {analysis: {detection: options(power)}}).analysis.detection);
    }
    assert.throws(() => nP.cascade(network, {analysis: {detection: options([-90, -20])}}).analysis.detection, /weak-signal/);
    const sweep = nP.cascade(network, {analysis: {detection: options([-70, -Infinity])}}).analysis.detection;
    assert.equal(sweep.results[1].deltaVoltage, 0);
    assert.throws(() => sweep.out('deltaVoltage'), /finite powers/);
    const result = sweep.results[0];
    for (const selectors of [['typo'], ['__proto__'], ['deltaVoltage', 'deltaVoltage'],
        ['voltage', {label: ''}], ['voltage', {label: 'Detector', typo: 1}], ['voltage', null]]) {
        assert.throws(() => result.out(...selectors));
    }
});
