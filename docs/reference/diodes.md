<!-- Modified: 2026-12-06 -->
# Diodes

All diode constructors return a series two-port with **port 1 at the anode** and **port 2 at the cathode**. These are nPort terminal numbers. Diode voltage is anode minus cathode, and positive diode current flows from anode to cathode.

| Constructor | Built-in model names | Analyses |
| --- | --- | --- |
| `D(options)` | `1N4148` (default), `SMS7621`, `SMS7630`, `SMV1231-079LF`, `BZX384-B4V7` | DC bias, I–V and C–V curves, small-signal S-parameters, noise, weak intermodulation, and power detection |
| `PIN(options)` | `CHARGE_STORAGE_REFERENCE` (default), `SMP1307-011LF` | DC bias, I–V curves, small-signal S-parameters and noise. Weak intermodulation for the charge-storage model only. |
| `NoiseDiode(options)` | `NC406_REFERENCE` (default) | Fixed-bias S-parameters, noise, and source ENR. |
| `diode1N4148(options)` | Legacy constructor with flat parameter options | Approximate DC bias, I–V curves, small-signal S-parameters, noise, and weak intermodulation. |

Schottky, varactor and Zener models use `D()`. Select the part through `model`. Start new general-purpose junction diode circuits with `D()`.

## Built-in and supplied model records

Catalog-based semiconductor constructors accept a built-in name or a plain record in `model`. Built-in names are case-insensitive. In a supplied record, `parameters` is required and parameter names are case-sensitive. Omitted parameters use the constructor's generic defaults. Unknown keys and invalid values are rejected.

```js
nP.global.fList = [1e9];

var namedDiode = nP.D({model: 'SMS7630', qPoint: {vd: 0}});

var model = {
    name: 'Custom Schottky',
    schematicVariant: 'schottky',
    parameters: {IS: 5e-6, N: 1.05, RS: 20, CJO: 0.14e-12, VJ: 0.34, M: 0.4, EG: 0.69}
};
var customDiode = nP.D({model: model, qPoint: {vd: 0}});
```

The supplied values illustrate the record format. Use characterized values for the intended device. Use SI units and specify `TNOM` in kelvin and `EG` in electronvolts. The constructor selects the device equations and uses them for both forms. A supplied record works immediately without adding it to the catalog, rebuilding the library, or fetching any `source` URL. Supply model data as JavaScript fields. A SPICE text card or subcircuit must be translated to supported fields first.

Read resolved values from `device.model.parameters`. You can pass the complete `device.model` record back to the same constructor. Construct a new device to apply edits. Optional text fields such as `manufacturer`, `source`, and `package` record provenance. Package elements must use each family's supported fields.

## Junction, Schottky, varactor, and Zener diodes

**Signature**

```js
nP.D({
    model,
    qPoint,
    bias,
    temperature,
    fList
})
```

All options are optional.

| Option | Default | Meaning |
| --- | --- | --- |
| `model` | `'1N4148'` | Built-in name or supplied record. |
| `qPoint` | `{vd: 0.6}` | Terminal bias in volts for the device's small-signal response. Set `vd: 0` for zero bias or a negative value for reverse bias. |
| `bias` | `{vd: {start: 0, stop: 0.8, points: 201}}` | Default I–V sweep. Use an increasing voltage interval and at least two points. |
| `temperature` | `nP.global.Temp` | Positive device temperature in kelvin. |
| `fList` | `nP.global.fList` | Nonempty list of frequencies in Hz. Frequencies must be finite and nonnegative. |

A supported externally biased network can solve the device's DC operating point and then use it for RF, noise, and weak intermodulation. A constructor Q point supplies no physical voltage source to the network. See [Networks and analyses](./networks.md#request-an-analysis).

**Returns** an [nPort](./nport-results.md) with the following device fields.

| Call or property | Result |
| --- | --- |
| `device.ivTable({vd: {start, stop, points}})` | Terminal voltage in V and signed terminal current in A. Omitted values use the constructor's I–V sweep. |
| `device.cvTable({vr: {start, stop, points}})` | Reverse voltage magnitude in V, depletion capacitance and low-frequency terminal capacitance in F. Defaults to 0–10 V in 201 points. The interval must be increasing and nonnegative with at least two points. |
| `device.qPoint` | Terminal voltage `vd`<br>Terminal current `id`<br>`junctionVoltage`<br>`junctionCurrent`<br>`temperature` |
| `device.bias` | Separate record with the same operating-point values. |
| `device.model` | Resolved model record. |
| `device.smallSignal` | Conductance, resistances, and junction, diffusion, package and terminal capacitance values at the device bias. |

