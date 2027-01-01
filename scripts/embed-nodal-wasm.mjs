// Modified: 2026-12-31
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const dataModule = fileURLToPath(new URL('../src/np-nport/src/combining/nodalWasmData.js', import.meta.url));
const binary = fileURLToPath(new URL('../blood/wasm/np.wasm', import.meta.url));

export default function embedNodalWasm() {
    return {
        name: 'embed-nodal-wasm',
        load(id) {
            if (id !== dataModule) return null;
            this.addWatchFile(binary);
            const bytes = readFileSync(binary);
            const module = new WebAssembly.Module(bytes);
            const names = WebAssembly.Module.exports(module).map(item => item.name);
            if (WebAssembly.Module.imports(module).length ||
                !['memory', 'blood_alloc', 'blood_free', 'matrix_invert'].every(name => names.includes(name))) {
                this.error('Expected a standalone Blood matrix inversion module');
            }
            return `export default '${bytes.toString('base64')}';`;
        }
    };
}
