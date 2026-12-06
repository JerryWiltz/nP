<!-- Modified: 2026-12-06 -->
# Network output

**Signature**

```js
network.out(
    selector1,
    selector2,
    ...moreSelectors,
    options
)
```

This method reads a table from an nPort. Supply one or more case-sensitive selector strings. The final options object is optional.

**Returns** a table with a header row followed by data rows.

| Measurements in one call | First column | One data row per |
| --- | --- | --- |
| S-parameters, stability, RF signal tones, noise, and intermodulation | `Freq` in Hz | Selected RF frequency. The two-tone display grid can omit internal product-frequency rows from `.spars`. |
| DC component measurements | `Component` | Component placement or selected group of placements. |
| DC node measurements | `Node` | Selected node, node-pair difference, or all user nodes in a scope. |
| Power detection | `Input (dBm)` | Input power, including a single data row for a scalar power. |

One call can combine RF quantities such as `'s21dB', 'NF', 'ip3'`. Make separate calls for DC and detection tables. Choose `lineTable()` for static DC observations, `lineChart()` for a numeric sweep, or `smithChart()` for complex reflection. See [Charts, tables, and logs](./charts-and-tables.md).

Device curves, sampled signals, and FFT results have their own `.out()` methods. First obtain the curve, signal result, or FFT object, then call its reader. See [Output units and device curves](./output-units-and-curves.md) and [Time-domain and digital signals](./signals.md).

## RF selectors

For a port pair, the first digit is the output and the second is the input. Both are one-based. A completed two-port's `s21dB` measures transmission from port 1 to port 2.

| Selector | Measurement |
| --- | --- |
| `s21dB`<br>`s21mag`<br>`s21ang`<br>`s21Re`<br>`s21Im` | S-parameter magnitude in dB<br>linear magnitude<br>phase in degrees<br>real part<br>or imaginary part. |
| `K`<br>`deltaMag` | Rollett stability factor and magnitude of the S-matrix determinant. Require a two-port. |
| `c22`<br>`c12Re`<br>`c12Im`<br>`c12mag`<br>`c12dB` | Intrinsic noise covariance entry in W/Hz or dBW/Hz. No suffix selects the real part. |
| `NF21`<br>`NF21dB`<br>`NF` | Linear noise factor<br>noise figure in dB<br>or noise figure for the configured pair. |
| `noiseFloor21dBmHz`<br>`noiseFloor` | Total output noise density in dBm/Hz for an explicit or configured pair. |
| `signal2V`<br>`signal2Deg`<br>`signal2dBm` | Port 2 tone voltage magnitude, phase in degrees, or power in dBm. Require an attached AM, FM, PM, SSB, or DSB-SC signal. |
| `ip3` | Lower-product output IP3 in dBm for the configured intermodulation port pair. |
| `intermodulation` | Expands to the product columns requested at construction by `analysis.intermodulation`. |

S-parameter and covariance selector spellings use single-digit port numbers. For noise factor, noise floor, and intermodulation use parentheses for larger port numbers, such as `NF(10,1)dB`. The shortcuts default to input 1 and output 2 when no corresponding port pair was configured.

### Noise measurement conditions

Noise figure and noise floor can be calculated directly with `.out()` using the nPort's intrinsic covariance. A construction-time noise request is needed only to save a measurement configuration and its table. Use the final `.out()` options object to set `source`, `terminations`, or `referenceTemperature` for a particular read. The configured pair uses its stored conditions unless a call overrides them. Other pairs use standard defaults or the conditions supplied in that call.

