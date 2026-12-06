<!-- Modified: 2026-12-06 -->
# nPort result objects

Component constructors and the network builders `nP.nodal()`, `nP.cascade()`, and `.cas()` return nPort objects. Use [`.out()`](./network-output.md) for measurement tables. Access the result fields directly when you need the underlying complex values, frequency grid, or analysis records.

## Core fields

| Field | Data |
| --- | --- |
| `.spars` | Frequency rows with complex S-parameters. |
| `.global` | Captured analysis settings. |
| `.global.fList` | Construction frequencies in Hz. |
| `.global.tList` | Time grid in seconds. |
| `.global.Ro` | Reference impedance in Ω. |
| `.global.Temp` | Temperature in K. |
| `.global.twoTone` | Two-tone settings when configured. |
| `.noise` | Frequency-aligned intrinsic noise covariance. Passive covariance is calculated and cached on first access if the model supplied none. |
| `.signal` | Frequency-aligned propagated signal with mode metadata, or `undefined` when no signal is attached. |
| `.stability` | One stability record per frequency for a two-port. Other port counts return `undefined`. |

| Stability record field | Value |
| --- | --- |
| `frequency` | Frequency in Hz. |
| `K` | Rollett stability factor. |
| `deltaMag` | Magnitude of the S-matrix determinant. |
| `unconditionallyStable` | True when `K > 1` and `deltaMag < 1`. |

Changing the selected `nP.global` context later leaves existing nPorts at their construction settings.

### S-parameter rows

