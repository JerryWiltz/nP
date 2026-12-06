<!-- Modified: 2026-12-06 -->
# Output units and device curves

Choose display units when you read a measurement table. For a device curve, first call `ivTable()` or `cvTable()` to calculate the sweep, then call `.out()` on that curve to select the displayed columns and units.

## Output units

Pass `units` in the final `.out()` options object. For example, `network.out('s21dB', {units: {frequency: 'GHz'}})` returns the frequency column in GHz and leaves S21 in dB. The returned headings reflect the units. The conversion leaves the component settings, operating point, and stored analysis unchanged.

| Quantity key | Accepted unit strings |
| --- | --- |
| `frequency` | `Hz`, `kHz`, `MHz`, `GHz`, `THz` |
| `time` | `s`, `ms`, `us`, `ns`, `ps` |
| `voltage` | `V`, `mV`, `uV`, `nV`, `dBV` |
| `current` | `A`, `mA`, `uA`, `nA`, `pA` |
| `capacitance` | `F`, `mF`, `uF`, `nF`, `pF`, `fF` |
| `resistance` | `ohm`, `kohm`, `Mohm` |
| `temperature` | `K` |
| `angle` | `deg`, `rad` |
| `power` | `W`, `mW`, `uW`, `nW`, `pW`, `dBm`, `dBW` |
| `powerDensity` | `W/Hz`, `mW/Hz`, `uW/Hz`, `nW/Hz`, `pW/Hz`, `dBm/Hz`, `dBW/Hz` |
| `sensitivity` | `V/W`, `mV/W`, `uV/W` |

Keys and unit names are case-sensitive. Input also accepts `µ` or `μ` for `u`, and `Ω` for `ohm`. Display headings use `µ` and `Ω`. A unit applies to every column of its quantity and overrides any unit suffix on those selectors. Quantities omitted from the map retain their original units. Each requested quantity must be present in the result. Unknown keys, incompatible units, and duplicate headings after conversion produce errors.

### What can be converted

