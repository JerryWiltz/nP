<!-- Modified: 2026-12-06 -->
# RF building blocks and filter synthesis

These components return nPorts for [`nodal()` and `cascade()`](./networks.md). Their `fList` option takes an array in Hz and defaults to `nP.global.fList` at construction. Use the same frequency grid and reference impedance for all parts in a network. In a two-tone analysis, set `nP.global.twoTone` before constructing the parts.

## Attenuator

**Signature**

```js
nP.Attn(
    attenuationDb = 3,
    temperature = nP.global.Temp,
    options = {}
)
```

The constructor also accepts a single object with `attenuationDb`, `temperature`, and `fList`. The attenuation in dB and absolute temperature in kelvin must be finite and nonnegative.

The two ports are interchangeable. Both are matched, with transmission magnitude $10^{-\mathrm{attenuationDb}/20}$ in either direction. The pad adds thermal noise according to its loss and physical temperature. At DC it acts as a matched resistive pad at the construction reference impedance. At 0 dB it becomes an ideal through. Its linear response passes and attenuates intermodulation products generated elsewhere.

## Amplifier

**Signature**

```js
nP.Amp(
    gainDb = 20,
    noiseFigureDb = 4,
    referenceTemperature = 290,
    options = {}
)
```

The constructor creates a two-port with input at port 1 and output at port 2. The positional form sets gain in dB, matched noise figure in dB, reference temperature in kelvin, and optional `fList`. The default stage is matched and unilateral, with 20 dB forward gain and 4 dB noise figure for a matched source. The RF and noise parameters are constant across the frequency grid.

Pass a single object for custom S-parameters, noise parameters, or output intercepts.

| Option | Default | Meaning and units |
| --- | --- | --- |
| `gainDb` | 20 | Forward gain in dB for the matched, unilateral stage. |
| `spars` | `[0, 0, 10, 0]` as complex values | S-parameters in the order `[s11, s12, s21, s22]`. Supply four `nP.complex()` values with nonzero `s21`. Choose either `spars` or `gainDb`. |
| `fMinDb` | 4 | Minimum noise figure in dB at the optimum source match. |
| `noiseFigureDb` | 4 for the default stage | With the default `gammaOpt` of zero this sets the minimum and matched-source noise figure. With a custom `gammaOpt`, use `fMinDb` for the minimum. Any supplied `noiseFigureDb` must agree with the calculated matched-source value. |
| `gammaOpt` | Complex zero | Optimum source reflection coefficient as an `nP.complex()` value. Its magnitude must be less than one. |
| `noiseResistanceOhms` | 25 | Equivalent noise resistance in Ω. |
| `referenceTemperature` | 290 | Noise reference temperature in K. |
| `oip2dBm` | Omitted | Output intercept in dBm for two-tone second-order sum and difference products. |
| `harmonicOip2dBm` | Omitted | Output intercept in dBm for second harmonics of individual tones. |
| `oip3dBm` | Omitted | Output intercept in dBm for lower and upper two-tone third-order products. |
| `im2PhaseDeg`<br>`harmonic2PhaseDeg`<br>`im3PhaseDeg` | 0 each | Product phases in degrees for the corresponding intercepts. |
| `fList` | `nP.global.fList` | Frequency array in Hz. |

