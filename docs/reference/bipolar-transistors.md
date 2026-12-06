<!-- Modified: 2026-12-06 -->
# Bipolar transistors

**Signature**

```js
nP.NPN({
    model,
    configuration,
    qPoint,
    bias,
    temperature,
    fList
})
nP.PNP({
    model,
    configuration,
    qPoint,
    bias,
    temperature,
    fList
})
```

Both constructors return a three-port with **1 base, 2 collector, 3 emitter** and use the modified Gummel–Poon equations. These are nPort terminal numbers. The `configuration` option selects the variables for setting the bias and tracing DC curves. Wire the three RF terminals in the circuit to select which terminal is common.

| Option | Default | Meaning |
| --- | --- | --- |
| `model` | `'2N3904'` for NPN, `'2N3906'` for PNP | Built-in part name or supplied model record. NPN also offers `'BFR93A'` with package inductance and capacitance. |
| `configuration` | `'commonEmitter'` | Also accepts `'commonBase'` and `'commonCollector'`. |
| `qPoint` | See the bias table below. | Current in A and voltage in V for the fixed operating point. In a supported externally biased network, the solver uses the circuit to determine the operating point. |
| `bias` | See the bias table below. | Default I–V curve intervals. Specify each interval as `{start, stop, points}`. |
| `temperature` | `nP.global.Temp` | Positive device temperature in kelvin. |
| `fList` | `nP.global.fList` | Nonempty list of finite, nonnegative frequencies in Hz. |

## Operating point and I–V curves

**Returns** an [nPort](./nport-results.md) with the following device fields.

| Returned item | Value or behavior |
| --- | --- |
| `.qPoint` | Fixed operating point of the constructed device. |
| `.bias` | Separate record with the same operating-point values. |
| `.model` | Resolved model record. |
| `.smallSignal` | Linearized conductance, capacitance, and terminal resistance at the fixed bias. |
| `.ivTable(sweep)` | I–V curve table. Omit the sweep to use the constructor intervals. |

The table gives NPN defaults. For PNP, reverse the signs of the currents and voltages, including the sweep stop values. The three configurations keep the same port numbering.

| Configuration | Default `qPoint` | Default `bias` intervals | Current shown by `ivTable()` |
| --- | --- | --- | --- |
| `commonEmitter` | `{ib: 20e-6, vce: 5}` | `ib` 0 to 50 µA in 6 steps, `vce` 0 to 10 V in 201 points | Collector current |
| `commonBase` | `{ie: 2e-3, vcb: 5}` | `ie` 0 to 5 mA in 6 steps, `vcb` 0 to 10 V in 201 points | Collector current |
| `commonCollector` | `{ib: 20e-6, vce: 5}` | `ib` 0 to 50 µA in 6 steps, `vce` 0 to 10 V in 201 points | Emitter current |

Use at least two points per interval. Sweep limits increase for NPN and decrease for PNP. Current and `vce` must be nonnegative for NPN and nonpositive for PNP. `vcb` can cross zero. `ib` and `ic` are currents entering the base and collector. `ie` is the current leaving the emitter. In network output, `i3` is the current entering the emitter. `vbe`, `vce`, and `vcb` mean base minus emitter, collector minus emitter, and collector minus base respectively.

`device.ivTable()` uses the constructor's `bias` intervals. Pass the same interval keys to override them for one call. The first column is voltage in V, followed by one current column in A per stepped bias current. The method leaves the RF operating point unchanged. For display units and labels on stepped curves, see [Device curve methods](./output-units-and-curves.md#device-curve-methods).

```js
var q1 = nP.PNP({model: '2N3906', qPoint: {ib: -20e-6, vce: -5}});
var curves = q1.ivTable({
    ib: {start: 0, stop: -40e-6, points: 5},
    vce: {start: 0, stop: -8, points: 81}
});
```

