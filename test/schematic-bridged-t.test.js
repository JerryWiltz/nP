// Modified: 2026-12-18
import test from 'node:test';
import {assertNetworkDrawing} from './fixtures/schematic-connectivity';
import * as nP from '../src/index.js';

function throughPart(index, mixed, microstrip) {
    if (microstrip) return nP.mlin();
    if (!mixed) return nP.R(50);
    return [nP.R(50), nP.L(5e-9), nP.C(1e-12), nP.Tlin(50, 0.01)][index % 4];
}

function bridgedNetwork({mainCount = 1, bridgeCount = 1, shuntCount = 1,
    microstrip = false, mixed = false, fourPort = false, repeated = false,
    nested = false, reversed = false, termination = 'Short'} = {}) {
    const count = fourPort ? 2 : repeated ? 6 : nested ? 5 : 3;
    const bridges = fourPort ? [[0, 1]] : repeated ? [[0, 2], [3, 5]] : nested ? [[0, 4], [1, 3]] : [[0, 2]];
    const shunts = fourPort ? [0, 1] : repeated ? [1, 4] : nested ? [2] : [1];
    const rows = [];
    let nextNode = 1000;
    for (let i = 0; i < count; i++) {
        const junction = fourPort ? nP.Tee4() : microstrip ? nP.mtee() : nP.Tee();
        rows.push(fourPort ? [junction, 100 + i, i * 10 + 1, 200 + i, i * 10 + 2] :
            [junction, 100 + i, i * 10 + 1, i * 10 + 2]);
        if (i === count - 1) continue;
        let from = i * 10 + 2;
        for (let j = 0; j < mainCount; j++) {
            const to = j === mainCount - 1 ? (i + 1) * 10 + 1 : nextNode++;
            rows.push([throughPart(j, mixed, microstrip), from, to]);
            from = to;
        }
    }
    for (const [a, b] of bridges) {
        let from = (fourPort ? 200 : 100) + a;
        for (let j = 0; j < bridgeCount; j++) {
            const to = j === bridgeCount - 1 ? (fourPort ? 200 : 100) + b : nextNode++;
            rows.push([throughPart(j, mixed, microstrip), from, to]);
            from = to;
        }
    }
    for (const index of shunts) {
        let from = 100 + index;
        for (let j = 0; j < shuntCount; j++) {
            const to = nextNode++;
            rows.push([throughPart(j, mixed, microstrip), from, to]);
            from = to;
        }
        rows.push([microstrip ? nP.mvgnd() : nP[termination](), from]);
    }
    if (reversed) {
        rows.reverse();
        for (const row of rows) {
            if (row.length === 3) [row[1], row[2]] = [row[2], row[1]];
            if (row.length === 4) [row[2], row[3]] = [row[3], row[2]];
            if (row.length === 5) [row[2], row[4]] = [row[4], row[2]];
        }
    }
    return {circuit: nP.nodal(...rows, ['out', 1, (count - 1) * 10 + 2]), bridges, shunts};
}

for (const options of [{}, {reversed: true}, {mainCount: 3, bridgeCount: 4, shuntCount: 3, mixed: true},
    {bridgeCount: 13}, {fourPort: true}, {fourPort: true, reversed: true, mixed: true},
    {repeated: true}, {nested: true, reversed: true}, {microstrip: true},
    {microstrip: true, bridgeCount: 3, shuntCount: 2, reversed: true}, {termination: 'Open'}, {termination: 'Load'}]) {
    test(`bridgedT preserves variable paths and junction ports: ${JSON.stringify(options)}`, () => {
        nP.global.fList = [2e9];
        const {circuit} = bridgedNetwork(options);
        assertNetworkDrawing(circuit);
    });
}
