// Modified: 2026-12-31
import resolve from '@rollup/plugin-node-resolve';
import embedNodalWasm from './scripts/embed-nodal-wasm.mjs';

export default {
	input: 'src/index.js',   // Updated path after moving index.js into src/
	output: [
		{
			file: './dist/nP.js',
			format: 'umd',
			name: 'nP',
			globals: { d3: 'd3' }//global: 'd3'
		},
		{
			file: './dist/nP.esm.js',
			format: 'es'
		},
		{
			file: './dist/nP.cjs',
			format: 'cjs',
			exports: 'named'
		}
	],
	plugins: [
		embedNodalWasm(),
		resolve()
	]
}
