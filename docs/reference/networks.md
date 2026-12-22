<!-- Modified: 2026-12-20 -->
# Networks and analyses

Use `nodal()` to connect terminals by node label, `cascade()` to connect stages in order, or `.cas()` for a pair of two-ports. Each returns an nPort. Set `nP.global.fList` before constructing parts. All connected parts must have the same frequency rows in the same order and the same positive, finite reference impedance `Ro`. The connection functions reject a mismatch rather than interpolating or renormalizing it.

## `nP.nodal()`

| Call form | Meaning |
| --- | --- |
| `nP.nodal(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`row1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`row2,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`out`<br>`)` | Pass the component rows and final output row separately. |
| `nP.nodal(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`row1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`row2,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`out,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options`<br>`)` | Supply network options last. |
| `nP.nodal(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`rows,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options`<br>`)` | Supply a single array containing the rows, including the output row. Omit `options` when unused. |

- Use `[part, node1, node2]` for a two-port. Supply one label per terminal in the constructor's terminal order. Use `['R1', part, node1, node2]` to give that placement a designator. Designators must start with a letter or underscore and can contain letters, digits, underscores, or hyphens. They must be unique in the network.
- Labels may be strings or finite numbers. `2` and `'2'` identify different nodes. Use the same label on every terminal at an ideal junction. Each label must occur at least twice across the component and output rows.
- `['out', node1, node2]` exposes ports 1 and 2 in that order. An output label must be unique in that row and occur on at least one component terminal. It counts as another branch at a shared node. Use `['out', node1]` for a one-port or `['out']` for a closed circuit. A closed circuit has no S-parameters to select. Its internal connections can still be used for DC.
- A component row can also refer to an assembled nPort. Match the row's terminal order to the original network's output order.
- For drawings, named component rows can end in [route sentences](./schematics.md#route-sentences), and a component group such as `{series: [row1, row2]}` can appear where component rows are accepted. [Nested groups](./schematics.md#nested-groups) can mix component rows and child groups. After `out`, put crossovers, alignments, then [group operations](./schematics.md#align-mirror-and-rotate-groups) such as `['filter', 100, -40, 'move']`. Network options come last. The node list supplies the electrical connections. Draw branches with [junction routes on a straight rail](./schematics.md#junctions-on-a-straight-rail) or an explicit `Tee()`, `Tee4()`, or `Tee5()` symbol.

## `nP.cascade()` and `.cas()`

| Call form | Supported input and result |
| --- | --- |
| `nP.cascade(stage)`<br>`nP.cascade(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stage,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options`<br>`)` | Wraps one nPort in a new result with the same ports. A single stage can be a closed network, a one-port, or a multiport. |
| `nP.cascade(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stage1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stage2,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`...`<br>`)` | Connects successive two-ports from port 2 to port 1. Returns a two-port. |
| `nP.cascade(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stage1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`termination,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options`<br>`)` | A final one-port such as `Short()`, `Open()`, or `Load()` terminates the two-port chain. Only the chain's input remains exposed. |
| `stage1.cas(stage2)` | Connects exactly two two-ports and returns a new two-port. Use `nP.cascade()` to supply network options. |

A cascade keeps the internal connections of its stages for supported DC and detection analyses. In a multi-stage cascade, port 1 of the first stage is the input. Port 2 of the last two-port is the output if there is no final termination. Since `.cas()` returns a two-port, call `.cas()` on that result to append another two-port. See the [transformer example](#chain-two-ports-and-terminate-a-cascade).

## Request an analysis

Pass one trailing options object to `nodal()` or `cascade()`. With or without that object, construction combines the available S-parameters. The optional `analysis` object requests additional results. Omit an analysis key when unused. The only accepted keys are `dc`, `noise`, `intermodulation`, and `detection`.

| Analysis | `nodal()` options | `cascade()` options | Requirements and output |
| --- | --- | --- | --- |
| S-parameters | No request needed | No request needed | At least one exposed port for an S-parameter measurement. Read selectors such as `s11mag` or `s21dB` with `.out()`. |
| DC operating point | `{analysis: {dc: true}}` | `{analysis: {dc: true}}` | Works with supported DC models, including closed circuits. Read component or node measurements with `.out()`. |
| DC voltage at a port | `{analysis: {dc: {port: 1, voltage: 75}}}` | `{analysis: {dc: {port: 1, voltage: 75}}}` | Holds the selected external port at a finite signed voltage, in volts, relative to ground. Requires an exposed port and a physical DC return path. |
| Noise figure and floor | `{analysis: {noise: true}}` | `{analysis: {noise: true}}` | Default pair is input 1 and output 2. Noise figure and floor need distinct exposed ports. Intrinsic covariance can also be read separately. |
| Two-tone intermodulation | `{analysis: {intermodulation: true}}` | `{analysis: {intermodulation: true}}` | Configure `nP.global.twoTone` before constructing the parts. Default pair is input 1 and output 2. Request a different pair when needed. |
| Weak-signal power detection | `{analysis: {detection: settings}}` | `{analysis: {detection: settings}}` | Requires an RF input port. Reads a steady DC voltage difference from a single CW input or a sweep of input powers. See the field list below. |

The returned nPort keeps the requested records in `network.analysis`. It also keeps the combined S-parameter record in `network.analysis.sParameters`, even with no additional request. See [nPort result objects](./nport-results.md#stored-analysis-results) for the stored fields and [`.out()`](./network-output.md) for measurement tables. Supported externally biased nonlinear networks can solve a DC operating point during construction to set RF bias. That point is available as `network.operatingPoint` and can be read through `.out()` even without `dc: true`. See [DC bias analysis](../dc-bias-analysis.md) for topology and device limits.

### Noise and intermodulation options

Both `nodal()` and `cascade()` accept `analysis: {noise: true, intermodulation: true}`. Replace either `true` with an options object to select the ports and conditions for that analysis record. Omit settings to use the defaults below.

| Field | Applies to | Default and meaning |
| --- | --- | --- |
| `inputPort` | Both | `1`. Positive integer input port number on the resulting network. |
| `outputPort` | Both | `2`. Positive integer output port number on the resulting network. |
| `source` | Noise | Matched source by default. Use `{reflection: gamma}`, where `gamma` is a real number or an nP complex value with magnitude below 1. |
| `terminations` | Noise | Map from non-source port numbers to `{reflection, temperature}`. Reflection defaults to 0 and its magnitude must be at most 1. Temperature is nonnegative kelvin. The output load defaults to 0 K and other loads to the reference temperature. |
| `referenceTemperature` | Noise | `290` K. Sets source noise and the default for unused-port terminations. Must be positive and finite. |
| `products` | Intermodulation | All supported products. To select a subset, pass a nonempty array of names from [the product list](./network-output.md#intermodulation-and-harmonics). |

The noise request stores the port pair, noise conditions, covariance, and combined noise table. The intermodulation request stores the port pair, product names, and table. Noise figure and noise floor require distinct input and output ports. The noise measurement temperature is separate from each component's construction temperature.

Use `NF`, `noiseFloor`, and `ip3` to read the respective configured pairs. Without a saved pair, these selectors default to output 2 from input 1. For another pair, use explicit selectors such as `NF41dB`, `noiseFloor41dBmHz`, and `IM3lower41dBm`. The `intermodulation` selector expands the products saved by an explicit request. See the [four-port example](./network-output.md#compare-the-through-and-coupled-ports).

### Detection options

| Field | Default and meaning |
| --- | --- |
| `frequencyHz` | Required positive frequency already present on the constructed network grid, in Hz. |
| `inputPowerDbm` | Required available input power in dBm. Accepts one number, a nonempty array, or `{start, stop, points}` with distinct finite endpoints and at least two points. A range includes both endpoints and can descend. `-Infinity` represents RF off. |
| `inputPort` | `1`. The external port that receives the CW input. |
| `outputNodes` | Required pair `[positive, negative]` of existing node labels. The measured voltage is the first node minus the second. |
| `outputPath` | `''`, the root node namespace. Use a placement path for nodes inside a stage, such as `'p2'` for the second stage of a cascade. |

Detection uses the constructed RF network to find the RF signal at supported `D()` junctions and solves their second-order DC response with the actual bias and load network. Every stage needs a supported DC model. `Attn()` supplies a resistive DC equivalent and can precede the detector. `Amp()` requires an additional DC equivalent, so a cascade using `Amp()` directly raises a missing DC model error. Include the physical return, and keep the input within the weak-signal limits. Detection uses its own matched CW excitation and requires a network without an attached modulation signal. See the [direct and cascaded detector example](./diodes.md#example-·-schottky-power-detector).

For propagation of sampled signals, analog tones, or VNA signals, pass `{signal: tx, inputPort: 1}` as network options, where `tx` is from `nP.mod()`. The `inputPort` default is 1. This top-level port setting is independent of the port settings inside `analysis`. Set the required signal grid before constructing the circuit. See [Time-domain and digital signals](./signals.md).

## Runnable example

**Engineering request:** “Apply 75 V DC at port 1 of a 75 Ω resistor terminated by a short. Show the current and S11 at 1 GHz. Build it with both `nodal()` and `cascade()`.”

Save as `terminated-resistor.html` alongside `nP.js`. Both networks report **75 V**, **1 A** entering the resistor's first terminal, and **`s11mag = 0.2`** with the default 50 Ω reference.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Terminated resistor</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var r1 = nP.R(75);
        var short = nP.Short();
        var options = {analysis: {dc: {port: 1, voltage: 75}}};

        var nodalNetwork = nP.nodal(
            ['R1', r1, 1, 2],
            [short, 2],
            ['out', 1],
            options
        );
        var cascadeNetwork = nP.cascade(r1, short, options);

        var nodalDc = nodalNetwork.out('v12', 'i1', {component: r1});
        var cascadeDc = cascadeNetwork.out('v12', 'i1', {component: r1});
        var nodalRf = nodalNetwork.out('s11mag', {units: {frequency: 'GHz'}});
        var cascadeRf = cascadeNetwork.out('s11mag', {units: {frequency: 'GHz'}});

        nP.lineTable({inputTable: [nodalDc], title: 'Nodal DC', metricPrefix: 'none'});
        nP.lineTable({inputTable: [cascadeDc], title: 'Cascade DC', metricPrefix: 'none'});
        nP.lineTable({inputTable: [nodalRf], title: 'Nodal RF'});
        nP.lineTable({inputTable: [cascadeRf], title: 'Cascade RF'});
    </script>
</body>
</html>
```

