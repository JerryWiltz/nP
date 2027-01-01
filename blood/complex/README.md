<!-- Modified: 2026-12-31 -->
# Complex arithmetic for Blood

The `complex` package uses only the Blood standard library. It works independently
of nP's RF settings. Tested with Blood 0.0.28 and Clang 19.

Add `Dep { name: "complex" }` to the consuming workspace member's `deps` list.
This example calculates the reflection coefficient of a 50 + 50i Ω load
with a 50 Ω reference.

```blood
namespace example

test "load reflection" {
    let load = complex.Complex.new(50.0, 50.0)
    let reference = complex.Complex.new(50.0, 0.0)
    let gamma = load.sub(reference).div(load.add(reference))?
    assert (try load.div(reference.sub(reference))).is_err()
    assert (gamma.x - 0.2).abs() < 1.0e-12
    assert (gamma.y - 0.4).abs() < 1.0e-12
}
```

## API

Each `Complex` stores two public `f64` fields, real `x` and imaginary `y`.
Assignment copies the value. Assign fields directly to change a copy.
All arithmetic returns new values.

| Expression | Result |
| --- | --- |
| `Complex.new(x, y)` | Cartesian value x + iy |
| `Complex.from_polar(r, theta)` | r times (cos θ + i sin θ), with θ in radians |
| `z.add(w)`, `z.sub(w)`, `z.mul(w)`, `z.div(w)?` | Sum, difference, product, quotient |
| `z.inv()?`, `z.neg()`, `z.conj()` | Reciprocal, negative, conjugate |
| `z.mag()` | Magnitude using `hypot` |
| `z.phase()`, `z.ang()` | Principal angle in radians or nP degrees, respectively |
| `z.mag10_db()`, `z.mag20_db()` | 10 or 20 times the base-10 logarithm of magnitude |
| `z.sinh()`, `z.cosh()` | Complex hyperbolic sine and cosine |

Phase follows `atan2(y, x)`, including signed zeros. At (+0, +0) the angle
is zero and both decibel results are negative infinity. Division normalizes
the divisor before squaring. Both `div` and `inv` declare `fails { DivisionByZero }`.
A divisor with two zero components (including signed zeros) raises
`complex.DivisionByZero`. Use `?` to propagate the error from a test or a
function declaring `fails { complex.DivisionByZero }`. Use `try` to receive a
`Result` and handle the error locally. With a nonzero divisor, any nonfinite
component in either operand gives two NaNs. Other operations
follow the underlying floating-point operations. Extreme products and
hyperbolic functions can overflow.

## Verification

From `blood/`, run `blood check`, `blood lint`, `blood test` and
`blood test --engine native`. Tests mirror the JavaScript arithmetic cases
in [math.test.js](../../test/math.test.js) and check independent identities
at extreme scales. Component comparisons use the larger of absolute and
relative tolerances of 1e-12. Tiny reciprocals and magnitudes are rescaled
before comparison. Exact and special-value assertions use no tolerance.