For an externally biased network, read the solved point with `network.out('icmA', 'vce', {component: q1})`. The network solves each device placement and uses that bias for the combined S-parameters, noise, and weak intermodulation. The original constructor object retains its own operating point. See [Network output](./network-output.md#dc-selectors).

Noise includes base and collector shot noise, thermal noise from terminal resistances, and optional base flicker noise. Weak intermodulation uses local current and charge derivatives around the operating point. It does not model compression or large-signal switching. See the [NPN constructor technical note](../tech-notes-npn-constructor.md) for the model equations.

## Supplied model records

Use a built-in name or supply a plain record containing `parameters`. A record uses the same equations and validation as a built-in model, with no catalog registration, rebuild, or source download. The `NPN()` or `PNP()` constructor determines polarity. Use positive model parameters where indicated even for PNP. Optional provenance fields are `name`, `manufacturer`, `material`, `structure`, `mathematicalModel`, `modelVersion`, `source`, `leakageSource`, and `package`. The default name is `'custom'`.

```js
var model = {
    name: 'Custom NPN',
    parameters: {IS: 1e-15, BF: 150, VAF: 80, CJE: 4e-12, CJC: 3e-12}
};
var q1 = nP.NPN({model: model});
```

Use characterized data for the intended part. The example values illustrate the format. Unknown keys are rejected. Read resolved parameters and package rows from `device.model`, which you can pass back to the same constructor. Construct a new device to apply parameter changes.

### Gummel–Poon parameters

These defaults apply to omitted parameters in supplied records. Parameter names are case-sensitive. Values must be finite and nonnegative unless the table specifies another range.

| Parameter | Generic default | Meaning and range |
| --- | --- | --- |
| `IS` | 1e-16 A | Positive transport saturation current. |
| `BF`<br>`BR` | 100<br>1 | Positive forward and reverse current gains. |
| `NF`<br>`NR`<br>`NE`<br>`NC` | 1<br>1<br>1.5<br>2 | Positive transport and leakage emission coefficients. |
| `VAF`<br>`VAR` | Infinity V | Positive forward and reverse Early voltages. Infinity disables the corresponding effect. |
| `IKF`<br>`IKR` | Infinity A | Positive forward and reverse high-injection knee currents. Infinity disables the corresponding effect. |
| `ISE`<br>`ISC` | 0 A each | Base–emitter and base–collector leakage saturation currents. |
| `RB`<br>`RC`<br>`RE` | 0 Ω each | Base, collector, and emitter series resistances. |
| `CJE`<br>`CJC` | 0 F each | Zero-bias base–emitter and base–collector depletion capacitances. |
| `VJE`<br>`VJC` | 0.75 V each | Positive junction potentials. |
| `MJE`<br>`MJC`<br>`FC` | 0.33<br>0.33<br>0.5 | Grading and forward continuation coefficients in [0, 1). |
| `TF`<br>`TR` | 0 s each | Forward and reverse transit times. |
| `XTF`<br>`VTF`<br>`ITF` | 0<br>Infinity V<br>Infinity A | Forward transit-time correction factor, positive voltage scale, and current scale. `VTF` and `ITF` accept Infinity. nPort's default `ITF` disables the `XTF` correction. Supply it explicitly when transcribing a SPICE card that uses the correction. |
| `XTI`<br>`XTB` | 3<br>0 | Saturation-current and gain temperature exponents. May be negative. |
| `EG`<br>`TNOM` | 1.11 eV<br>300.15 K | Activation energy and positive nominal temperature. Convert a SPICE Celsius value to kelvin before use. |
| `KF`<br>`AF` | 0<br>1 | Base flicker-noise coefficient and current exponent. |

### Package rows

Optional `inductors` and `capacitors` default to empty arrays. Give each row as `[nodeA, nodeB, value]`, using distinct integer package nodes 0–10 and a positive finite value in H or F.

| Package nodes | Connection |
| --- | --- |
| 0, 1, 2 | External base, collector, emitter |
| 3, 4, 5 | Outer contacts of `RB`, `RC`, `RE`, respectively |
| 6, 7, 8 | Intrinsic base, collector, emitter |
| 9, 10 | Additional outer base and emitter package nodes |

These indices belong to the model record. With no lead inductors, the package joins 0–3–9, 1–4, and 2–5–10. If inductors are supplied, their DC shorts must form exactly those same groups and leave intrinsic nodes separate. Capacitors open for DC.

## Example · 2N3904 divider-bias amplifier

*With a 12 V supply and a 100 kΩ / 22 kΩ base divider, show the solved collector current and collector–emitter voltage and the RF gain at that bias.*

The 2.2 kΩ collector resistor and 1 kΩ emitter resistor help set the operating point. The emitter bypass capacitor reduces RF feedback through the emitter resistor. The input and output coupling capacitors keep the external RF ports out of the DC bias path.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>2N3904 divider-bias amplifier</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = nP.global.fGen(1e6, 100e6, 51);

        var q1 = nP.NPN({model: '2N3904'});
        var v1 = nP.V(12);
        var r1 = nP.R(100e3);
        var r2 = nP.R(22e3);
        var r3 = nP.R(2.2e3);
        var r4 = nP.R(1e3);
        var c1 = nP.C(10e-9);
        var c2 = nP.C(10e-9);
        var c3 = nP.C(10e-9);
        var c4 = nP.C(10e-9);
        var tee = nP.Tee();
        var tee4 = nP.Tee4();
        var ground = nP.Short();

        var amplifier = nP.nodal(
            ['C1', c1, 1, 10],
            ['X1', tee4, 11, 10, 12, 13],
            ['R1', r1, 14, 11],
            ['R2', r2, 12, 15],
            ['S1', ground, 15],
            ['Q1', q1, 13, 20, 30],
            ['T1', tee, 21, 20, 22],
            ['R3', r3, 23, 21],
            ['C2', c2, 22, 2],
            ['T2', tee, 30, 31, 32],
            ['R4', r4, 31, 33],
            ['S2', ground, 33],
            ['C3', c3, 32, 34],
            ['S3', ground, 34],
            ['X2', tee4, 24, 14, 23, 26],
            ['V1', v1, 24, 25],
            ['S4', ground, 25],
            ['C4', c4, 26, 27],
            ['S5', ground, 27],
            ['out', 1, 2],
            {analysis: {dc: true}}
        );

        var bias = amplifier.out('icmA', 'vce', {component: q1, label: 'Q1'});
        var response = amplifier.out('s21dB');
        nP.lineTable({inputTable: [bias], title: 'Solved bias', metricPrefix: 'none'});
        nP.lineChart({inputTable: [response], title: 'RF gain at the solved bias',
            metricPrefix: 'mega', xAxisTitle: 'Frequency (MHz)', yAxisTitle: 'S21 (dB)'});
    </script>
</body>
</html>
```
