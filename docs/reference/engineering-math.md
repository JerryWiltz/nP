<!-- Modified: 2026-12-06 -->
# Engineering math

Use `nP.complex()` for complex quantities such as impedance, reflection coefficients, and phasors. Use `nP.matrix()` for real or complex arrays and linear systems. These numerical functions work in the browser or Node.js. For Fourier transform signatures and sampling rules, see [Sampled waveforms and FFT](./signals.md#sampled-waveforms-and-fft).

## Complex numbers

**Signature**

```js
nP.complex(
    real,
    imaginary
)
```

The constructor takes two numeric components. Use an explicit zero for a purely real or imaginary number. Read `.x` and `.y` directly or use the getters.

**Returns** a complex object. Pass a complex operand to arithmetic methods, including for real factors such as `nP.complex(2, 0)`. Both dB methods return negative infinity at zero magnitude.

| Returned item | Value or behavior |
| --- | --- |
| `.x` | Real component. |
| `.y` | Imaginary component. |
| `.getR()` | Reads the real component. |
| `.getI()` | Reads the imaginary component. |
| `.set(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`real,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`imaginary`<br>`)` | Updates both components and returns the same object. |
| `.setR(real)` | Updates the real component and returns the same object. |
| `.setI(imaginary)` | Updates the imaginary component and returns the same object. |
| `.add(z)` | Returns a new sum. |
| `.sub(z)` | Returns a new difference. |
| `.mul(z)` | Returns a new product. |
| `.div(z)` | Returns a new quotient. |
| `.inv()` | Returns a new reciprocal. |
| `.neg()` | Returns a new negative. |
| `.copy()` | Returns a new copy. |
| `.mag()` | Returns the magnitude. |
| `.ang()` | Returns the phase in degrees. |
| `.mag20dB()` | Returns 20 times the base-10 logarithm of magnitude for an amplitude ratio. |
| `.mag10dB()` | Returns 10 times the base-10 logarithm of magnitude for a power ratio. |
| `.sinhCplx()` | Returns the complex hyperbolic sine. |
| `.coshCplx()` | Returns the complex hyperbolic cosine. |

Use a nonzero divisor for division and a nonzero value for the reciprocal. `complex()` carries numerical components. Use consistent units in your calculation.

## Matrices and array ownership

| Call | Behavior |
| --- | --- |
| `nP.matrix(rows)` | Returns a matrix object that wraps the supplied nonempty rectangular array. |
| `m.m` | Read and write entries in the backing array using zero-based row and column indices. |
| `m.set(rows)` | Replaces the receiving matrix's backing array and returns that matrix. |
| `m.dimension(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`rowCount,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`columnCount,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`initial`<br>`)` | Returns a new matrix filled with the initial value. |
| `m.copyMatrix()` | Returns a new matrix with copied row arrays. Object-valued entries still refer to the same objects. |
| `nP.dim(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`rowCount,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`columnCount,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`initial`<br>`)` | Returns a plain two-dimensional array filled with the same initial value in every cell. If that value is an object, each cell initially refers to that object. |
| `nP.dup(rows)` | Returns copied row arrays with the same entries. For an independent complex entry, use its `.copy()` method. |

Matrix arithmetic returns a new matrix. Read its values through `.m`, or pass the matrix to `nP.log()` in a browser. Use numeric methods for ordinary numbers and the matching complex methods for arrays of `nP.complex()` values.

| Operation | Real entries | Complex entries | Requirements |
| --- | --- | --- | --- |
| Add | `a.add(b)` | `a.addCplx(b)` | Equal dimensions. |
| Subtract | `a.sub(b)` | `a.subCplx(b)` | Equal dimensions. |
| Matrix multiply | `a.mul(b)` | `a.mulCplx(b)` | Columns of `a` must equal rows of `b`. |
| Transpose | `a.transpose()` | `a.transposeCplx()` | The complex method takes the conjugate transpose. |
| Invert | `a.invert()` | `a.invertCplx()` | Square, nonsingular coefficient matrix. |
| Solve a linear system | `augmented.solveGaussFB()` | `augmented.solveGaussFBCplx()` | Square, nonsingular coefficient block with exactly one appended right-hand-side column. |

The solvers return a one-column matrix in the order of the coefficient columns. The solvers and inversion leave the original rows and entries intact. Supply compatible dimensions and finite coefficients. The matrix helpers do not report a convergence status or reliably reject a singular system. Check the dimensions and verify the result against the original equations when needed.

### Complex phasor solve

Solve the single equation for current through a series impedance of 50 + j50 Ω with a 10 + j0 V source. The first column is impedance and the second is voltage.

```js
var impedance = nP.complex(50, 50);
var source = nP.complex(10, 0);
var equations = nP.matrix([[impedance, source]]);
var solution = equations.solveGaussFBCplx();
var current = solution.m[0][0]; // 0.1 - j0.1 A
nP.log(current);
```

### Chain complex matrix methods

At one frequency, two loops have self-impedances of 30 + j10 Ω and 30 − j10 Ω. They share a 10 Ω resistor, which gives both off-diagonal entries a value of −10 Ω for clockwise loop currents. A 9 V source drives the first loop. Solve the system by multiplying the inverse impedance matrix by the source voltage column.

```js
var leftImpedance = nP.complex(30, 10);
var rightImpedance = nP.complex(30, -10);
var coupling = nP.complex(-10, 0);
var leftSource = nP.complex(9, 0);
var rightSource = nP.complex(0, 0);

var impedance = nP.matrix([
    [leftImpedance, coupling],
    [coupling, rightImpedance]
]);
var voltage = nP.matrix([[leftSource], [rightSource]]);

var currents = impedance.invertCplx().mulCplx(voltage);
nP.log(currents);
```

`invertCplx()` returns a new complex matrix, so `mulCplx(voltage)` can act on that inverse immediately. The resulting column contains **0.30 − j0.10 A** for the left loop and **0.10 + j0 A** for the right loop.

## Example · Solve and verify two loop currents

*Find both clockwise loop currents in a 13 V circuit with a 4 Ω left branch, a 3 Ω right branch, and a shared 2 Ω branch. Verify the results with a DC operating-point analysis.*

```text
             R1 4 Ω
       ┌────///────●─────────┐
      +│             │         │
     13 V        R3 2 Ω     R2 3 Ω
      −│             │         │
       └─────────────●─────────┘
            I1 ↻         I2 ↻
```

The clockwise left loop passes downward through R3, and the clockwise right loop passes upward through R3. The downward current through R3 is therefore `I1 - I2`. The shared resistor contributes `-2` to each off-diagonal coefficient. The rightmost column contains the net source rise around each loop in volts.

```text
 6 I1 − 2 I2 = 13
−2 I1 + 5 I2 =  0
```

The solution is **2.50 A** in the left loop and **1.00 A** in the right loop, with **1.50 A** flowing down through R3. In the DC network, `i1` means current entering terminal 1 of the selected resistor. The terminal order in the component rows makes all three measurements positive in the directions shown.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Two-loop DC current check</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        var sourceVolts = 13;
        var leftOhms = 4;
        var rightOhms = 3;
        var sharedOhms = 2;

        var equations = nP.matrix([
            [leftOhms + sharedOhms, -sharedOhms, sourceVolts],
            [-sharedOhms, rightOhms + sharedOhms, 0]
        ]);
        var currents = equations.solveGaussFB();
        var leftCurrent = currents.m[0][0];
        var rightCurrent = currents.m[1][0];
        var sharedCurrent = leftCurrent - rightCurrent;

        var v1 = nP.V(sourceVolts);
        var r1 = nP.R(leftOhms);
        var r2 = nP.R(rightOhms);
        var r3 = nP.R(sharedOhms);
        var tee = nP.Tee();
        var tee4 = nP.Tee4();
        var ground = nP.Short();
        var network = nP.nodal(
            ['V1', v1, 1, 5],
            ['R1', r1, 1, 2],
            ['T1', tee, 3, 2, 4],
            ['R2', r2, 4, 7],
            ['R3', r3, 3, 6],
            ['X1', tee4, 6, 5, 7, 0],
            ['S1', ground, 0],
            ['out'],
            {analysis: {dc: true}}
        );

        var left = network.out('i1', {component: r1});
        var right = network.out('i1', {component: r2});
        var shared = network.out('i1', {component: r3});
        var comparison = [
            ['Branch', 'Mesh (A)', 'Nodal DC (A)'],
            ['R1', leftCurrent, left[1][1]],
            ['R2', rightCurrent, right[1][1]],
            ['R3', sharedCurrent, shared[1][1]]
        ];
        nP.lineTable({inputTable: [comparison], title: 'Branch current check', metricPrefix: 'none'});
    </script>
</body>
</html>
```