### Chain two-ports and terminate a cascade

*Place an ideal 1:2 transformer between two 50 Ω transmission lines. Compare S11 and S21 from chained `.cas()` calls with a single `nP.cascade()` call from 1 to 3 GHz. Then short the output and read the input reflection.*

`trf(0.5)` sets the primary-to-secondary voltage ratio to 0.5. With a matched 50 Ω output, the primary sees 12.5 Ω. The two ways of composing the stages give the same two-port response. S11 is about **−4.44 dB** and S21 is about **−1.94 dB** across the sweep. The matched lines add phase delay. The reflection comes from the impedance transformation.

Adding `Short()` as the last stage of `cascade()` leaves only the input port exposed. The circuit is lossless and reflects all the incident power, so `s11mag` is **1**. The reflection phase varies with frequency and is about **+41.24° at 2 GHz** at the input reference plane.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Transformer cascade and short termination</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.Ro = 50;
        nP.global.fList = nP.global.fGen(1e9, 3e9, 5);

        var inputLine = nP.Tlin(50, 0.0254);
        var transformer = nP.trf(0.5);
        var outputLine = nP.Tlin(50, 0.0127);
        var short = nP.Short();

        var chained = inputLine.cas(transformer).cas(outputLine);
        var cascaded = nP.cascade(inputLine, transformer, outputLine);
        var terminated = nP.cascade(inputLine, transformer, outputLine, short);

        var outputOptions = {units: {frequency: 'GHz'}};
        var chainedResponse = chained.out('s11dB', 's21dB', outputOptions);
        var cascadedResponse = cascaded.out('s11dB', 's21dB', outputOptions);
        var reflected = terminated.out('s11mag', 's11ang', outputOptions);

        nP.lineTable({inputTable: [chainedResponse], title: 'Two-port from chained .cas() calls'});
        nP.lineTable({inputTable: [cascadedResponse], title: 'Two-port from nP.cascade()'});
        nP.lineTable({inputTable: [reflected], title: 'One-port with a shorted output'});
    </script>
</body>
</html>
```
