<!-- Modified: 2026-12-06 -->
# Field-effect transistors

**Signature**

```js
nP.NJF({
    model,
    qPoint,
    bias,
    temperature,
    fList
})
nP.PJF({
    model,
    qPoint,
    bias,
    temperature,
    fList
})
nP.NMOS({
    model,
    qPoint,
    bias,
    temperature,
    fList,
    body
})
nP.PMOS({
    model,
    qPoint,
    bias,
    temperature,
    fList,
    body
})
nP.MESFET({
    model,
    qPoint,
    bias,
    temperature,
    fList
})
nP.HEMT({
    model,
    qPoint,
    bias,
    temperature,
    fList
})
```

All options are optional. The terminal order is **1 gate, 2 drain, 3 source**. MOSFETs can expose **4 body**. These are nPort terminals.

| Constructor | Default model | Other built-in models | Default `qPoint` in V |
| --- | --- | --- | --- |
| `NJF()` | `MMBF5457LT1` | | `{vgs: -1, vds: 10}` |
| `PJF()` | `MMBFJ175LT1` | | `{vgs: 1, vds: -10}` |
| `NMOS()` | `DMN55D0UT` | | `{vgs: 1.5, vds: 5, vbs: 0}` |
| `PMOS()` | `DMP58D0SV`, one channel of the dual device | | `{vgs: -2.6, vds: -5, vbs: 0}` |
| `MESFET()` | `SPICE3_REFERENCE`, numerical reference | `NE760`, published Statz model | `{vgs: -0.5, vds: 2}` |
| `HEMT()` | `ATF35143_DIE` | `ATF35143`, SC-70 package | `{vgs: -0.6, vds: 2}` |

For a custom MOSFET, the default `vgs` is ±(`abs(VTO) + 0.5`) V, with the sign set by the constructor. `vgs`, `vds`, and `vbs` are gate, drain, and body voltage relative to the source. Device terminal currents are signed and positive into the device. The source current of a three-terminal MOSFET includes the body return.

## Bias, curves, and RF analysis