Noise floor is the total output noise density for the chosen pair, including source, component, and applicable termination noise. A covariance selector such as `c44Re` reads the intrinsic covariance entry alone. For noise that is approximately flat over a bandwidth of `bandwidthHz`, add `10 * Math.log10(bandwidthHz)` to the dBm/Hz result to estimate total noise power in dBm. See [Noise and intermodulation options](./networks.md#noise-and-intermodulation-options) for source and termination defaults.

### Intermodulation and harmonics

Each product name in the left column can be supplied in `analysis.intermodulation.products`. Append the port pair and `dBm` to select a particular product directly.

| Product names | Example selectors | Result |
| --- | --- | --- |
| `IM2sum`<br>`IM2diff` | `IM2sum21dBm`<br>`IM2diff21dBm` | Power at f₁ + f₂ and f₂ − f₁. |
| `IM3lower`<br>`IM3upper` | `IM3lower21dBm`<br>`IM3upper21dBm` | Power at 2f₁ − f₂ and 2f₂ − f₁. |
| `H2f1`<br>`H2f2` | `H2f121dBm`<br>`H2f221dBm` | Second-harmonic power at 2f₁ and 2f₂. |
| `OIP2sum`<br>`OIP2diff` | `OIP2sum21dBm`<br>`OIP2diff21dBm` | Extrapolated output intercepts for the second-order tone products. |
| `OIP3lower`<br>`OIP3upper` | `OIP3lower21dBm`<br>`OIP3upper21dBm` | Extrapolated output intercepts for the third-order tone products. |
| `OIP2f1`<br>`OIP2f2` | `OIP2f121dBm`<br>`OIP2f221dBm` | Extrapolated output intercepts for the second harmonics. |

Set `nP.global.twoTone` before constructing the parts. Each positive frequency in `fList` is a first-tone frequency f₁. The constructor adds S-parameter rows for the second tone and positive product frequencies. The RF output table uses the selected first-tone frequencies.

| Two-tone setting | Default and meaning |
| --- | --- |
| `spacingHz` | Required positive, finite spacing in Hz. The second tone is f₂ = f₁ + `spacingHz`. |
| `p1dBm`<br>`p2dBm` | Required finite available input powers in dBm. The two powers can differ. |
| `phase1Deg`<br>`phase2Deg` | Both default to 0°. Supply finite phase angles in degrees for the respective incident tones. |

An explicit product or intercept selector can calculate the result without `analysis.intermodulation` if the network has the required frequency rows and models. To change the tone powers or phases for one read, pass `{twoTone: settings}` to `.out()`. This replaces the saved tone settings for the call, so include spacing and both powers. If you change the spacing, the required S-parameter rows must already exist or you must rebuild the network.

Coincident products or fundamentals can make individual output intercepts unavailable. A nonpositive product frequency returns `NaN`. A model that generates no product can return `-Infinity` product power or `Infinity` intercept. Use `nP.log()` to inspect such values. Charts and tables require finite numeric measurements.

### RF display options

| Option | Meaning |
| --- | --- |
| `label` | A nonempty string. With one selector it replaces the column heading. With several it prefixes each heading. |
| `units` | A map from quantity to display unit, such as `{frequency: 'GHz'}`. See [Output units](./output-units-and-curves.md#output-units). |
| `source` | Source reflection used for the noise measurement. |
| `terminations` | Reflection and temperature for non-source ports. |
| `referenceTemperature` | Reference temperature for the noise measurement. |
| `twoTone` | Per-call intermodulation settings. |

For a configured port pair, explicit call options override the saved [noise measurement conditions](./networks.md#noise-and-intermodulation-options).

When the table already carries explicit units, omit `metricPrefix` in chart and table calls or set it to `'none'`. Use `metricPrefix: 'none'` for copied data already in display units. Changing display units changes the returned table while preserving the circuit and analysis data.

## DC selectors

Read `.out()` after requesting `analysis.dc` or after construction solves an operating point automatically.

| Selector | Measurement |
| --- | --- |
| `v1`<br>`v2`<br>`v(12)` | Absolute voltage at a numbered component terminal. |
| `v12`<br>`v21`<br>`v(12,3)` | Voltage at the first terminal minus the second. Use parentheses for multi-digit terminal pairs. |
| `i1`<br>`i2`<br>`i12` | Current entering terminal 1, 2, or 12, respectively. |
| `resistorOhms` | Nominal resistance of an `R()` placement. |
| `voltage` | Voltage of a user node, or a difference selected through node options. |
| `temperature` | Solved device temperature, where available. |
| `bulkResistance` | PIN storage bulk resistance, where available. |
| Device voltage fields | `vb`, `vc`, `ve`, `va`, `vk`, `vg`, `vd`, `vs`, `vbe`, `vce`, `vcb`, `vgs`, `vds`, `vbs`, `intrinsicVbe`, `intrinsicVbc`, `intrinsicVgs`, `intrinsicVgd`, `intrinsicVds`, `intrinsicVbs`, `junctionVoltage`. |
| Device current fields | `ib`, `ic`, `ie`, `ig`, `id`, `is`, `bodyCurrent`, `junctionCurrent`. |

Device fields depend on the selected part and its model. For example, BJT `ie` is outward emitter current while `i3` enters terminal 3. A selected field must be available on every selected device. Separate calls can select different device families.

Base units are V, A, Ω, and K. Suffixes include `V`, `mV`, `uV`, `A`, `mA`, `uA`, `ohm`, `kohm`, and `K`. For example, `i1mA` means terminal current in mA. A final `units` map overrides suffixes for the requested quantity.

| Option | Meaning |
| --- | --- |
| `component` | Original component object or a placement path such as `'p1/p3'`. Use a path if the same component object was used more than once. Omit to select all applicable placements. |
| `node` | A single user node label. Use with `voltage`. |
| `nodes` | A pair `[positive, negative]` for a DC voltage difference. Use with `voltage`. |
| `path` | Namespace for user nodes in a nested network. The root is `''`. |
| `label` | Nonempty row label or prefix for a group of DC placements. |
| `units` | Display units for selected quantities. |

Use either the component options or the node options for a call. With `voltage` and no node selection, the table lists user nodes in the selected namespace. Undetermined values are displayed as `undetermined`. A floating circuit can have a determined differential voltage even when its absolute voltages are undetermined.

## Detection selectors

Request [power detection](./networks.md#detection-options) at network construction. Select `baselineVoltage` for RF-off DC, `deltaVoltage` for the RF-induced change, or `detectedVoltage` for their sum. These default to volts and accept `mV` and `uV` suffixes. `sensitivityVoltsPerWatt` is RF-induced voltage change per watt of available input power.

The optional final object accepts `label` and `units`. The default first column is `Input (dBm)`. Use a finite input power to make a measurement table. Use `network.analysis.detection` to inspect RF-off results or the full scalar results of a sweep.

## Runnable example

**Engineering request:** “Cascade a 20 dB amplifier with a 3 dB attenuator. At 1 GHz, show gain, noise figure, and lower-product output IP3 in one table.”

Save as `gain-noise-and-ip3.html` alongside `nP.js`. Expect **17 dB gain**, about **4.017 dB noise figure**, and **27 dBm output IP3** for this idealized circuit.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Gain, noise, and IP3</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];
        nP.global.Temp = 290;
        nP.global.twoTone = {spacingHz: 1e6, p1dBm: -30, p2dBm: -30};

        var amp = nP.Amp({gainDb: 20, noiseFigureDb: 4, oip3dBm: 30});
        var pad = nP.Attn(3);
        var options = {
            analysis: {
                noise: true,
                intermodulation: {products: ['IM3lower', 'OIP3lower']}
            }
        };
        var network = nP.cascade(amp, pad, options);
        var rf = network.out('s21dB', 'NF', 'ip3', {units: {frequency: 'GHz'}});
        nP.lineTable({inputTable: [rf]});
    </script>
</body>
</html>
```

### Sweep a detector's input power

**Engineering request:** “Drive an SMS7630 diode detector at 1 GHz and report the DC voltage change from −80 to −60 dBm in three steps.”

Save as `detector-sweep.html` alongside `nP.js`. Expect input powers of **−80, −70, and −60 dBm** and DC changes of about **0.000234, 0.00234, and 0.0234 µV** for this circuit.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Detector sweep</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var tee = nP.Tee();
        var choke = nP.L(1e-6);
        var diode = nP.D({model: 'SMS7630', qPoint: {vd: 0}});
        var load = nP.R(1e4);
        var ground = nP.Short();

        var options = {
            analysis: {
                detection: {
                    frequencyHz: 1e9,
                    inputPowerDbm: {start: -80, stop: -60, points: 3},
                    outputNodes: ['load', 'ground']
                }
            }
        };
        var network = nP.nodal(
            [tee, 'choke', 'rf', 'anode'],
            [choke, 'choke', 'return'],
            [ground, 'return'],
            [diode, 'anode', 'load'],
            [load, 'load', 'ground'],
            [ground, 'ground'],
            ['out', 'rf'],
            options
        );
        var table = network.out('deltaVoltageuV');
        nP.lineTable({inputTable: [table], metricPrefix: 'none'});
    </script>
</body>
</html>
```

### Compare the through and coupled ports

*Feed an ideal 10 dB coupler with a 20 dB amplifier. At 1 GHz, compare noise figure, output noise floor, and lower IM3 from input port 1 to the through port (2) and coupled port (4).*

Set the two available input powers to −30 dBm each, the spacing to 1 MHz, and the second-tone phase to 30°. The amplifier has a 4 dB noise figure and +30 dBm output IP3. The requests store the results for port 4. The explicit `21` selectors calculate the measurements at port 2 on the same four-port network.

| Output port | Noise figure (dB) | Noise floor (dBm/Hz) | Lower IM3 (dBm) |
| --- | ---: | ---: | ---: |
| 2, through | 4.00192 | −150.43084 | −90.45757 |
| 4, coupled | 4.15288 | −159.82230 | −100.00000 |

The coupled output carries a smaller share of the amplified signal and IM3. Noise from the matched 290 K termination at unused port 3 contributes a larger fraction of the coupled output noise, so its noise figure is slightly higher.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Measure through and coupled ports</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];
        nP.global.twoTone = {
            spacingHz: 1e6,
            p1dBm: -30,
            p2dBm: -30,
            phase1Deg: 0,
            phase2Deg: 30
        };

        var amp = nP.Amp({gainDb: 20, noiseFigureDb: 4, oip3dBm: 30});
        var coupler = nP.Coupler180({couplingDb: 10});
        var network = nP.nodal(
            ['A1', amp, 1, 10],
            ['H1', coupler, 10, 2, 3, 4],
            ['out', 1, 2, 3, 4],
            {analysis: {
                noise: {inputPort: 1, outputPort: 4},
                intermodulation: {inputPort: 1, outputPort: 4, products: ['IM3lower']}
            }}
        );

        var through = network.out('NF21dB', 'noiseFloor21dBmHz', 'IM3lower21dBm');
        var coupled = network.out('NF', 'noiseFloor', 'intermodulation');
        var throughRow = through[1];
        var coupledRow = coupled[1];
        var comparison = [
            ['Output port', 'NF (dB)', 'Floor (dBm/Hz)', 'Lower IM3 (dBm)'],
            ['2 through', throughRow[1], throughRow[2], throughRow[3]],
            ['4 coupled', coupledRow[1], coupledRow[2], coupledRow[3]]
        ];
        nP.lineTable({inputTable: [comparison], title: 'Four-port results at 1 GHz',
            columnWidth: 125, metricPrefix: 'none'});
    </script>
</body>
</html>
```
