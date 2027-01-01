// Modified: 2026-12-31
import {complex} from '../../../np-math/src/complex';
import {dim, matrix} from '../../../np-math/src/matrix';
import {wasmInverse} from './nodalWasm';

// Gupta's W = Gamma - S. A link between terminals of the same component
// contributes inside its S block, just as a link between two components does.
export function inverseConnection(connectionMap, rows, frequency) {
    const size = connectionMap.length;
    const W = dim(size, size, complex(0, 0));
    for (const [port, peer] of connectionMap.entries()) W[port][peer] = complex(1, 0);
    let offset = 0;
    for (const row of rows) {
        const ports = Math.sqrt(row.length - 1);
        for (let i = 0; i < ports; i++) {
            const target = W[offset + i];
            for (let j = 0; j < ports; j++) {
                target[offset + j] = target[offset + j].sub(row[1 + i * ports + j]);
            }
        }
        offset += ports;
    }
    const inverse = wasmInverse(W) ?? matrix(W).invertCplx().m;
    if (inverse.some(row => row.some(z => !Number.isFinite(z.x) || !Number.isFinite(z.y)))) {
        throw new RangeError('Singular or nonfinite RF connection matrix at ' + frequency + ' Hz. Check for isolated or resonant loops.');
    }
    return inverse;
}