Each row has the frequency in Hz at index 0 followed by the S-matrix in row-major order. For a two-port this is `[frequency, s11, s12, s21, s22]`. For one-based output port `i` and input port `j`, the array index of `sij` is `1 + (i - 1) * N + (j - 1)`, where `N` is the number of external ports. Entries after the frequency are [complex values](./engineering-math.md#complex-numbers).

| External ports | Stored row | Available RF measurements |
| --- | --- | --- |
| 0 | `[frequency]` | A closed circuit keeps its frequency rows and can support DC analysis. Noise figure, intermodulation and detection requests require external ports. |
| 1 | `[frequency, s11]` | Reflection and a one-port noise covariance. A supported detector can receive RF at its single port. |
| 2 | Five entries | Reflection, transmission, and two-port stability. |
| More than 2 | `1 + N * N` entries | Complex responses for each port pair. For RF selectors and their port-number limits, see [Network output](./network-output.md#rf-selectors). |

In a two-tone analysis, `.spars` includes generated frequency rows used by the analysis. The modern RF `.out()` reader uses the selected display frequencies.

### Noise covariance and signals

Noise rows have the form `{frequency, C}`. `C` is an `N × N` array of complex values in W/Hz. `C[i - 1][j - 1]` is the covariance between the internally generated outgoing noise waves at ports `i` and `j`. Diagonal entries give per-port intrinsic noise density. Off-diagonal entries describe correlation. Source and load noise enter the noise figure or noise floor calculation according to the requested measurement conditions. The legacy alias `.noise.covariance` refers to the same row array.

The attached signal contains `mode`, `fList` in Hz, `referenceImpedanceOhms`, and `rows` of `{frequency, waves}`. Each row has one complex outgoing wave per port, in port order. `waves[0]` is the wave at port 1. It is normalized to the reference impedance. For analog tone modes, `.out('signal2V')` reports peak voltage magnitude at port 2. For sampled signals, `nP.demod()` interprets the wave bins using the signal's `sampleCount`, `sampleRateHz`, and mode-specific metadata. See [Time-domain and digital signals](./signals.md).

## Stored analysis results

`nodal()` and `cascade()` create an `.analysis` record. The supported analysis options are listed in [Networks and analyses](./networks.md#request-an-analysis). The additional fields below appear when those analyses are requested.

### `.analysis.sParameters`

Always present for a completed network, including a closed circuit.

| Returned item | Value or behavior |
| --- | --- |
| `frequencyHz` | Frequencies in Hz. |
| `ports` | Number of exposed ports, including zero. |
| `rows` | S-parameter rows created for the result. |

### `.analysis.dc`

DC operating-point record.

| Returned item | Value or behavior |
| --- | --- |
| `method` | `linear` or `nonlinear`. |
| `converged` | Whether the solve converged. |
| `reference` | Reference node. |
| `nodes` | Node voltages. |
| `components` | Component placements and terminal measurements. |
| `ports` | External port measurements. |
| `diagnostics` | Solver diagnostics. |
| `residuals` | Numerical residuals. |
| `linearSystem` | Includes the matrix rank and unknown count when reported. |

### `.analysis.noise`

Noise measurement record.

| Returned item | Value or behavior |
| --- | --- |
| `inputPort` | Input port number. |
| `outputPort` | Output port number. |
| `options` | Measurement conditions. |
| `covariance` | Intrinsic noise covariance. |
| `table` | Frequency in Hz, noise figure in dB, and noise floor in dBm/Hz. |
| `figureTable` | Noise figure table. |
| `floorTable` | Noise floor table. |

### `.analysis.intermodulation`

Two-tone results.

| Returned item | Value or behavior |
| --- | --- |
| `inputPort` | Input port number. |
| `outputPort` | Output port number. |
| `products` | Selected products. |
| `table` | Frequency in Hz and selected product powers or intercepts in dBm. |

### `.analysis.detection`

A single result for scalar power or a sweep with `inputPowerDbm` and `results` arrays. Each individual result includes these fields.

| Returned item | Value or behavior |
| --- | --- |
| `baselineVoltage` | RF-off voltage in V. |
| `deltaVoltage` | Change due to RF in V. |
| `voltage` | Total voltage in V. |
| `sensitivityVoltsPerWatt` | Voltage change per watt of input RF power. |
| `operatingPoint` | RF-off operating point. |
| `sources` | Per-diode detection sources. |

The top-level `.operatingPoint` can also be present when an external bias is solved and handed back to the RF model, even if the caller did not request `analysis.dc`. An explicitly requested linear DC result is available in `.analysis.dc`. Use `network.out()` to read either form of DC result as a table.

A DC node record has `path`, `node`, `internal`, and `voltage`. Component records include a placement `path`, `constructorName`, `terminalVoltages`, `terminalCurrents`, and, for supported nonlinear devices, a solved `qPoint`. Terminal arrays use constructor terminal order. Currents in `terminalCurrents` enter the corresponding terminal. External port records give `port`, `node`, `voltage`, and injected `current`. Indeterminate values appear as `null` in the record and as `undetermined` in a measurement table. See [DC selectors](./network-output.md#dc-selectors).

## Data access and older readers

| Method | Behavior |
| --- | --- |
| `.getspars()` | Returns the live `.spars` array. |
| `.getglobal()` | Returns the live `.global` object. |
| `.setspars(rows)` | Stores the supplied row array after checking alignment with stored noise and signal data when present. Returns `undefined`. |
| `.setglobal(settings)` | Copies the settings and creates separate copies of `fList`, `tList`, and the two-tone settings when present. Returns `undefined`. |

The raw field getters expose their objects. Changing their contents can leave other stored results out of sync. The setters store data without regenerating the component or its analyses. Build a new nPort when physical settings or the analysis frequencies change.

`.outTable(...selectors)` extracts S-parameter columns, such as `'s11mag'` and `'s21dB'`. `.noiseOut(...selectors)` extracts covariance columns, such as `'c22'` and `'c12Im'`. Both return a table headed by `Freq` in Hz and include every stored frequency row, including two-tone calculation rows. The covariance reader uses the real part when the suffix is omitted. These methods take selector strings. Use [`.out()`](./network-output.md) for unit selection, DC and detection results, and the configured RF display grid.

## Example · Compare tabulated S21 with the stored complex S21

*Cascade 25 Ω and 50 Ω series resistors in a 50 Ω system. At 1 GHz, read S21 in dB from the measurement table and from the complex S-matrix.*

The third S entry, `s21`, is at index 3 of a stored two-port row. Its magnitude is about 0.5714. Both readings give approximately **−4.86 dB**.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Read S21 two ways</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.Ro = 50;
        nP.global.fList = [1e9];

        var r1 = nP.R(25);
        var r2 = nP.R(50);
        var network = nP.cascade(r1, r2);

        var output = network.out('s21dB', {units: {frequency: 'GHz'}});
        var sRow = network.spars[0];
        var s21 = sRow[3];
        var directDb = s21.mag20dB();
        var comparison = [
            ['Frequency (GHz)', 'From .out() (dB)', 'From .spars (dB)'],
            [output[1][0], output[1][1], directDb]
        ];
        nP.lineTable({inputTable: [comparison], title: 'S21 from two readers',
            columnWidth: 150, metricPrefix: 'none'});
    </script>
</body>
</html>
```
