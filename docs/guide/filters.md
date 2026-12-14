<!-- Modified: 2026-12-06 -->
# Filters

The low-pass helpers calculate a Chebyshev prototype, scale it to component values, and build a two-port filter. Set the analysis frequencies before creating the final n-port.

## A ready-to-run low-pass filter

`nP.lpfGen()` defaults to a **50 Ω C-L-C low-pass filter**: 16.418 pF shunt, 45.654 nH series, 16.418 pF shunt. It returns an [nPort object](./nport-object.md), so you can call `.out(...)` or connect it to other two-ports.

```js
nP.global.fList = nP.global.fGen(10e6, 1e9, 51);

var filter = nP.lpfGen();
var response = filter.out('s11dB', 's21dB');

nP.lineChart({
    inputTable: [response],
    title: 'Default low-pass filter',
    metricPrefix: 'giga'
});
```

## Choose the Chebyshev order

```js
nP.chebyLPNsec(
    passFreq = 0.2,
    rejectionFreq = 1.5,
    rippleDb = 0.1,
    rejectionDb = 30
)
```

**Returns** the integer section count. Use the same units for both frequencies, with the rejection frequency above the passband frequency. Ripple and rejection are in dB.

```js
var sections = nP.chebyLPNsec(0.2e9, 1.5e9, 0.1, 30);
nP.log(sections);
```

## Calculate prototype and components

```js
nP.chebyLPgk(
    sections = 3,
    rippleDb = 0.1
)
```

**Returns** the normalized `g` values, including source and load.

```js
nP.chebyLPLCs(
    gValues,
    cutoffHz = 200e6,
    impedanceOhms = 50
)
```

**Returns** `[source Ω, shunt C F, series L H, …, load Ω]`. The prototype defaults to three sections with 0.1 dB ripple.

```js
var gValues = nP.chebyLPgk(3, 0.1);
var values = nP.chebyLPLCs(gValues, 200e6, 50);

nP.log(gValues);
nP.log(values);
```

The first and last values are source and load resistances. They are design endpoints; `lpfGen()` uses the internal C/L values to make the filter n-port.

## Build a filter from your values

```js
nP.lpfGen(
    values,
    options = {}
)
```

**Returns** a two-port nPort. Supply a prototype array or omit it to use the default filter. Set `options.fList` to use a separate frequency grid.

Pass the scaled array directly to `lpfGen()`. The function copies its input;
the original values are preserved and can be reused or frozen. The array must
contain source and load resistances and at least one shunt capacitor. Every
entry must be a finite positive number. Invalid entries are reported by index
and electrical role before the filter is constructed.

```js
nP.global.fList = nP.global.fGen(10e6, 1e9, 51);

var gValues = nP.chebyLPgk(3, 0.1);
var values = nP.chebyLPLCs(gValues, 200e6, 50);
var filter = nP.lpfGen(values);

var response = filter.out('s21dB');
nP.lineChart({
    inputTable: [response],
    title: 'Designed Chebyshev low-pass',
    metricPrefix: 'giga'
});
```

`lpfGen()` alternates shunt capacitors and series inductors, starting with a shunt capacitor. For an arbitrary topology, construct individual [lumped components](./lumped-components.md) and connect them with `nP.nodal()`.