| Option | Meaning |
| --- | --- |
| `model` | Built-in name or plain model record. See [Supplied models](#supplied-models). |
| `qPoint` | Fixed terminal bias in volts. When the circuit supplies external bias, nPort can solve the operating point for each placement and use it for RF. A constructor Q point supplies no physical source to the network. |
| `bias` | Default curve intervals `{vgs: {start, stop, points}, vds: {start, stop, points}}`. MOSFETs also accept a constant `vbs` in volts, defaulting to zero. |
| `temperature` | Positive kelvin, defaulting to `nP.global.Temp`. Changes electrical quantities and noise for JFETs and MOSFETs. For MESFET and HEMT, electrical parameters stay at the 300.15 K reference and the setting affects noise. |
| `fList` | Nonempty list of finite RF frequencies in Hz, defaulting to `nP.global.fList`. HEMT requires strictly positive frequencies. Other families accept nonnegative frequencies. |

`device.ivTable()` returns a voltage column in V and one signed drain-current column in A per gate step. To override the constructor's sweep for one call, pass the same keys as `bias`. Curves leave the operating point used for RF unchanged. For display units and labels on stepped curves, see [Device curve methods](./output-units-and-curves.md#device-curve-methods).

| Family | Default `vgs` interval, 5 steps | Default `vds` interval, 101 points |
| --- | --- | --- |
| NJF / PJF | 0 to `VTO` for NJF, 0 to `-VTO` for PJF | 0 to +10 V for NJF, 0 to −10 V for PJF |
| NMOS / PMOS | 0 to ±(`abs(VTO) + 1`) V, with the sign set by the constructor | 0 to +5 V for NMOS, 0 to −5 V for PMOS |
| MESFET / HEMT | 0 to `VTO` | 0 to +3 V |

Each interval needs at least two points and must follow the direction shown. After a network bias solve, use `network.out('vgs', 'vds', 'idmA', {component: q1})` to read the solved terminal values for that device. See [DC selectors](./network-output.md#dc-selectors).

All four families support DC operating points, small-signal S-parameters and noise, and weak intermodulation around the operating point. Weak intermodulation is based on local current and charge derivatives. It omits quadratic remixing and gain compression. The RF-to-DC power detection analysis uses `D()` junctions. See [Network analyses](./networks.md#request-an-analysis).

### Returned device API

**Returns** an [nPort](./nport-results.md) with the following device fields.

| Returned item | Value or behavior |
| --- | --- |
| `.qPoint` | Fixed operating point of the constructed device. |
| `.bias` | Separate record with the same operating-point values. |
| `.model` | Resolved model record. |
| `.smallSignal` | Linearized device quantities at the fixed bias. |
| `.ivTable(sweep)` | I–V curve table. Omit the sweep to use the constructor intervals. |

### JFET

`NJF()` and `PJF()` use the SPICE level-1 JFET law with gate leakage, nonlinear gate junction charge, and drain/source contact resistances. The implemented `NLEV=1` channel-noise approximation has limitations in the ohmic region. The noise model omits gate shot and induced-gate noise.

### MOSFET body

`body: 'source'` ties the body to the external source. This default gives three terminals and requires zero `vbs` in both `qPoint` and `bias`. `body: 'external'` exposes a fourth terminal and allows independent body bias. The option exposes a terminal on the mathematical model. Check the physical part's pinout before assuming that the body is independently accessible. In an external DC solve, give an insulated gate a DC bias path.

```js
var q1 = nP.NMOS({
    model: 'DMN55D0UT',
    body: 'external',
    qPoint: {vgs: 1.5, vds: 5, vbs: -0.25}
});
```

The level-1 model includes body effect, body-junction capacitances, and overlap charge. The supported parameter set omits inversion charge, advanced MOS models, ESD clamps, and self-heating. Noise uses classical channel/contact thermal contributions and optional flicker noise.

### MESFET

`MESFET()` uses the N-channel Statz/MES1 model. `SPICE3_REFERENCE` is a numerical example profile. `NE760` uses a published NE760-family simulator card with contact resistances. Both omit package lead L/C. Noise uses classical channel/contact thermal contributions and optional flicker noise. The model omits trapping, dispersion, and measured microwave noise fitting.

### HEMT die and package

`ATF35143_DIE` is the Statz/Divekar die model with its die parasitics. `ATF35143` adds the nominal SC-70 package network, intended for 0.1–6 GHz. The two external source pins share port 3 while the model retains all three internal source bond paths. Test-board vias are outside that model. The noise fit includes correlated induced-gate and drain noise.

HEMT RF and noise require a conducting operating point with positive intrinsic drain–source voltage and positive transconductance. The I–V curves can include cutoff. For DC use the curves or a DC analysis request, with a positive frequency list when constructing the device.

## Supplied models

Pass a plain record in `model` with a `parameters` object and optional provenance such as `name`, `manufacturer`, or `source`. A supplied record uses the same equations as a built-in name. It works without registration, a rebuild, or a fetch of its source. Parameter keys are case-sensitive. Omitted properties use the generic defaults below. The constructor determines the channel polarity. If given, record `polarity` must agree (+1 for N-channel or −1 for P-channel).

```js
var model = {
    name: 'Custom JFET',
    parameters: {VTO: -3, BETA: 0.001, LAMBDA: 0.01, RD: 10, RS: 10, CGS: 2e-12, CGD: 1e-12}
};
var q1 = nP.NJF({model: model});
```

The example illustrates the format. Use characterized values to model a specific part. Read resolved values from `device.model.parameters`. You can reuse `device.model` as a complete record. Reuse the same `body` option for a MOSFET record. Construct a new device to apply changes. JFET, MOSFET, and MESFET records do not accept nonempty `inductors` or `capacitors` arrays.

Use SI values. Parameters are finite and nonnegative unless specified below. Positive means greater than zero. `TNOM` uses kelvin. Contact resistances are in Ω, lumped capacitances in F, and `LAMBDA` in 1/V.

### JFET parameters

| Parameter | Generic default | Meaning or constraint |
| --- | --- | --- |
| `VTO`<br>`BETA`<br>`LAMBDA` | −2 V<br>1e-4 A/V²<br>0 | Pinch-off voltage in normalized coordinates (negative for either polarity), positive channel coefficient, and channel-length modulation. |
| `RD`<br>`RS`<br>`CGS`<br>`CGD` | 0 each | Contact resistances and gate junction capacitances. |
| `IS`<br>`PB`<br>`FC` | 1e-14 A<br>1 V<br>0.5 | Positive leakage saturation current and junction potential, and forward continuation coefficient in [0, 1). |
| `TNOM`<br>`TCV`<br>`BEX` | 300.15 K<br>0<br>0 | Positive nominal temperature, threshold temperature coefficient (V/K), and channel coefficient temperature exponent. `TCV` and `BEX` may be negative. |
| `NLEV`<br>`KF`<br>`AF` | 1<br>0<br>1 | Noise law (must be 1), flicker coefficient, and current exponent. |

### MOSFET parameters

| Parameter | Generic default | Meaning or constraint |
| --- | --- | --- |
| `LEVEL`<br>`VTO`<br>`KP` | 1<br>0 V<br>2e-5 A/V² | Level must be 1. Threshold uses physical polarity, normally positive for NMOS and negative for PMOS. Channel coefficient must be positive. |
| `GAMMA`<br>`PHI`<br>`LAMBDA` | 0 √V<br>0.6 V<br>0 | Body-effect coefficient, positive surface potential, and channel-length modulation. |
| `RD`<br>`RS`<br>`CBD`<br>`CBS` | 0 each | Contact resistances and body junction capacitances. |
| `CGSO`<br>`CGDO`<br>`CGBO` | 0 F/m each | Gate overlap capacitance per unit length. |
| `IS`<br>`PB`<br>`MJ`<br>`FC` | 1e-14 A<br>0.8 V<br>0.5<br>0.5 | Positive body-junction saturation current and potential. Grading and continuation coefficients must be in [0, 1). |
| `L`<br>`W`<br>`TNOM` | 100e-6 m<br>100e-6 m<br>300.15 K | Positive geometry and nominal temperature. |
| `KF`<br>`AF` | 0<br>1 | Flicker coefficient and current exponent. |

### MESFET parameters

| Parameter | Generic default | Meaning or constraint |
| --- | --- | --- |
| `VTO`<br>`BETA`<br>`B`<br>`ALPHA`<br>`LAMBDA` | −2 V<br>1e-4 A/V²<br>0.3/V<br>2/V<br>0 | Negative threshold, positive channel coefficient, and Statz current coefficients. `ALPHA` must be positive. |
| `RD`<br>`RS`<br>`CGS`<br>`CGD` | 0 each | Contact resistances and gate capacitances. |
| `PB`<br>`IS`<br>`FC` | 1 V<br>1e-14 A<br>0.5 | Junction potential greater than 0.5 V and positive leakage saturation current. `FC` must be in [0, 1) and is retained as metadata in this MES1 implementation. |
| `KF`<br>`AF` | 0<br>1 | Flicker coefficient and current exponent. |

If supplied, the record-level `referenceTemperature` must be 300.15 K.

### HEMT parameters

| Parameter | Generic default | Meaning or constraint |
| --- | --- | --- |
| `VTO`<br>`BETA`<br>`ALPHA` | Required | Negative threshold (V), positive current coefficient (A/V²) and drain saturation coefficient (1/V). |
| `PB`<br>`DELTA1`<br>`DELTA2`<br>`VMAX` | Required | Junction potential, drain transition, threshold smoothing, and gate charge continuation limit, all in V. The first three must be positive. |
| `RC`<br>`CRF` | Required | Positive empirical output correction elements (Ω and F). |
| `B`<br>`LAMBDA` | 0 each | Statz current coefficients (1/V). |
| `RG`<br>`RD`<br>`RS`<br>`LG`<br>`LD`<br>`LS`<br>`CGS`<br>`CGD`<br>`CDS` | 0 each | Die contact resistances (Ω), lead inductances (H), and capacitances (F). |
| `IS`<br>`N`<br>`FC` | 1e-14 A<br>1<br>0.5 | Positive gate saturation current and emission coefficient. `FC` must be in [0, 1). |
| `P`<br>`R`<br>`C`<br>`FNC`<br>`KF`<br>`AF`<br>`FFE` | 0<br>0<br>0<br>0 Hz<br>0<br>1<br>1 | Drain and induced-gate noise coefficients, correlation (−1 to +1), noise corner, and flicker coefficients. |

The record-level electrical `referenceTemperature` is 300.15 K. Omit `packageParameters` or use `null` for a die record. To use the common-source SC-70 topology, supply all of `La`, `Lb`, `Lc`, `Ld` (H), `Rb`, `Rbridge` (Ω), and `Ca`, `Cb` (F). All must be finite and nonnegative. A complete resolved record contains generated `terminalNetwork`, `contactResistances`, `inductors`, and `capacitors`. Omit those derived fields when changing package or die parameters so nPort can regenerate them.

## Example · Self-biased JFET amplifier

*Use a 12 V supply and a 2.2 kΩ source resistor to bias an MMBF5457LT1. Show the solved gate–source voltage and drain current, then plot RF gain.*

The 1 MΩ gate resistor holds the gate near ground at DC. Drain current raises the source voltage across the source resistor, making `vgs` negative. A capacitor bypasses the source resistor at RF. The coupling capacitors separate the external RF ports from the DC bias network.

With the default 50 Ω reference impedance, expect about −2.09 V gate–source voltage, 7.82 V drain–source voltage, and 0.951 mA drain current. The example has no output matching network, so the 50 Ω termination heavily loads the drain and `s21dB` is about −19.7 dB at 100 MHz.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Self-biased JFET amplifier</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = nP.global.fGen(1e6, 100e6, 51);

        var q1 = nP.NJF({model: 'MMBF5457LT1'});
        var v1 = nP.V(12);
        var r1 = nP.R(1e6);
        var r2 = nP.R(2.2e3);
        var r3 = nP.R(2.2e3);
        var c1 = nP.C(10e-9);
        var c2 = nP.C(10e-9);
        var c3 = nP.C(10e-9);
        var c4 = nP.C(10e-9);
        var tee = nP.Tee();
        var ground = nP.Short();

        var amplifier = nP.nodal(
            ['C1', c1, 100, 1],
            ['T1', tee, 3, 1, 2],
            ['R1', r1, 3, 4],
            ['S1', ground, 4],
            ['Q1', q1, 2, 5, 6],
            ['T2', tee, 7, 5, 8],
            ['R2', r2, 9, 7],
            ['C2', c2, 8, 101],
            ['T3', tee, 6, 11, 13],
            ['R3', r3, 11, 12],
            ['S2', ground, 12],
            ['C3', c3, 13, 14],
            ['S3', ground, 14],
            ['T4', tee, 16, 9, 15],
            ['C4', c4, 16, 17],
            ['S4', ground, 17],
            ['V1', v1, 15, 10],
            ['S5', ground, 10],
            ['out', 100, 101],
            {analysis: {dc: true}}
        );

        var bias = amplifier.out('vgs', 'vds', 'idmA', {component: q1, label: 'Q1'});
        var response = amplifier.out('s21dB');
        nP.lineTable({inputTable: [bias], title: 'Solved bias', metricPrefix: 'none'});
        nP.lineChart({inputTable: [response], title: 'RF gain at the solved bias',
            metricPrefix: 'mega', xAxisTitle: 'Frequency (MHz)', yAxisTitle: 'S21 (dB)'});
    </script>
</body>
</html>
```
