<!-- Modified: 2026-12-06 -->
# Math

For signatures, array ownership, and a two-loop DC current example, see the [Engineering math reference](./reference/engineering-math.md).

The math API provides complex numbers, matrices, and Fourier transforms. These functions are also used by the RF and digital calculations, but you can call them directly through `nP`.

## Complex numbers

`nP.complex(real, imaginary)` creates a complex value. For example, an ideal inductor has impedance `jωL`:

```js
var frequency = 1e9;
var inductance = 10e-9;

var resistor = nP.complex(50, 0);
var inductor = nP.complex(0, 2 * Math.PI * frequency * inductance);
var impedance = resistor.add(inductor);

var realOhms = impedance.getR();
var imaginaryOhms = impedance.getI();
var magnitudeOhms = impedance.mag();
var phaseDegrees = impedance.ang();

nP.log(realOhms);      // 50 ohms
nP.log(imaginaryOhms); // about 62.83 ohms
nP.log(magnitudeOhms); // magnitude in ohms
nP.log(phaseDegrees);  // angle in degrees
```

**Signature**

```js
nP.complex(
    real,
    imaginary
)
```

**Returns** a complex object. Arithmetic methods return new complex values.

| Returned member | Value or behavior |
| --- | --- |
| `.x` | Real component. |
| `.y` | Imaginary component. |
| `getR()` | Reads the real component. |
| `getI()` | Reads the imaginary component. |
| `setR(real)` | Updates the real component and returns the same object. |
| `setI(imaginary)` | Updates the imaginary component and returns the same object. |
| `add(other)` | Sum. |
| `sub(other)` | Difference. |
| `mul(other)` | Product. |
| `div(other)` | Quotient. |
| `inv()` | Reciprocal. |
| `neg()` | Negative. |
| `copy()` | Copy. |
| `mag()` | Magnitude. |
| `ang()` | Angle in degrees. |
| `mag20dB()` | `20 log₁₀(magnitude)`, useful for voltage or wave amplitude ratios. |
| `mag10dB()` | `10 log₁₀(magnitude)`, useful when the magnitude represents a power ratio. |
| `sinhCplx()` | Complex hyperbolic sine. |
| `coshCplx()` | Complex hyperbolic cosine. |

Pass another `nP.complex()` value to the binary arithmetic methods, including for a purely real operand such as `nP.complex(2, 0)`.

## Numeric matrices

`nP.matrix(array2d)` wraps a two-dimensional array. Read the result through its `.m` field, indexed as `.m[row][column]`; matrix objects have no `.out()` method.

```js
var a = nP.matrix([
    [2, 0],
    [0, 4]
]);
var inverse = a.invert();

var inverse00 = inverse.m[0][0];
var inverse11 = inverse.m[1][1];
nP.log(inverse00); // 0.5
nP.log(inverse11); // 0.25
```

For matrices of numbers, use `add()`, `sub()`, `mul()`, `transpose()`, and `invert()`. Each returns a matrix object. `invert()` returns a new matrix and leaves the input matrix's rows intact. Supply compatible dimensions for addition or multiplication and a nonsingular square matrix for inversion.

To solve a linear system, `solveGaussFB()` takes an **augmented matrix**: coefficient columns followed by the right-hand-side column. It returns a one-column solution matrix.

```js
// 2x + y = 5; x - y = 1
var equations = nP.matrix([
    [2, 1, 5],
    [1, -1, 1]
]);
var solution = equations.solveGaussFB();

var x = solution.m[0][0];
var y = solution.m[1][0];
nP.log(x); // 2
nP.log(y); // 1
```

`solveGaussFB()` also leaves the original rows intact.

## Complex matrices

When entries are `nP.complex()` values, use the matching methods with a `Cplx` suffix: `addCplx()`, `subCplx()`, `mulCplx()`, `invertCplx()`, and `solveGaussFBCplx()`. Use `transposeCplx()` for the **conjugate transpose**. The methods without `Cplx` are for ordinary numeric entries.

```js
var z = nP.matrix([
    [nP.complex(50, 0), nP.complex(0, 0)],
    [nP.complex(0, 0), nP.complex(0, 25)]
]);
var inverseZ = z.invertCplx();

var inverseReal = inverseZ.m[0][0].getR();
var inverseImaginary = inverseZ.m[1][1].getI();
nP.log(inverseReal);      // 0.02
nP.log(inverseImaginary); // -0.04
```

`invertCplx()` and `solveGaussFBCplx()` return new matrices without changing the input rows.

## Create and copy arrays

```js
nP.dim(
    rows,
    columns,
    initial
)
```

**Returns** a plain two-dimensional array filled with the initial value. Use `nP.dup(array2d)` to copy the rows into a new array. Wrap either result in `nP.matrix()` when you need matrix methods.

```js
var values = nP.dim(2, 2, 0);
values[0][0] = 1;

var copiedRows = nP.dup(values);
copiedRows[0][0] = 3;

var originalValue = values[0][0];
var copiedValue = copiedRows[0][0];
nP.log(originalValue); // still 1
nP.log(copiedValue);   // 3
```

`dup()` copies the array structure, not the objects stored in its cells. For complex entries, a cell in the copy still refers to the same complex object until you replace it or copy that value separately.

## Fourier transforms

`nP.FFT(samples)` takes an array of at least two finite numbers or `nP.complex()` values. Set `nP.global.tList` first to one uniformly spaced time in seconds per sample. It returns an equally long array of complex frequency bins and fills `global.fList` with their signed frequencies in hertz. `nP.invFFT(spectrum)` transforms those bins back into complex samples. You do not need to pad to a power of two. Both returned arrays have an `.out()` method that builds a numeric table for `nP.log()` or `nP.lineChart()`. A spectrum returned by `FFT()` carries the original time grid into `invFFT()`; for a separate spectrum, set a matching `tList` before using the inverse result's `.out()` method.

```js
var g = nP.global;
g.tList = g.tGen(0, 3e-3, 4);
g.fList = [];
var samples = [1, 0, 0, 0];
var spectrum = nP.FFT(samples);
var recovered = nP.invFFT(spectrum);

var magnitudeTable = spectrum.out('magnitude');
var recoveredTable = recovered.out('real');
nP.log('FFT bins:');
nP.log(magnitudeTable); // Frequency (Hz), Magnitude

nP.log('Recovered time samples:');
nP.log(recoveredTable); // Time (s), Real
```

The forward transform is unscaled; the inverse divides by the sample count. If you sampled at rate `Fs` with `N` samples, bin `k` corresponds to `k × Fs / N` hertz through Nyquist. Bins above Nyquist represent negative frequencies at `(k − N) × Fs / N`. The returned values are complex even when the input samples are real. `spectrum.out('magnitude')` returns the nonnegative bins from DC through Nyquist with their raw, unscaled magnitudes. For real voltage samples, `spectrum.out('dBV')` returns a one-sided RMS voltage spectrum in dBV, ready for a chart with `yAxisTitle: 'Amplitude (dBV)'`. DC and Nyquist use `|X[k]| / N`; other nonnegative bins use `√2 |X[k]| / N`. Zero and very small bins are shown at −80 dBV by default; set another floor with `spectrum.out('dBV', {floorDbv: -100})`. `recovered.out('real')` returns every time and real sample value. Both transforms also accept `'real'`, `'imaginary'`, or `'magnitude'`; the defaults are magnitude for FFT and real for inverse FFT. The inverse transform does not change either global list.
