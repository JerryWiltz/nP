<!-- Modified: 2026-12-31 -->
# Complex matrices for Blood

The `matrix` package stores dense matrices in one row-major vector of
`complex.Complex` values. Each entry has two `f64` components. Add both
`Dep { name: "matrix" }` and `Dep { name: "complex" }` to a consumer's
workspace dependencies to construct entries directly.

## Solve for node voltages

For a two-node admittance matrix Y in siemens and injected currents I in
amperes, solve Y V = I. The second node has a shunt susceptance of 1 S.

```blood
namespace example

test "two node voltages" {
    let y = matrix.Matrix.new(2, 2, [
        complex.Complex.new(2.0, 0.0), complex.Complex.new(-1.0, 0.0),
        complex.Complex.new(-1.0, 0.0), complex.Complex.new(2.0, 1.0)
    ])?
    let currents = matrix.Matrix.new(2, 1, [
        complex.Complex.new(1.0, 0.0),
        complex.Complex.new(0.0, 0.0)
    ])?
    let volts = y.solve(currents)?
    let v2 = volts.get(1, 0)?
    assert (v2.x - 3.0 / 13.0).abs() < 1.0e-12
    assert (v2.y + 2.0 / 13.0).abs() < 1.0e-12
}
```

## Public operations

| Expression | Result |
| --- | --- |
| `Matrix.new(rows, cols, move entries)?` | Takes ownership of a flat vector in row order |
| `Matrix.zeros(rows, cols)?`, `Matrix.identity(n)?` | Zero or identity matrix |
| `a.rows()`, `a.cols()` | Dimensions as `u64` |
| `a.get(i, j)?`, `a.set(i, j, z)?` | Read or write one zero-based entry |
| `a.clone()` | Independent copy |
| `a.add(b)?`, `a.sub(b)?` | Elementwise sum or difference of equal shapes |
| `a.mul(b)?` | Matrix product with matching inner dimensions |
| `a.transpose()` | Exchange rows and columns |
| `a.adjoint()` | Conjugate transpose, like JavaScript `transposeCplx()` |
| `a.solve(b)?` | Solve A X = B with one or more columns of B |
| `a.invert()?` | Solve A X = identity |

Only `set` modifies an existing matrix. Use `solve` when only X is needed.
The solver works on private copies, selects the largest remaining pivot
magnitude in each column and eliminates all right-hand sides together.
Pass the coefficient matrix and right-hand sides separately.

## Errors and precision

Use `?` to propagate `matrix.Error` or handle it locally. Dimensions must
be positive and the entry count must match the shape (`InvalidShape`).
Other errors include `OutOfBounds`, `DimensionMismatch` and `NotSquare`.
A zero pivot after row selection yields `Singular`. A nonfinite pivot
candidate or quotient yields `NonFinite`. Ordinary arithmetic uses floating-point
propagation. The solver does not estimate conditioning. Roundoff can leave
small nonzero pivots even in mathematically singular systems.

From `blood/`, run `blood check`, `blood lint`, `blood test` and
`blood test --engine native`. Tested with Blood 0.0.28 and Clang 19.
Tests cover the [JavaScript reference cases](../../test/math.test.js),
row swaps and residuals. Approximate checks use the larger of 1e-12 absolute
and 1e-12 relative tolerance per component. Exact comparisons cover stored
values, dimensions and errors.
