// Modified: 2026-12-21
export function rotateVector([x, y], degrees, mirrorX = false, mirrorY = false) {
    if (mirrorX) x = -x;
    if (mirrorY) y = -y;
    const angle = (degrees % 360 + 360) % 360;
    if (angle === 0) return [x, y];
    if (angle === 90) return [-y, x];
    if (angle === 180) return [-x, -y];
    if (angle === 270) return [y, -x];
    const radians = angle * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    return [x * cos - y * sin, x * sin + y * cos];
}

// A continuous canonical lead can serve both endpoint terminals.
export function terminalLeadPoint(symbol, portNumber) {
    const terminal = symbol.ports[portNumber - 1];
    const same = point => point?.every((value, axis) => value === terminal[axis]);
    for (const lead of symbol.leads || []) {
        if (same(lead[0])) return lead.find(point => !same(point));
        if (same(lead.at(-1))) return lead.slice().reverse().find(point => !same(point));
    }
    return undefined;
}

export function terminalDirection(symbol, port) {
    const inside = terminalLeadPoint(symbol, port);
    if (!inside) throw new RangeError('Terminal ' + port + ' needs connected lead geometry.');
    return symbol.ports[port - 1].map((value, axis) => Math.sign(value - inside[axis]));
}
