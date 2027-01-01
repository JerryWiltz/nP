<!-- Modified: 2026-12-31 -->
# Blood library development plan

Develop four libraries alongside the JavaScript implementation of nP. The
directories below are reserved for development. No Blood packages have been
implemented or published yet.

## Blood workspace

Blood 0.0.28 supports developing several packages together in one workspace.
In nP, the workspace belongs under `blood/` so the JavaScript project can
keep its existing npm configuration. Listing a library as a workspace member
is local to the repository. It does not publish the library.

### One-time setup

When ready to initialize the workspace, start in the nP repository root.
The existing library directories contain only planning READMEs. Blood
checks for conflicting files before generating its own.

```bash
blood new blood --workspace
cd blood
blood new complex --lib
blood new matrix --lib
blood new fft --lib
blood new nport --lib
```

Blood creates a workspace with an empty member list and a separate
`package.blood` for each library. It also generates an `AGENTS.md` in the
workspace and each package with pointers to the language guides and test
commands. The full Blood skill remains part of the installed toolchain.

### Workspace membership and dependencies

Set `blood/workspace.blood` to the following. Each entry names a directory
relative to the workspace file.

```blood
Workspace {
    members: ["complex", "matrix", "fft", "nport"]
}
```

Membership tells Blood which packages to check and test together. Each
library declares the packages it uses in its own `package.blood`, alongside
its name and version. For example, add this field inside the `Package`
block in `blood/matrix/package.blood` to use the local complex library.

```blood
deps: [Dep { name: "complex" }]
```

With no source specified, Blood looks up the workspace member by package
name. The plan is for both `matrix` and `fft` to depend on `complex`, and
for `nport` to depend on `complex` and `matrix`.

### Check all four libraries

From the `blood/` directory, run both commands after editing the libraries.

```bash
blood check
blood test
```

The first checks types and ownership across all members. The second runs
their tests. Use `blood guide packages` for the installed compiler’s
workspace and dependency conventions.

## Implementation order

| Library | First milestone | JavaScript reference |
| --- | --- | --- |
| [Complex](../../blood/complex/README.md) | Represent real and imaginary parts with two `f64` values. Implement arithmetic, reciprocal, conjugate, magnitude, phase and polar construction. | [complex.js](../../src/np-math/src/complex.js) |
| [Matrix](../../blood/matrix/README.md) | Support rectangular real and complex matrices, arithmetic, transpose, conjugate transpose, pivoted linear solves and inversion. | [matrix.js](../../src/np-math/src/matrix.js) |
| [FFT](../../blood/fft/README.md) | Implement radix-2 transforms and use Bluestein’s algorithm for other lengths. Leave the forward transform unscaled and divide the inverse by the sample count. | [fft.js](../../src/np-math/src/fft.js) |
| [nPort](../../blood/nport/README.md) | Use complex arithmetic and matrices to calculate reflection coefficients and combine networks. | [nPort source](../../src/np-nport/index.js) |

Keep the first three libraries usable without RF settings, charts or global
frequency grids. Matrix and FFT work can proceed independently once the
complex number interface is stable.

## Start with complex arithmetic

- [ ] Record the Blood compiler version used to build and test the package.
- [ ] Use radians for phase and provide an explicit conversion for nP’s
  `ang()`, which returns degrees. Document behavior at zero.
- [ ] Use `hypot` for magnitude and scaled division for quotients and
  reciprocals. Define behavior for zero divisors and nonfinite inputs.
- [ ] Verify that `3 + 4i` has magnitude 5 and reciprocal `0.12 - 0.16i`.
  Test `z / z` for equal real and imaginary components of `1e200` and
  `1e-200`. Both quotients should be `1 + 0i`.
- [ ] Add complex hyperbolic sine and cosine for nP compatibility. Document
  branch choices when adding square roots and logarithms.

## Verification before release

Use the [JavaScript math tests](../../test/math.test.js) for compatibility
and independent calculations for accuracy. Record absolute and relative
tolerances for each test. The JavaScript implementation can overflow or
underflow on the extreme inputs above.

- **Matrix** — Reject incompatible dimensions, nonsquare inversion and
  singular systems. Check that copies are independent and that solving
  preserves inputs. Verify solutions by multiplying them back into the
  original system. Include a case that requires a row swap.
- **FFT** — Compare each bin against a direct discrete Fourier transform
  for real and complex inputs of lengths 1 through 64. Check inverse
  round trips, including a 127-sample sequence.
- **nPort** — For a 50 Ω reference, verify that a 50 Ω load gives zero
  reflection and that a 50 + 50i Ω load gives `0.2 + 0.4i`.

Before distribution, test each library from a separate consumer project,
document its dependencies and provide a working example. Decide whether
to publish from this repository or split the packages after verification.
