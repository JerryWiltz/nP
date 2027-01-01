<!-- Modified: 2026-12-31 -->
# Blood WebAssembly module

Build and verify from the repository root with Blood 0.0.28 and matching
versions of Clang and the WebAssembly linker.

```bash
cd blood
BLOOD_CC=clang-16 BLOOD_WASM_LD=wasm-ld-16 ~/.blood/bin/blood build npwasm --target wasm32-unknown-unknown --emit cdylib --release -o wasm/np.wasm
node wasm/verify.mjs
```

The module requires no imports. Run the exported constructors once.
Allocate scratch memory with `blood_alloc(bytes, 16)` and release it with
`blood_free(pointer, bytes)`. Pass a byte pointer and a count of doubles
to each operation. Refresh JavaScript views after memory growth and discard
the instance if a trap escapes.

- `complex_mul(pointer, count)` multiplies two pairs of real and imaginary
  doubles, overwriting the first pair. The count must be four.
- `matrix_invert(n, pointer, count)` replaces a square matrix in row-major
  order with its inverse. The count must be 2 × n × n.

Status 0 indicates success, 1 invalid shape, 2 a singular matrix and 3 a
nonfinite solver value. See `verify.mjs` for a runnable Node example.

## Rollup distribution

Run `npm run build` in the repository root to embed the precompiled
`blood/wasm/np.wasm` into the browser, ESM and CommonJS bundles. Copy
`dist/nP.js` to `docs/public/nP.js` for the REPL. Run `npm run build:plugin`
for the separate plugin ESM artifact. Rebuild the Wasm binary first whenever
its Blood sources change. The Rollup hook requires the binary at build time
and verifies its exports. Consumers need only the JavaScript bundle.

The first RF connection inversion initializes the module synchronously.
Subsequent calls reuse it. A blocked or trapped module falls back to
JavaScript for the lifetime of the bundle. Solver errors retry the current
matrix in JavaScript to preserve the original diagnostics. Direct source
imports and the public matrix methods continue to use JavaScript.

## Benchmark in Node.js

Run these commands from the repository root after building the module.

```bash
node --loader ./scripts/extensionless-loader.mjs blood/wasm/benchmark.mjs 10 25 50 100
node --loader ./scripts/extensionless-loader.mjs blood/wasm/benchmark.mjs --nodal
```

Omit the sizes for the full run through 250, 500 and 1000. The largest
JavaScript inversions can take several minutes. Each size uses a deterministic
dense complex matrix with a dominant diagonal. The harness warms both paths,
alternates timing order, then checks the final inverse against JavaScript
and the identity product outside the timers. It reports maximum absolute
entry errors and median milliseconds. Only one pair runs at 1000.

The Wasm total includes scratch allocation, packing, inversion, rebuilding
nP complex objects and freeing scratch memory. The kernel time covers the
Wasm call, including Blood's internal copies. Transfer time is the remaining
host overhead. Medians are calculated separately. Module startup is excluded.

The nodal run times 15 sweeps of a five-element LC ladder at 101 frequencies
after three warmups. Both paths reuse the same prebuilt components. The source uses
JavaScript inversion and the ESM bundle uses the embedded module on a
Wasm-enabled host. The benchmark compares all four complex S-parameters at every frequency.
This measures the two existing implementations, which differ in algorithm
and memory layout as well as execution environment.