Gain, intercepts, and phases must be finite. Minimum noise figure and noise resistance are nonnegative, reference temperature is positive, and the S-parameters and noise inputs must give a valid noise covariance. Output intercept calibration requires matched, unilateral S-parameters with positive real forward transmission. An omitted intercept leaves that product family absent. See [Intermodulation](../intermodulation.md#select-products-and-intercepts) for product and intercept selectors.

For a DC operating point, the amplifier requires a separate physical supply and DC path model. Its RF gain and noise parameters describe the electrical response around an operating point.

## Thin-film resistor

`nP.mtfr(options = {})` is a two-port series element from port 1 to port 2. The model distributes the film resistance along short microstrip sections. RF analysis includes their phase and dielectric loss, and noise analysis includes the thermal noise of the distributed resistance and line loss. At DC only the temperature-adjusted series film resistance remains. The model is linear and generates no intermodulation.

| Option | Default | Units and constraints |
| --- | --- | --- |
| `ohmsPerSquare` | 50 | Sheet resistance in Ω/square, nonnegative |
| `width`<br>`length` | 10 mil each | Meters. Width is positive, length is nonnegative. |
| `height`<br>`thickness` | 25 mil and 0.0000125 in | Meters. Substrate height is positive, film thickness is nonnegative. |
| `relativePermittivity`<br>`lossTangent` | 10 and 0.001 | Dimensionless. Permittivity is positive, loss tangent is nonnegative. |
| `temperatureCoefficient` | 0 | Fractional resistance change per kelvin |
| `referenceTemperature` | 298.15 | Positive temperature in K at which the sheet resistance is specified |
| `sections` | Automatic | Positive integer. Automatic selection uses ten sections per square, rounded up and bounded from 10 to 200 sections. |
| `fList` | `nP.global.fList` | Frequency array in Hz |

Use `nP.global.Temp` for the film's operating temperature. The resistance is sheet resistance times length divided by width, multiplied by `1 + temperatureCoefficient * (nP.global.Temp - referenceTemperature)` at construction. The resulting resistance must be nonnegative. Read the resolved resistance and number of sections from `part.filmResistor`. Legacy option names are `Width`, `Length`, `Height`, `Thickness`, `er`, `tand`, and `temperatureReference`.

## Vias

| Constructor | Terminals | RF model | DC path |
| --- | --- | --- | --- |
| `nP.mvgnd(options = {})` | One port, with implicit ground return | Barrel resistance and inductance to ground | Barrel resistance from port 1 to ground |
| `nP.mvia(options = {})` | Port 1 top, port 2 bottom | Series barrel resistance and inductance with optional pad and stub capacitances | Barrel resistance from port 1 to port 2 |

Both accept `diameter = 100e-6` m, `thickness = 0.0000125 * 0.0254` m for the barrel wall, `resistivity = 1.72e-8` Ω·m, and `fList`. The barrel length is `height` for `mvgnd()` and `connectionHeight` for `mvia()`. It defaults to 25 mil in both cases. Dimensions are finite and positive, and wall thickness must be at most the via radius. Legacy `Diameter` and `Thickness` are accepted, as is `Height` for `mvgnd()`. The legacy `rho` is an absolute resistivity in Ω·m for these two constructors. Supply only one of `rho` and `resistivity`.

`mvia()` also accepts `relativePermittivity = 10` (legacy `er`). Its optional dimensions are `padDiameter`, `antipadDiameter`, `topPadHeight`, `bottomPadHeight`, `topStubLength`, and `bottomStubLength`. Each defaults to zero and takes a finite, nonnegative value in meters. When both pad and antipad diameters are positive, the antipad must be larger.

Use positive resistivity for RF or noise analysis. Zero resistivity gives zero barrel resistance in the DC model but yields nonfinite RF values in the current browser bundle. With positive resistivity, the via's RF loss contributes passive thermal noise using the default passive noise temperature of 293 K. The via models are linear and generate no intermodulation. Read the DC barrel resistance in ohms from `part.microstrip.Rdc`.

## Low-pass filter synthesis

| Function | Arguments and result |
| --- | --- |
| `nP.chebyLPNsec(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`passFreq = 0.2,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`rejFreq = 1.5,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`ripple = 0.1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`rejection = 30`<br>`)` | Returns the required Chebyshev section count. Use the same units for both frequencies and dB for ripple and rejection. The rejection frequency must exceed the passband edge, and rejection must exceed ripple. All four values must be positive. |
| `nP.chebyLPgk(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`n = 3,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`ripple = 0.1`<br>`)` | Returns `[g0, g1, …, g(n+1)]`, a normalized prototype including source and load coefficients. `n` is a positive integer and ripple is positive in dB. |
| `nP.chebyLPLCs(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`prototype,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`maxPassFrequency = 200e6,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`zo = 50`<br>`)` | Scales the prototype to the passband edge in Hz and source impedance in Ω. Returns endpoint resistances in Ω and alternating capacitances in F and inductances in H. The default prototype has three sections with 0.1 dB ripple. Inputs and prototype values must be finite and positive. |
| `nP.lpfGen(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`values,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Makes a two-port from `[sourceOhms, shuntFarads, seriesHenries, shuntFarads, …, loadOhms]`. The default is a 50 Ω C–L–C prototype scaled to 200 MHz with approximately 16.418 pF, 45.654 nH, and 16.418 pF. Set `options.fList` to override the frequency list. |

`lpfGen()` requires at least one reactive element and two endpoints. All entries must be finite and positive. The array is preserved. Port 1 is the input and port 2 is the output. Only the inner C and L values become circuit elements. The endpoint values describe the design. Use the actual source and load impedances when analyzing a filter built for a different termination.

The ladder is lossless in the ideal RF model. In DC analysis the shunt capacitors open and the series inductors short, joining the two ports. It contributes no intrinsic thermal noise or intermodulation products of its own. Its frequency response still shapes noise and product power from other stages.

## Measure an amplifier with an input pad

“Put a 3 dB pad before a 20 dB amplifier with 4 dB noise figure and 30 dBm output IP3. At 1 GHz, show the combined gain, noise figure, and output IP3.”

With the pad at 290 K, expect **17 dB gain**, **7 dB noise figure**, and **30 dBm output IP3**. The input pad raises the noise figure by its loss. The amplifier is the last stage, so the output intercept is measured directly at its output.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Amplifier with a 3 dB input pad</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.Ro = 50;
        nP.global.fList = [1e9];
        nP.global.twoTone = {spacingHz: 1e6, p1dBm: -30, p2dBm: -30};

        var pad = nP.Attn(3, 290);
        var amp = nP.Amp({gainDb: 20, noiseFigureDb: 4, oip3dBm: 30});
        var options = {
            analysis: {
                noise: true,
                intermodulation: {products: ['IM3lower', 'OIP3lower']}
            }
        };
        var network = nP.cascade(pad, amp, options);

        var table = network.out('s21dB', 'NF', 'ip3', {units: {frequency: 'GHz'}});
        nP.schematic(network);
        nP.lineTable({inputTable: [table], metricPrefix: 'none'});
    </script>
</body>
</html>
```