Curve methods leave the RF bias unchanged. Use `curve.out()` to select measurements and display units. See [Device curve methods](./output-units-and-curves.md#device-curve-methods).

The varactor record includes package parasitics. For the Zener record, use reverse bias to study breakdown and set the I–V sweep to include negative terminal voltages. Its noise model includes classical shot noise, thermal noise from applicable resistances, and optional flicker noise. Avalanche excess noise requires a separate model.

### Custom `D()` parameters

| Parameter | Generic default | Meaning |
| --- | --- | --- |
| `IS`<br>`N` | `1e-14` A<br>`1` | Positive saturation current and emission coefficient. |
| `BV`<br>`IBV`<br>`NBV` | `Infinity` V<br>`1e-3` A<br>`1` | Positive reverse breakdown magnitude, current, and emission coefficient. `BV: Infinity` disables breakdown. |
| `RS` | `0` Ω | Junction series resistance. |
| `CJO`<br>`VJ`<br>`M`<br>`FC` | `0` F<br>`1` V<br>`0.5`<br>`0.5` | Zero-bias depletion capacitance, positive junction potential, nonnegative grading coefficient, and forward continuation coefficient in [0, 1). |
| `TT` | `0` s | Transit time for diffusion charge. |
| `EG`<br>`XTI`<br>`TNOM` | `1.11` eV<br>`3`<br>`300.15` K | Activation energy, saturation-current temperature exponent, and positive nominal temperature. `XTI` may be negative. |
| `KF`<br>`AF` | `0`<br>`1` | Flicker noise coefficient and current exponent. |

Except where specified, values must be finite and nonnegative. At the record level, `leakageResistance` is positive Ω and defaults to `Infinity`. It shunts the terminal branch outside `RS`. In `packageParameters`, `seriesInductance` (H) is in series with the parallel combination of `parallelCapacitance` (F) and the junction with `RS`. Both default to zero and require finite nonnegative values. `schematicVariant` may be `'schottky'`, `'varactor'`, or `'zener'`. Omit it for the ordinary junction symbol. The choice affects drawing only.

## PIN diodes

**Signature**

```js
nP.PIN({
    model,
    region,
    qPoint,
    bias,
    temperature,
    fList
})
```

**Returns** an [nPort](./nport-results.md) with the following device fields.

| Returned item | Value or behavior |
| --- | --- |
| `.qPoint` | Fixed operating point. |
| `.bias` | Separate record with the same operating-point values. |
| `.model` | Resolved PIN model record. |
| `.smallSignal` | Linearized RF quantities at the fixed bias. |
| `.ivTable(sweep)` | Voltage and current curve. Omit the sweep to use the constructor interval. |

All options are optional. `fList` defaults to `nP.global.fList`. `qPoint` uses `{vd}` in terminal volts. `bias` uses `{vd: {start, stop, points}}` in volts with an increasing interval and at least two points. `device.ivTable({vd: {start, stop, points}})` returns terminal voltage and signed current in V and A. The curve does not change the operating point. Inspect `device.qPoint` for bias and `device.smallSignal` for the RF model state.

| Option or behavior | Charge storage | Selected region |
| --- | --- | --- |
| Built-in model | `CHARGE_STORAGE_REFERENCE`, generic numerical reference | `SMP1307-011LF`, nominal part equivalent |
| `region` | `'automatic'` by default | `'forward'` by default or `'reverse'` |
| Default `qPoint.vd` | 0.8 V | 0.8 V forward, 0 V reverse |
| Default I–V sweep | −5 to 1.2 V, 201 points | `VI` to 1.1 V forward, −20 to 0 V reverse, 201 points |
| `temperature` | Record's reference temperature by default, 298.15 K for the built-in. Accepts positive kelvin. | Must equal the record's reference temperature, 300.15 K for the built-in. |
| Frequency and bias range | Nonnegative frequencies. Use positive frequencies when flicker noise is enabled. External DC sets the charge-storage bias. | The built-in requires analysis frequencies from 10 MHz to 3 GHz. Forward RF bias must be 20 µA to 100 mA. Reverse terminal voltage must be nonpositive. External DC must stay in the selected region. |
| Nonlinear RF | Direct weak charge-storage intermodulation | Small-signal RF and approximate thermal noise only |

For a custom charge-storage record use `modelType: 'charge-storage'`. It requires positive `W` (m), `TAU` (s), `REPI` (Ω), and `RLIM` (Ω), with `RLIM < REPI`.

| Charge-storage parameters | Generic defaults |
| --- | --- |
| `IS`<br>`N`<br>`RS` | `1e-14` A<br>`1`<br>`0` Ω |
| `IKF`<br>`IKNEE`<br>`IKMODEL` | `Infinity` A<br>`Infinity` A<br>`1` (ADS/PSpice law). Use `2` for the HSPICE/ngspice law. |
| `BV`<br>`IBV`<br>`RP` | `Infinity` V<br>`0.001` A<br>`1e9` Ω |
| `CJO`<br>`VJ`<br>`M`<br>`FC` | `0` F<br>`1` V<br>`0`<br>`0.5` |
| `EG`<br>`XTI`<br>`KF`<br>`AF`<br>`FFE` | `1.11` eV<br>`3`<br>`0`<br>`1`<br>`1` |

For a custom selected-region record use `modelType: 'selected-region'`, positive `VI` (V), `RR` (Ω), and `TAU` (s), and an `operatingRange` with positive, increasing `minFrequency` and `maxFrequency` (Hz) and `minForwardCurrent` and `maxForwardCurrent` (A). Its optional parameters are `IS` (1e-14 A), `N` (1), `RS` and `RRF` (0 Ω), `CJO` (0 F), `VJ` (1 V), and `M` and `FC` (0.5 each). Keep forward sweeps at or above `VI` and reverse sweeps at or below 0 V.

PIN model values are finite and nonnegative unless stated otherwise. `IS`, `N`, and `VJ` are positive, as are `IKF`, `IKNEE`, `BV`, `IBV`, and `RP` where supported. `IKF`, `IKNEE`, and `BV` also accept `Infinity`. Both models require `0 ≤ FC < 1`. Both accept a record-level `referenceTemperature` (K) and `packageParameters` containing `seriesInductance` (H) and `parallelCapacitance` (F). Only selected-region records accept `middleCapacitance` (F). Package values default to zero. These models do not simulate large-signal switching or self-heating.

## Avalanche noise diode

**Signature**

```js
nP.NoiseDiode({
    model,
    temperature,
    fList
})
```

**Returns** an [nPort](./nport-results.md) with the following device fields.

| Returned item | Value or behavior |
| --- | --- |
| `.qPoint` | Fixed reverse current and temperature. The terminal voltage is `null`. |
| `.model` | Resolved avalanche noise model record. |
| `.noiseTable(options)` | Source noise measurements across the construction frequency grid. |

The default `NC406_REFERENCE` is a research fit for 16.7 mA reverse current, 300 K, and 2–40 GHz. `fList` defaults to `nP.global.fList`. Use a frequency list within the fit band. `temperature` defaults to and must equal the record's reference temperature. The constructor represents the hot state at that fixed bias. External DC solving, power detection, and deterministic intermodulation are unsupported.

| `noiseTable()` option | Default and meaning |
| --- | --- |
| `coldTemperature` | 290 K. Used to calculate excess noise ratio (ENR). Use a nonnegative value below the hot noise temperature. |
| `referenceTemperature` | 290 K. Must be positive. |

| Returned column | Unit |
| --- | --- |
| Frequency | Hz |
| Excess noise ratio | dB |
| Hot noise temperature | K |
| Available noise density | dBm/Hz |
| Noise density delivered to the reference impedance | dBm/Hz |
| Source reflection magnitude | Dimensionless |

A custom record requires the following.

| Field | Units and constraints |
| --- | --- |
| `parameters.depletionResistance`<br>`parameters.driftResistance` | Positive Ω |
| `parameters.driftCapacitance` | Positive F |
| `parameters.avalancheFrequency` | Positive Hz |
| `parameters.transitTime` | Positive s |
| `parameters.biasCurrent` | Positive reverse current magnitude in A |
| `noiseFit` | Positive `referenceFrequency`, `kneeFrequency`, `minFrequency`, and `maxFrequency` in Hz. Use an increasing band, an in-band knee, and exactly three finite `coefficientsDb`. |

Optional `parameters.leadInductance` (H), `packageCapacitance` (F), and `seriesResistance` (Ω) default to zero. `parameters.avalancheLengthRatio` defaults to 0.5. The record-level `referenceTemperature` defaults to 300.15 K. Supply a characterized impedance and noise fit for the intended bias and temperature.

The three `coefficientsDb` values `[c0, c1, c2]` describe the avalanche noise multiplier in dB. The implementation evaluates `c0 + c1 * ln(f / referenceFrequency) + c2 * max(ln(f / kneeFrequency), 0)²`, using natural logarithms and frequency in Hz. `noiseTable()` computes source ENR from the resulting hot noise temperature as `10 * log10((hot - cold) / reference)`.

## Legacy `diode1N4148()` options

This constructor accepts a flat options object alongside the usual `fList` in Hz. `device.ivTable(start, stop, points)` returns `vD` (V) and `iD` (A). Inspect `device.diode.bias` for its bias and small-signal values.

| Options | Defaults |
| --- | --- |
| `is`<br>`n`<br>`rs` | `2.75e-11` A<br>`2`<br>`0.568` Ω |
| `cj0`<br>`vj`<br>`m`<br>`tt` | `4e-12` F<br>`0.75` V<br>`0.5`<br>`4e-9` s |
| `leakageResistance` | `4e9` Ω |
| `breakdownVoltage`<br>`breakdownCurrent`<br>`breakdownSoftness` | `100` V<br>`100e-6` A<br>`2` V |
| `biasVoltage`<br>`temperatureK` | `0` V<br>`nP.global.Temp` |
| `ivStart`<br>`ivStop`<br>`ivPoints` | `-110` V<br>`1` V<br>`401` |

## Example · Schottky power detector

*Show the detected DC voltage across a 10 kΩ load as available 1 GHz input power rises from −90 to −60 dBm. Compare driving the Schottky detector directly with putting a 3 dB attenuator ahead of it.*

The input coupling capacitor blocks DC, the choke provides a DC return for the anode, and the output capacitor bypasses RF across the load. The table and plot report the DC change from the RF-off baseline in microvolts. Keep the power sweep in the weak-signal range. See [Detection options](./networks.md#detection-options) and [Detection selectors](./network-output.md#detection-selectors).

The detector is a one-port and can be the final stage in `cascade()`. Set `outputPath: 'p2'` to measure across its internal `load` and `ground` nodes when it is the second stage. The excitation still goes to external port 1 of the cascade, at the attenuator input. At −60 dBm available input, expect **2.31 µV** when driven directly and **1.16 µV** with the pad. In this square-law regime, the voltage change is proportional to RF power, so the 3 dB pad gives about 0.501 times the direct result.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Schottky power detector</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var d1 = nP.D({model: 'SMS7630', qPoint: {vd: 0}, temperature: 300.15});
        var c1 = nP.C(1e-9);
        var c2 = nP.C(100e-12);
        var l1 = nP.L(1e-6);
        var r1 = nP.R(10e3);
        var tee = nP.Tee();
        var ground = nP.Short();
        var pad = nP.Attn(3);

        var powers = {start: -90, stop: -60, points: 7};
        var detection = {
            frequencyHz: 1e9,
            inputPowerDbm: powers,
            inputPort: 1,
            outputNodes: ['load', 'ground']
        };
        var detector = nP.nodal(
            ['C1', c1, 'rf', 'input'],
            ['T1', tee, 'choke', 'input', 'anode'],
            ['L1', l1, 'choke', 'return'],
            ['S1', ground, 'return'],
            ['D1', d1, 'anode', 'cathode'],
            ['T2', tee, 'cathode', 'load', 'bypass'],
            ['R1', r1, 'load', 'ground'],
            ['S2', ground, 'ground'],
            ['C2', c2, 'bypass', 'capGround'],
            ['S3', ground, 'capGround'],
            ['out', 'rf'],
            {analysis: {detection: detection}}
        );

        var cascadeDetection = {...detection, outputPath: 'p2'};
        var attenuatedDetector = nP.cascade(pad, detector, {analysis: {detection: cascadeDetection}});

        var direct = detector.out('deltaVoltageuV', {label: 'Direct input'});
        var throughPad = attenuatedDetector.out('deltaVoltageuV', {label: 'Through 3 dB pad'});
        nP.lineTable({inputTable: [direct], title: 'RF-induced DC output', metricPrefix: 'none'});
        nP.lineChart({inputTable: [direct, throughPad], title: 'Schottky detector comparison',
            xAxisTitle: 'Available input power (dBm)', yAxisTitle: 'Detected DC change (µV)',
            metricPrefix: 'none'});
    </script>
</body>
</html>
```
