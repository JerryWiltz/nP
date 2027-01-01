// Modified: 2026-12-31
import resolve from '@rollup/plugin-node-resolve';
import embedNodalWasm from './scripts/embed-nodal-wasm.mjs';

const trimTrailingWhitespace = {
	name: 'trim-trailing-whitespace',
	renderChunk(code) {
		return code.replace(/[\t ]+$/gm, '');
	}
};

export default {
	input: 'src/plugin.js',
	output: {
		file: './dist/nP.plugin.esm.js',
		format: 'es'
	},
	plugins: [
		embedNodalWasm(),
		resolve(),
		trimTrailingWhitespace
	]
};