| Result | Examples of quantities |
| --- | --- |
| RF `network.out(...selectors)` | `frequency` for the sweep axis, `angle` for S-parameter phase, `powerDensity` for covariance or noise floor, `power` for intermodulation products and intercepts, and `voltage`, `angle`, or `power` for analog signal tone selectors. |
| DC `network.out(...selectors)` | `voltage`, `current`, `resistance`, and `temperature`, depending on the selected fields. Text labels and `undetermined` cells stay as text. |
| Detection `network.out(...selectors)` | `power` for the input axis, `voltage` for the output, and `sensitivity` for detected voltage change per watt. |
| Device `curve.out(...selectors)` | `voltage` for the sweep axis and `current` or `capacitance` for the measurement columns. |
| [Signal and waveform tables](./signals.md) | `time` for the waveform axis, `voltage` for voltage samples or envelope, and `frequency` or `angle` where the selected table supplies them. Decoded bits and normalized VNA magnitudes remain dimensionless. |
| [FFT and inverse FFT tables](./signals.md#sampled-waveforms-and-fft) | `frequency` for FFT bins, `time` for inverse samples, and `voltage` for the calibrated FFT `'dBV'` measurement. |

Gain, noise figure, and other ratios retain the form chosen by the selector. For example, use `s21mag` for linear S21 magnitude or `s21dB` for dB. Raw arrays such as received bits or complex FFT bins keep their original data format. `NoiseDiode().noiseTable()` returns its documented columns directly.

Linear unit conversions preserve signs. Converting a negative linear value to a logarithmic unit is an error. Zero converts to negative infinity. For analog RF tone voltage the amplitude is peak, and the calibrated FFT voltage spectrum uses RMS and retains its floor before conversion.

Use matching horizontal quantities and units when plotting multiple unit-selected tables together. Omit `metricPrefix` or use `'none'` when passing an explicitly converted table to a chart or line table. Copying or serializing a table can lose its unit metadata while preserving its converted values. Use `metricPrefix: 'none'` for such copies. See [Charts, tables, and logs](./charts-and-tables.md#input-tables-and-units).

## Device curve methods

The curve methods return a two-dimensional table with headings and samples in V, A, and F. The returned table can go straight to a chart or table. Its `.out()` method returns a fresh table with the requested measurements. Calculating a sweep does not change the device's RF operating point.

| Device and curve call | Swept voltage selector | Measurements | Steps |
| --- | --- | --- | --- |
| `D().ivTable({vd})`, `PIN().ivTable({vd})` | `vd`, anode minus cathode | `id`, signed diode current | One trace |
| `diode1N4148().ivTable(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`start,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stop,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`points`<br>`)` | `vd`, even though the raw header is `vD` | `id`, signed diode current | One trace |
| `D().cvTable({vr})` | `vr`, nonnegative reverse-voltage magnitude | `cj`, depletion capacitance, and `ct`, low-frequency terminal capacitance | One column per selected measurement |
| `NPN()` or `PNP()`, common emitter, `.ivTable({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`ib,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vce`<br>`})` | `vce`, collector minus emitter | `ic`, current into the collector | One column per base-current step |
| `NPN()` or `PNP()`, common base, `.ivTable({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`ie,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vcb`<br>`})` | `vcb`, collector minus base | `ic`, current into the collector | One column per emitter-current step |
| `NPN()` or `PNP()`, common collector, `.ivTable({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`ib,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vce`<br>`})` | `vce`, collector minus emitter | `ie`, current out of the emitter | One column per base-current step |
| `NJF()`, `PJF()`, `MESFET()`, or `HEMT()`, `.ivTable({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vgs,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vds`<br>`})` | `vds`, drain minus source | `id`, signed current into the drain | One column per gate-voltage step |
| `NMOS()` or `PMOS()`, `.ivTable({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vgs,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vds,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`vbs`<br>`})` | `vds`, drain minus source | `id`, signed current into the drain | One column per gate-voltage step at a fixed `vbs` |

Each named sweep is an interval `{start, stop, points}`. MOSFET `vbs` is a single voltage in V. Omit curve arguments to use the device's prescribed sweep. Use the family pages for [diode](./diodes.md), [bipolar](./bipolar-transistors.md), and [FET](./fets.md) defaults, sweep directions, and limits.

### Select and label curve columns

**Signature**

```js
curve.out(
    axis,
    measurement1,
    measurement2,
    ...moreMeasurements,
    options
)
```

**Returns** a new table with the requested measurements.

The `axis` selector is optional. Omit it to retain the curve's existing swept voltage in V. If supplied, it must be the first selector and match that curve's swept voltage. Supply at least one dependent measurement. Each dependent selector keeps every matching bias-step column, in step order.

| Selector kind | Accepted suffixes | Default |
| --- | --- | --- |
| Swept voltage | `V`, `mV`, `uV` | V |
| Current | `A`, `mA`, `uA`, `nA`, `pA` | A |
| Capacitance | `F`, `mF`, `uF`, `nF`, `pF`, `fF` | F |

For example, `curve.out('vcemV', 'icmA')` displays the voltage axis in mV and the collector-current traces in mA. Pass a final options object when needed.

| Option | Meaning |
| --- | --- |
| `units` | Converts measurements outside the suffix list. |
| `label` | A nonempty string that names a single measurement column with its unit or prefixes multiple measurement headings. |

The step labels continue to show base current in µA, emitter current in mA, or gate voltage in V.

Use the original curve object when calling `.out()`. It keeps the samples captured when the curve was calculated. Editing the original display array or a selected table leaves those samples intact. A JSON or structured clone retains the table values and loses the curve reader.

## Example · View transistor current in mA and varactor capacitance in pF

*Tabulate the collector-current curves of a 2N3904 at three base currents. Plot the junction and terminal capacitance of an SMV1231-079LF from 0 to 6 V reverse bias.*

At a base current of 20 µA and a collector–emitter voltage of 4 V, the 2N3904 model gives about **3.01 mA**. For the varactor at 2 V reverse bias, expect about **0.818 pF** junction capacitance and **1.258 pF** terminal capacitance.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Device curves in mA and pF</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var q1 = nP.NPN({model: '2N3904'});
        var iv = q1.ivTable({
            ib: {start: 0, stop: 20e-6, points: 3},
            vce: {start: 0, stop: 4, points: 5}
        });
        var collectorCurrent = iv.out('vce', 'ic', {label: 'Q1', units: {current: 'mA'}});

        var d1 = nP.D({model: 'SMV1231-079LF', qPoint: {vd: -2}});
        var cv = d1.cvTable({vr: {start: 0, stop: 6, points: 7}});
        var capacitance = cv.out('vr', 'cj', 'ct', {units: {capacitance: 'pF'}});

        nP.lineTable({inputTable: [collectorCurrent], title: '2N3904 collector current', columnWidth: 175});
        nP.lineChart({inputTable: [capacitance], title: 'SMV1231-079LF capacitance',
            xAxisTitle: 'Reverse voltage (V)', yAxisTitle: 'Capacitance (pF)'});
    </script>
</body>
</html>
```
