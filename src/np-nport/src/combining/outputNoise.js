// Modified: 2026-12-13
import {complex} from '../../../np-math/src/complex';

function conjugate(value) { return complex(value.x, -value.y); }

// Component noise sources are independent across placements. Accumulate
// H C H* within each covariance block, retaining correlated terminal noise.
export function outputNoise(components, index, transfer) {
	const adjoint = transfer.map(row => row.map(conjugate));
	const output = transfer.map(() => transfer.map(() => complex(0, 0)));
	let offset = 0;
	for (const part of components) {
		const block = part.noise[index].C;
		for (let a = 0; a < block.length; a++) {
			for (let b = 0; b < block.length; b++) {
				const value = block[a][b];
				if (value.x === 0 && value.y === 0) continue;
				for (let j = 0; j < transfer.length; j++) {
					const left = transfer[j][offset + a].mul(value);
					for (let k = 0; k < transfer.length; k++) {
						output[j][k] = output[j][k].add(left.mul(adjoint[k][offset + b]));
					}
				}
			}
		}
		offset += block.length;
	}
	return output;
}
