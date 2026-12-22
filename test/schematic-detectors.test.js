// Modified: 2026-12-19
import test from 'node:test';
import assert from 'node:assert/strict';
import * as nP from '../src/index.js';
import {singleDetector, differentialDetector} from './fixtures/rectification-networks';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import {schematicSvg} from '../src/np-chart/src/schematic';

function setup() { nP.global.fList = [1e9]; nP.global.twoTone = undefined; nP.global.Ro = 50; }
function rowsOf(network) {
    return network._rfModel.components.map((part, index) => [part, ...network._dcModel.definition.components[index].nodes]);
}
for (const [shape, build] of [['diodeDetector', singleDetector], ['differentialDetector', differentialDetector]]) {
    test(shape + ' preserves analysis and port identity', () => {
        setup();
        const network = build(), before = JSON.stringify(network);

        assertNetworkDrawing(network);
        assert.equal(JSON.stringify(network), before);
    });

    test(shape + ' supports reordered rows, renamed nodes and unequal component captions', () => {
        setup();
        const record = {...nP.D({model: 'SMS7630'}).model, name: 'Detector with a longer device name'};
        const network = build(record), rows = rowsOf(network);
        if (shape === 'differentialDetector') {
            const reference = rows.findLastIndex(([part]) => part._schematic.symbol === 'schottky-diode');
            rows[reference][0] = nP.D({model: 'SMS7621'});
        }
        const renamed = value => 'circuit_' + value;
        const changed = nP.nodal(...rows.reverse().map(([part, ...nodes]) => [part, ...nodes.map(renamed)]), ['out', renamed('rf')]);
        assertNetworkDrawing(changed);
        const svg = schematicSvg(changed);
        assert.match(svg, /Detector with a longer device name/);
        assert.match(svg, /rx="12"/);
        assert.match(svg, /font-size="16">circuit_/);
        assert.doesNotMatch(svg, /NaN|Infinity/);
    });
}

test('detector variants accept direct input, resistive return and no supply bypass', () => {
    setup();
    const single = singleDetector(), rows = rowsOf(single);
    const directRows = rows.slice(1).map(([part, ...nodes]) => part._schematic.symbol === 'inductor' ? [nP.R(50), ...nodes] : [part, ...nodes]);
    const direct = nP.nodal(...directRows, ['out', 'input']);
    assertNetworkDrawing(direct);
    const dual = differentialDetector();
    const basicRows = rowsOf(dual).filter(([, ...nodes]) => !nodes.includes('decouple') && !nodes.includes('decoupleGround'))
        .map(([part, ...nodes]) => [part, ...nodes.map(n => n === 'supplyTap' ? 'supply' : n)]);
    const basic = nP.nodal(...basicRows, ['out', 'rf']);
    assertNetworkDrawing(basic);
});

test('detector can terminate a composed RF path without inventing an RF output', () => {
    setup();
    const detector = singleDetector();
    const network = nP.nodal({series: [[nP.R(50), 'external', 'rf']]}, {diodeDetector: rowsOf(detector)}, ['out', 'external']);
    assertNetworkDrawing(network);
});

test('engineering units and named labels are formatted without changing electrical data', () => {
    setup();
    const network = singleDetector(), before = JSON.stringify(network);
    const svg = schematicSvg(network);
    assert.match(svg, /C1 = 1 nF/); assert.match(svg, /L1 = 1 µH/); assert.match(svg, /R1 = 10 kΩ/);
    assert.equal(JSON.stringify(network), before);
    const r = nP.R(999.9);
    assert.match(schematicSvg(r), /1 kΩ/);
    const drawing = {paths: ['1234567 right R1=R 9876543', ['out']]};
    const wideLabel = schematicSvg(drawing).match(/width="(\d+)" height="24" rx="12"/);
    assert.ok(wideLabel && Number(wideLabel[1]) >= 7 * 5 + 16);
    assert.match(schematicSvg(drawing), />1234567<\/text>/);
});
