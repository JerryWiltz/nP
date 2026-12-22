// Modified: 2026-12-21
import test from 'node:test';
import assert from 'node:assert/strict';
import {boundsOverlap, boxesClear} from '../src/np-chart/src/schematicBounds';
import {rotateVector, terminalDirection} from '../src/np-chart/src/schematicTerminalGeometry';
import {schematicSymbols} from '../src/np-chart/src/schematicSymbols';
import {nodalBlockSymbol} from '../src/np-chart/src/nodalBlockSymbol';

test('touching bounds and exact clearance are legal, including between caption group members', () => {
    const a = [0, 0, 10, 10], b = [18, 0, 28, 10];
    assert.equal(boundsOverlap(a, [10, 0, 20, 10]), false);
    assert.equal(boxesClear([a, b], []), true);
    assert.equal(boxesClear([a], [b]), true);
    assert.equal(boxesClear([a, b], [], 9), false);
    assert.equal(boundsOverlap(a, b, 20), true);
});

test('reflection precedes rotation for both axial and angled leads', () => {
    assert.deepEqual(rotateVector([2, 3], 90, true), [-3, -2]);
    assert.deepEqual(rotateVector([2, 3], -90, false, true), [-3, -2]);
    const [x, y] = rotateVector([1, 0], 45, true);
    assert.ok(Math.abs(x + Math.SQRT1_2) < 1e-12 && Math.abs(y + Math.SQRT1_2) < 1e-12);
});

test('canonical symbols and generated blocks supply real terminal directions', () => {
    for (const [name, symbol] of Object.entries(schematicSymbols)) {
        symbol.ports.forEach((_, i) => assert.equal(Math.hypot(...terminalDirection(symbol, i + 1)), 1, name));
    }
    const block = nodalBlockSymbol(4, ['left', 'right', 'top', 'bottom']);
    assert.deepEqual(block.ports.map((_, i) => terminalDirection(block, i + 1)),
        [[-1, 0], [1, 0], [0, -1], [0, 1]]);
    assert.throws(() => terminalDirection({ports: [[0, 0]]}, 1), /Terminal 1 needs connected lead geometry/);
});
