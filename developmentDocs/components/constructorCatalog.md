<!-- Modified: 2026-12-21 -->
# nP constructor catalog

This catalog covers the 67 public functions that produce n-port objects from `src/np-nport/src/index.js`, the digital waveform functions from `src/np-digital`, and the exported math and low-pass prototype functions. Each JS call below spells out the **current defaults** where they exist. Each argument or property appears on its own line. Units are in comments. Each constructor has its own heading and code block.

Parameter spelling follows the public API. Legacy positional names such as `R`, `N`, `Z`, and `Length` retain their source capitalization; physical options use `lowerCamelCase` property names. Positional argument order matters. Named object properties follow one presentation order: geometry, material and loss, then temperature.

Set the analysis frequencies before constructing components. The shared defaults are:

```js
// Shared analysis defaults and length units
nP.global.fList = [2e9]; // Hz
nP.global.tList = [];    // s; time samples for digital sources
nP.global.Ro = 50;       // Ω
nP.global.Temp = 293;    // K

const mil = 25.4e-6;     // m; used in the examples below
const inch = 0.0254;     // m
```

If `nP.global.twoTone` is set, constructors also create S and noise rows at the required product frequencies.

Frequency lists may include 0 Hz for digital waveform analysis. Ideal RLC branches use their exact DC circuit limits: a series capacitor opens, a shunt inductor shorts, and a series inductor or shunt capacitor becomes a through connection. Composite branches preserve any resistor that remains in the DC path. `mstep()` and `mbend()` become through connections, and `mcross()` becomes an ideal four-port junction. Their singular impedance or admittance metadata at 0 Hz is recorded as `null`. `mcross()` also uses that junction limit just above DC while its parasitic effects are below one part per million; the full admittance reduction loses precision there. The current `mlin()` and `mclin()` models produce lossless DC transmission even with finite conductor resistivity; they need a separate DC resistance model before their 0 Hz insertion loss can be treated as physical. `Shift90()` remains a frequency-independent phase fixture and should not be used as a physical DC path in a real-waveform analysis.

### Request analyses when building the network

Both `nP.nodal(...rows, options)` and `nP.cascade(stage1, stage2, options)`
take an optional trailing options object. A packed list of nodal rows is also
accepted as `nP.nodal(rows, options)`; include the final `['out', ...]` row.
Only `analysis`, `signal` and `inputPort` are accepted as top-level options.
Use finite complex S entries with a consistent square matrix at every frequency.
Each noise covariance matrix must match its S row in frequency and dimensions.
Two terminals of one component may share a node. The RF and intermodulation
solvers both retain that connection when subtracting the component S matrix.
A nonfinite connection inverse raises a RangeError with the failing frequency.
Check for isolated loops or parallel ideal shorts.

A bare `['out']` closes the circuit without external ports. A zero-port nPort
retains its connections for DC and schematics, with one empty S matrix per
frequency. `cascade(loop, options)` accepts it as the sole stage. When
connecting stages, supply two-port stages followed by an optional
one-port termination. A terminated cascade exposes only Port 1.

For a load-dependent operating point, pass all stages to one `cascade()`
call. It solves automatic bias on the complete circuit before combining
the RF responses. Each `first.cas(second)` call evaluates two two-ports
and returns the same S-parameter analysis metadata as a two-stage cascade.
A zero feedback denominator raises an error with the affected frequency.

A single-stage cascade copies the S, noise, signal and global data and
preserves a previously applied DC port drive for repeated analysis.
Use `analysis.dc: {port, voltage}` to replace the drive. Detection holds the
same drive during the RF-off baseline solve. A new multi-stage circuit needs
its own port drive on the completed network.

A component row can be `[r1, 1, 2]` or `['R1', r1, 1, 2]`. The optional
first string is a unique schematic designator for that occurrence. It does
not participate in electrical analysis. Named rows also work inside component
groups. Each group in a grouped drawing appears in `result.graph.groups` with its component IDs, internal nodes, wire indices and external terminals. The independent `localLayout` gives component and wire geometry, bounds and boundary terminals relative to the first exposed terminal. Grouping alone preserves placement and analysis. To move a unique group in the drawing, add `['filter', 100, -40, 'move']` after output, crossover and alignment rows and before analysis options. The offsets are multiples of 10 SVG units, positive right and down. The move changes no electrical results. Use a unique group name in `alignX` or `alignY` to align its center. After alignments, `['filter', 'horizontal', 'mirror']` exchanges top and bottom, while `vertical` exchanges left and right. Use `['filter', 'CL1.1', 'CL3.3', 0, 'rotate']` to aim CL3.3 directly right of CL1.1. Specify the final direction in signed multiples of 5° counterclockwise from the right. The engine computes the turn at full precision. The local drawing turns as a unit, with a separate extension to the grid for each off-grid connection. Only the extension changes angle if needed to stay within 40 SVG units. Labels stay upright.

Paths and nodal require components, `out`, then optional crossovers, alignments and group operations in that order. Both can route to measurement ports declared in `annotations` on a closed drawing. Unknown schematic options produce an error. Paths, nodal and cascade share wire markers, a grid-rounded 40-unit margin, `graph.nodeNumbers`, label bounds and wire endpoints (`from`, `to`). Cascade retains stage connections and construction metadata.

For a rotated multiport group, you can omit the outside connections of tapped output rails when each rail has one remaining terminal inside and one outside. Keep the junction sentences. The layout prefers left-to-right flow where the leads permit it. If the rotated group blocks a horizontal exit or the runs crowd together, the solver can use the rotated lead directions. An explicit route fixes the direction and can leave a dashed drawing if the connections cannot fit.

Designators start with a letter or underscore and may contain letters, digits, underscores, and hyphens. The name `out` is reserved.

A direction string may follow the electrical nodes, as in
`['R1', r1, 1, 2, 'right']` or `['T1', t1, 4, 2, 3, 'T1.2 right down']`.
Alignment rows follow `out` and precede the options object, for example
`['R1', 'T1.2', 'alignY']`. The normalizer keeps these drawing instructions
with the schematic metadata. They use the same renderer as the standalone
`paths` input and leave the electrical results unchanged.

For example, set `var options = {analysis: {dc: true, noise: true}};` and pass
it when building a supported two-port. Read its S-parameters with
`network.out('s21dB')`.

Use `network.out(...selectors, options)` for all network tables. Each call
returns one table. Combine frequency-based RF, noise and intermodulation
measurements in the same call. Read DC and detection in their own calls.

- `dc: true` solves the operating point. For a resistor use
  `network.out('resistorOhms', 'v12', 'i1mA', {component: r1})`. Omit
  `component` for all `nP.R()` placements. The same call works with an
  automatically solved operating point.
- `dc: {port: 1, voltage: 75}` holds external Port 1 at +75 V relative to
  ground during DC analysis. Port numbers start at 1 and follow the network's
  external order. Provide a DC return path. The source affects RF only through
  the solved bias of supported nonlinear devices and adds no schematic branch.
- `noise: true` requests whole-network noise figure and output noise density.
  Read them with `network.out('NF', 'noiseFloor')`.
- `intermodulation: true` requests network IM2/IM3, second harmonics and output
  intercepts. Set `global.twoTone` before creating parts. Use
  `network.out('NF', 's21mag', 'ip3')` for a combined RF table, where `NF` is
  noise figure in dB and `ip3` is lower-product output IP3 in dBm. Use
  `network.out('intermodulation')` for the requested set of product columns.
  To select that set, use `intermodulation: {products: ['IM3lower', 'OIP3lower']}`.
- `detection: {frequencyHz: 1e9, inputPowerDbm: {start: -90, stop: -60, points: 7},
  inputPort: 1, outputNodes: [positive, negative]}` requests weak-signal diode
  detection. Input power may also be a scalar or an array. Use
  `network.out('deltaVoltageuV')` for the RF-induced voltage or
  `network.out('detectedVoltage')` for the total DC output in volts.
  Choose node labels in the network's DC topology and use `outputPath` for
  nested nodes. In a two-stage cascade, root nodes 1, 2 and 3 are the
  input, stage junction and output.

Noise and intermodulation default to input port 1 and output port 2. Use
`{inputPort, outputPort}` on the corresponding request to select other ports.
Noise also accepts `source`, `terminations` and `referenceTemperature`.
The trailing options may also carry the existing `signal` and `inputPort`
settings. Detection uses its own CW excitation and requires a network without an
attached modulation signal.

Electrical constructors attach immutable internal `_dcModel` descriptors. Existing `nodal()`, `cas()` and `cascade()` retain their component connections and DC models for `analysis.dc`. The [shared DC analysis contract](../analysis/dcAnalysis.md) and [constructor-by-constructor DC audit](dcConstructorAudit.md) describe model coverage, topology preservation, missing-model requirements and the planned initial-estimate/nonlinear-refinement workflow. The linear, NPN/PNP, NJF/PJF, NMOS/PMOS, MESFET, HEMT and diode nonlinear network DC solvers are implemented. A network containing `V()` and nonlinear devices automatically solves DC and rebuilds device RF/noise/nonlinear data before RF combination. Its solved result is `network.operatingPoint`. Both diode adapters preserve their own model laws; standalone fixed-Q APIs retain their behavior. New electrical constructors must supply the same descriptor contract and pass export-coverage tests.

Every n-port constructor uses `nP.global.fList` by default. For an independent frequency grid, pass `{fList: frequencies}`. Constructors that already take an options object accept `fList` in that object. Positional constructors accept it in a final options object after their existing arguments. No-argument fixtures accept the options object as their first argument. `lpfGen()` accepts it after the filter array. The default for every optional `fList` is the current `nP.global.fList` when the component is created.

```js
var frequencies = [1e9, 1.5e9, 2e9];
var resistor = nP.R(75, nP.global.Temp, {fList: frequencies});
var inductor = nP.L(5e-9, {fList: frequencies});
var amplifier = nP.Amp({gainDb: 20, fList: frequencies});
var attenuator = nP.Attn(3, nP.global.Temp, {fList: frequencies});
var junction = nP.Tee({fList: frequencies});
var line = nP.mlin({width: 23 * mil, fList: frequencies});
var filter = nP.lpfGen(undefined, {fList: frequencies});
```

Each nPort stores a copy of its selected frequency list and analysis settings. Components in one `nodal()` or `cascade()` circuit must have matching frequency rows. Call `nP.global()` to create and select an independent circuit context. It holds its own `fList`, `tList`, `twoTone`, `Ro`, and `Temp`; `nP.global(g)` selects an earlier context `g` again. Existing `nP.global.fList` and related property calls use the selected context. `nP.global.tGen(start, stop, points)` returns a uniformly spaced time list in seconds, including both endpoints. Two-tone analysis still requires positive first-tone frequencies and a positive spacing.

`fGen(start,stop,points)` requires finite numeric endpoints and an integer
count >=1; one point returns `[start]` after validating both endpoints.
Descending, constant and signed frequency lists remain supported.
`tGen(start,stop,points)` requires finite endpoints, `stop > start` and an integer
count >=2, since sampled analysis needs a time interval. Both return fresh
arrays, preserve exact endpoints for multi-point lists, reject counts above
the JavaScript array-length maximum (4294967295), and reject overflow or spacing
that collapses adjacent points in a nonconstant interval. They do not assign
`fList`/`tList`. See [grid generation](../analysis/gridGeneration.md).

The 64 symbol-backed direct RF component constructors record internal schematic metadata and have bundled runtime symbols. Composite RLC parts retain their resistance, inductance, and capacitance values in schematic metadata; transformers retain their turns ratio. `lpfGen()` inherits a cascade tree from the components it constructs. `mbend({turn: 'left'})` selects a left-turn drawing; the default is a right turn. The turn changes only the drawing, not the bend S-parameters. `cas()` and `cascade()` preserve their construction tree. `nodal()` records each component placement's port-to-node assignments and the external port order. When a completed nodal nPort is used as a component, the renderer gives it a `nodal` block with the matching number of ports. Two-port circuits with a series path and simple shunt branches are laid out from their port-to-node connections; tree-shaped multiport circuits use their node connections for placement. Nodal circuits with loops use automatic wiring or explicit routes.

The automatic graph layout infers straight runs from uniquely opposed, connected
terminal directions. It constrains their electrical axes before routing and uses
shared measured body/caption separation, so label width can expand spacing without
introducing a jog. Genuine turns and ambiguous fanouts retain their topology.
Measured compaction removes unused initial gaps, with separate ink, caption,
terminal-escape and external-port envelopes. Branch-region order and existing
loop embeddings are retained; loop interiors are not compacted.
No new options or symbol-specific alignment settings are required.

Constructor source calls `schematicPart(publicName, parameters)` instead of naming an SVG. The generated constructor map reads `schematics/symbol-catalog.json`, and the symbol check verifies that the selected runtime symbol has the same port count as the returned nPort.

`nP.schematic(circuit, options)` accepts `options.annotations` for nodal networks, cascades and drawing objects. The drawing object itself contains only `paths`. Each `paths` array requires exactly one `out` row, even with port annotations. Cascades generate series rows internally for the shared layout engine. Stage order sets node numbers starting at 1. Use `boxClearance` between stages and `wireClearance` between parallel runs on an open chain with bends. In `paths`, use integer nodes or names such as `input` and `output` with `['out', 'input', 'output']`. Use `['out']` for no external ports. Measurement ports in the options affect only the drawing. The call mounts the drawing and returns `{svg, svgText, graph, error}`. Route sentences define wiring. Flat and grouped networks share the same layout as drawing objects. The retired `shapes` option reports a migration error. `error` is null on success; on failure the drawing properties are null and the error is returned so later JavaScript can continue. The `svg` property is the displayed SVG element. `graph` contains component placements, nodes, wires, port coordinates, and the viewBox; cascades also include their construction tree. Inspect `graph.components` and their `ports` for node assignments. Editing the graph snapshot leaves the circuit and drawing unchanged.

Draw a one-port detector with its actual RF input and internal DC measurement nodes. Use route sentences for the load and bypass branches.
Simple R/L/C captions now use engineering SI prefixes, preserving significant
digits and numerical data. Named/long node IDs use measured rounded enclosures
rather than overflowing fixed circles. See [schematic language](../schematics/schematicLanguage.md).

`nP.schematic(network)` defaults to `dots: {ports: true, nodes: true, terminals: false}`. Set `dots: {terminals: true}` to add dots where wires meet component leads; fields omitted from `dots` keep their defaults. These boolean options change presentation only and work with nodal, grouped, cascade and signal-path drawings. Circled node-number labels, actual wire-junction dots and intrinsic canonical-symbol artwork remain visible. See [Dot options](../../docs/guide/schematics.md#dot-options).

Cascade draws each nodal stage as a single block in both views. A final one-port exposes only its input. Draw the original nodal network separately to see its components and routes. The cascade graph lists connections between visible terminals. Each stage supplied to a multi-stage `nP.cascade()` has one symbol by default (`view: 'blocks'`). Request `view: 'detail'` to expand nested cascades. Chained `.cas()` appends individual stages, preserving explicit cascade boundaries and reused subchains. Use `showBox: true` in either view for blue box outlines.

The top-level `axes`, `junctions` and `flipVertical` options are retired. Mirror individual symbols with fields such as `CL1.1 mirror` and direct wires with route sentences. Use `R1.2 right corner down V1.1` for a horizontal resistor feeding a vertical source or `T1.1 down R1.1` for a downward tee branch. The `junction` endpoint routes a shared node and `dots.junctions` controls its dots.

Named `nodal()` rows also accept from-to wire sentences after the terminal nodes. For example, `['R1', r1, 1, 2, 'R1.2 right R2.1']` gives the route on node 2. These strings remain drawing metadata. The electrical connection comes from the node list. See [from-to wire sentences](../schematics/schematicLanguage.md#from-to-wire-sentences) for the shared `paths` and `nodal()` syntax.

The renderer groups nodes along each straight run. Circled node numbers share one row above a horizontal run or one column to the right of a vertical run; if symbol ink blocks a group, the whole row or column shifts by a grid step. It uses the symbol body and leads for clearance, so empty space inside a bend's bounding box does not force the numbers away from the wire.

## Lumped components

Positional arguments are JavaScript numbers. `R`, `L`, and `C` are the preferred series two-port names; `se` and `pa` expand to series and parallel.

R/L/C values must be finite nonnegative numbers in Ω/H/F. Strings, booleans,
null, arrays, NaN and infinities reject with a constructor/parameter error.
Zero R/L is a short and zero C is an open; shared series/parallel branch rules
retain these limits at DC and RF, including exact lossless LC resonance.
Negative values are not passive elements and now reject rather than creating
an RF result with an unsupported DC descriptor. Resistor temperatures must be
finite nonnegative kelvin. R remains numeric-only in its first argument;
existing seR/paR object forms remain available.

The lumped, ideal-component and transformer constructors validate captured
reference impedance (finite positive Ω), temperature (finite nonnegative K),
finite frequency entries and options-object type. Empty construction grids
and signed frequency rows remain supported; two-tone analysis retains its
positive-frequency requirements. Computed nonfinite RF/noise values reject
with a numeric-range error. This does not impose arbitrary component-value
ceilings or change public argument positions/defaults. See
[numeric validation](numericValidation.md) for coverage and limits.

### `R`

```js
// R: Resistor
nP.R(
    75,             // R: resistance, Ω
    nP.global.Temp  // temperature: K
);
// returns an nPort object
```

The resistance is a numeric positional argument in ohms, default 75; a
first-argument object is rejected. Optional temperature remains the second
argument and `{fList}` remains the third. For example,
`nP.R(75, 290, {fList: frequencies})` selects 75 Ω at 290 K on that grid.

### `seR`

```js
// seR: series Resistor
nP.seR(
    75,             // R: resistance, Ω
    nP.global.Temp  // temperature: K
);
// returns an nPort object

nP.seR({
    resistance: 75,             // Ω
    temperature: nP.global.Temp // K
});
// returns an nPort object
```

### `paR`

```js
// paR: parallel Resistor
nP.paR(
    75,             // R: resistance, Ω
    nP.global.Temp  // temperature: K
);
// returns an nPort object

nP.paR({
    resistance: 75,             // Ω
    temperature: nP.global.Temp // K
});
// returns an nPort object
```

### `L`

```js
// L: Inductor
nP.L(
    5e-9 // L: inductance, H
);
// returns an nPort object
```

### `seL`

```js
// seL: series Inductor
nP.seL(
    5e-9 // L: inductance, H
);
// returns an nPort object
```

### `paL`

```js
// paL: parallel Inductor
nP.paL(
    5e-9 // L: inductance, H
);
// returns an nPort object
```

### `C`

```js
// C: Capacitor
nP.C(
    1e-12 // C: capacitance, F
);
// returns an nPort object
```

### `seC`

```js
// seC: series Capacitor
nP.seC(
    1e-12 // C: capacitance, F
);
// returns an nPort object
```

### `paC`

```js
// paC: parallel Capacitor
nP.paC(
    1e-12 // C: capacitance, F
);
// returns an nPort object
```

### `seSeRL`

```js
// seSeRL: series Series Resistor Inductor
nP.seSeRL(
    75, // R: resistance, Ω
    5e-9  // L: inductance, H
);
// returns an nPort object
```

### `sePaRL`

```js
// sePaRL: series Parallel Resistor Inductor
nP.sePaRL(
    75, // R: resistance, Ω
    5e-9  // L: inductance, H
);
// returns an nPort object
```

### `paSeRL`

```js
// paSeRL: parallel Series Resistor Inductor
nP.paSeRL(
    75, // R: resistance, Ω
    5e-9  // L: inductance, H
);
// returns an nPort object
```

### `paPaRL`

```js
// paPaRL: parallel Parallel Resistor Inductor
nP.paPaRL(
    75, // R: resistance, Ω
    5e-9  // L: inductance, H
);
// returns an nPort object
```

### `seSeRC`

```js
// seSeRC: series Series Resistor Capacitor
nP.seSeRC(
    75, // R: resistance, Ω
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `sePaRC`

```js
// sePaRC: series Parallel Resistor Capacitor
nP.sePaRC(
    75, // R: resistance, Ω
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paSeRC`

```js
// paSeRC: parallel Series Resistor Capacitor
nP.paSeRC(
    75, // R: resistance, Ω
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paPaRC`

```js
// paPaRC: parallel Parallel Resistor Capacitor
nP.paPaRC(
    75, // R: resistance, Ω
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `seSeLC`

```js
// seSeLC: series Series Inductor Capacitor
nP.seSeLC(
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `sePaLC`

```js
// sePaLC: series Parallel Inductor Capacitor
nP.sePaLC(
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paSeLC`

```js
// paSeLC: parallel Series Inductor Capacitor
nP.paSeLC(
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paPaLC`

```js
// paPaLC: parallel Parallel Inductor Capacitor
nP.paPaLC(
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `seSeRLC`

```js
// seSeRLC: series Series Resistor Inductor Capacitor
nP.seSeRLC(
    75, // R: resistance, Ω
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `sePaRLC`

```js
// sePaRLC: series Parallel Resistor Inductor Capacitor
nP.sePaRLC(
    75, // R: resistance, Ω
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paSeRLC`

```js
// paSeRLC: parallel Series Resistor Inductor Capacitor
nP.paSeRLC(
    75, // R: resistance, Ω
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

### `paPaRLC`

```js
// paPaRLC: parallel Parallel Resistor Inductor Capacitor
nP.paPaRLC(
    75, // R: resistance, Ω
    5e-9, // L: inductance, H
    1e-12  // C: capacitance, F
);
// returns an nPort object
```

The combined RLC constructors capture `nP.global.Temp` for passive noise; they have no temperature argument. They are older convenience models. Use separate parts with `nP.nodal()` when the circuit topology should be visible.

### `trf`

```js
// trf: transformer
nP.trf(
    0.5 // N: turns ratio, dimensionless
);
// returns an nPort object
```

### `trf4Port`

```js
// trf4Port: transformer 4 Port
nP.trf4Port(
    0.5 // N: turns ratio, dimensionless
);
// returns an nPort object
```

### `trfAuto`

```js
// trfAuto: ideal three-port center-tapped autotransformer
nP.trfAuto();
// returns a three-port nPort object
```

Port 1 is the center tap; ports 2 and 3 are the winding ends. The two half-windings are series-aiding, giving a 2:1 full-winding to half-winding turns ratio. Every port uses the configured reference impedance. Its canonical schematic symbol is bundled with the constructor.

## Voltage source

### `V`

`V()` returns a floating two-port nPort. Port 1 is positive relative to port 2. The default DC voltage is 1 V; finite negative and zero voltages are supported.

```js
// A DC supply with explicit incremental frequency rows.
nP.global.fList = [0, 1e6];
var v1 = nP.V(1); // voltage: V
var short = nP.Short();
var rail = nP.nodal(
    [v1, 1, 2],
    [short, 2],
    ['out', 1]
);
var incrementalReflection = rail.out('s11Re');
```

The equivalent object form is `nP.V({voltage: 1, fList: [0, 1e6]})`. The positional form accepts `{fList}` as its second argument. Without an explicit grid it uses current `global.fList`, including the usual added two-tone analysis frequencies. Unknown/conflicting options, nonfinite voltage, invalid frequencies and nonpositive reference impedance are rejected.

At 0 Hz the source's incremental S entries are `[s11, s12, s21, s22] = [0, 1, 1, 0]`. At every positive frequency the entries are `[1, 0, 0, 1]`: the supply is open at both RF ports. A tee with that supply on its shunt branch becomes an ideal through between the remaining ports. An external bypass capacitor still contributes its own RF impedance. This is the selected ideal DC-feed convention. Explicit source-noise covariance is zero at every frequency.

`.source` reports `{type: 'voltage', voltage, positivePort: 1, negativePort: 2, rfModel: 'open', noiseModel: 'noiseless'}`. The immutable `_dcModel` separately records `V1 - V2 = voltage`; neither port is grounded internally. The source uses the canonical `voltage-source` symbol with the same terminal polarity.

The through S row is only an incremental model: the example above reports `s11Re = -1` at 0 Hz and `1` at 1 MHz. To solve the 1 V rail, request `{analysis: {dc: true}}` in the construction call. `V()` does not add an RF/FFT signal. DC source constraints and the resulting resistor currents are separate from S-parameters.

### `paV`

`paV(voltage = 1, options)` or `paV({voltage, fList})` is the shunt source.
Ports 1 and 2 share a through node held at the signed DC voltage relative
to ground. The incremental RF model is a through at positive frequencies
and a shunt short at 0 Hz. The source adds zero noise. The canonical
`parallel-voltage-source.svg` symbol shows the branch and its ground.
A cascade of `paV(75)` and `paR(75)` gives 75 V at both external ports
and 1 A through the resistor when DC analysis is requested.

## DC operating point

### DC request

Request `{analysis: {dc: true}}` from `nodal()` or `cascade()`. For a single component, use `nP.cascade(part, options)`. Use `network.out()` to read tables for a supported linear, NPN/PNP, NJF/PJF, NMOS/PMOS, MESFET, HEMT or diode nonlinear DC model. Capacitors open, inductors short, and physical/resolved resistances remain. RF measurement ports add no DC loads. Missing physical DC models and unsupported definitions produce errors listing their placement paths. Networks containing `V()` and nonlinear devices run this DC solve automatically before RF combination and expose the result as `.operatingPoint`. Purely linear networks retain explicit `analysis.dc` analysis.

```js
// resistorDC: nodes 6 and 7 are the two RF ports.
nP.global.fList = [1e6, 1e9];
var c1 = nP.C(1e-9);
var c2 = nP.C(1e-9);
var t1 = nP.Tee();
var t2 = nP.Tee();
var v1 = nP.V(1);
var r1 = nP.R(50);
var r2 = nP.R(75);
var r3 = nP.R(50);
var ground = nP.Ground();
var network = nP.nodal(
    [c1, 6, 1],
    [t1, 8, 1, 2],
    [v1, 8, 9],
    [ground, 9],
    [r1, 2, 3],
    [r2, 3, 4],
    [t2, 10, 4, 5],
    [r3, 10, 11],
    [ground, 11],
    [c2, 5, 7],
    ['out', 6, 7],
    {analysis: {dc: true}}
);
var rf = network.out('s11dB', 's21dB', 's12dB', 's22dB');
var resistorCurrent = network.out('i1mA', {component: r1, label: 'R1'}); // table: 5.714285714 mA
// dc.nodes: node 2 = 1 V, node 3 = 0.714285714 V, node 5 = 0.285714286 V.
// dc.ports: nodes 6 and 7 have voltage null and DC current 0.
```

`dc.nodes` contains `{path, node, internal, voltage}` rows; root node labels have `path: ''`. `dc.components` contains placement paths (`p1`, `p2`, …, with nested paths such as `p5/p1`), constructor/model identity, quality, `terminalVoltages`, `terminalCurrents` and primitive `elements`. Voltages are volts and currents are amperes entering the numbered terminal. Thus `v1` has a negative port-1 current while delivering power. The example's three resistor currents are `1 / 175 A`, or `5.714285714 mA`.

`null` means an absolute voltage or ideal current is undetermined; `dc.diagnostics` explains it. Nodes 6 and 7 float at DC because their coupling capacitors open. Their undefined voltages do not prevent the internal resistor loop from solving. Equal parallel ideal sources can have nonunique source-current division; those currents remain `null`. Conflicting ideal sources throw `DC_INCONSISTENT` instead of returning a solved result.

`dc.converged` is true after residual checks. Nonlinear results include `components[].qPoint`, placement-specific `operatingPoints`, `initialEstimate` and `convergence` history. `dc.residuals` reports KCL/scaled equation residuals, `dc.linearSystem` reports rank/unknown count, and `dc.model` retains the immutable construction model. All results support structured cloning. Missing or unsupported nonlinear models throw `DC_UNSUPPORTED_MODELS` with an `issues` array; unsupported numerical ranges or failed residual checks throw `DC_NUMERICAL_FAILURE`.

An explicit `analysis.dc` call returns data while preserving the original RF/noise/signal data and `.dc` curve settings. During automatic analysis, `nodal()`/`cas()` first solve the complete DC network, rebuild independent transistor instances, and then combine their RF response. Original constructor templates remain intact. A failed solve stops RF construction. `DC_NONCONVERGENCE` reports failed nonlinear refinement; `DC_FLOATING_BIAS` reports an undetermined transistor bias. The [engineering contract](../analysis/dcAnalysis.md#implemented-linear-solve) describes reference rules, solver tolerances and numerical limits.

Both returned and automatic `operatingPoint` results provide
`.out(...selectors, options)`. Select device qPoint fields (`vgs`, `vds`, `ic`,
etc.), numbered terminal voltage/current (`v1`, `v12`, `i1`), or node `voltage`.
Append V/mV/uV or A/mA/uA as appropriate; charge-storage PIN also reports
`bulkResistance` (Ω, optional ohm/kohm suffix) and devices expose temperature K.
`{component: q1}` selects the original component model; reused templates require
a path string such as `{component:'p6'}`. Node options are `{node:3}` or
`{nodes:[positive,negative],path:''}`. Label names the selected row. Tables have
a text Component/Node column; use `lineTable({inputTable:[table],metricPrefix:'none'})`.
Undetermined observations display `undetermined`, preserving raw nulls and
determined floating differences. Selectors are required. The result stays
immutable; output rows are copies. Non-enumerable methods are omitted from JSON
and structured clones. See [DC output](../analysis/dcOutput.md) for the full API.

## External transistor bias

Use the ordinary constructors and one `nodal()` netlist. The explicit supply selects network bias automatically; no final Q point or separate solver call is required.

The schematic renderer recognizes the divider-biased stage below as `commonEmitter`.
Its layout also supports `sePaRC()` or separate Tee-led emitter R/C branches,
optional supply bypass, and equivalent PNP terminal roles. See
[the supported topology](../../docs/guide/schematics.md#divider-biased-transistor-amplifier).

```js
nP.global.fList = [1e6, 100e6];
var q1 = nP.NPN({model: '2N3904'});
var v1 = nP.V(12);
var r1 = nP.R(100e3); // upper divider resistor
var r2 = nP.R(22e3);  // lower divider resistor
var r3 = nP.R(2200);  // collector resistor
var r4 = nP.R(1000);  // emitter resistor
var c1 = nP.C(1e-9);
var c2 = nP.C(1e-9);
var t1 = nP.Tee4();
var t2 = nP.Tee();
var t3 = nP.Tee();
var ground = nP.Ground();
var amplifier = nP.nodal(
    [c1, 6, 10],
    [t1, 11, 10, 12, 13],
    [r1, 14, 11],
    [r2, 12, 15],
    [ground, 15],
    [q1, 13, 20, 30], // base, collector, emitter
    [t2, 21, 20, 22],
    [r3, 23, 21],
    [c2, 22, 7],
    [r4, 30, 31],
    [ground, 31],
    [t3, 24, 14, 23],
    [v1, 24, 25],
    [ground, 25],
    ['out', 6, 7]
);
// DC bias has already converged before these RF results are combined.
var operatingPoint = amplifier.operatingPoint;
var transistorBias = operatingPoint.components[5].qPoint;
var response = amplifier.out('s11dB', 's21dB');
```

At the default 293 K, this example gives approximately IC = 1.307764 mA, VB = 1.999633 V, VE = 1.316875 V and VC = 9.122919 V. Finite base-current loading is included. The initial fixed-VBE/beta estimate is refined with the selected card's nonlinear equations. `operatingPoint.initialEstimate` and `.convergence` report assumptions, fallback and source stepping; final acceptance uses the original circuit. Nested and reused transistors receive independent states. Purely RF examples without a `V()` supply keep their selected fixed Q points.

## Ideal components and fixtures

`Tlin`/`Tclin` require finite positive line impedances and finite nonnegative
lengths in meters. `trf`/`trf4Port` require finite numeric turns ratios; signed
ratios and the existing zero-ratio ideal limit remain valid. These checks run
before RF calculations. Their existing defaults and DC-model limitations remain.

The following constructors use no arguments for defaults; each also accepts an optional `{fList}` object.

### `Open`

```js
// Open: Open
nP.Open();
// returns an nPort object
```

### `Ground`

`nP.Ground(options = {})` returns an ideal noiseless one-port with S11 = −1 and a DC connection to the common reference. It accepts a local `fList`. In schematics, a shared return can display one ground symbol per branch. Direct electrical connections to either through terminal of the `pa...` family or either terminal of `trf()` are rejected. Use `Short()` for intentional short-circuit tests.

### `Short`

```js
// Short: Short
nP.Short();
// returns an nPort object
```

### `Thru`

```js
// Thru: Through connection
nP.Thru();
// returns an nPort object
```

`Thru()` is an ideal matched, lossless two-port with `s11 = s22 = 0` and `s12 = s21 = 1`, including at 0 Hz.

### `Load`

```js
// Load: Load
nP.Load();
// returns an nPort object
```

### `Shift90`

```js
// Shift90: Shift 90
nP.Shift90();
// returns an nPort object
```

### `Tee`

```js
// Tee: Tee
nP.Tee();
// returns an nPort object
```

### `Tee4`

```js
// Tee4: Tee 4
nP.Tee4();
// returns an nPort object
```

### `Tee5`

```js
// Tee5: Tee 5
nP.Tee5();
// returns an nPort object
```

### `seriesTee`

```js
// seriesTee: series Tee
nP.seriesTee();
// returns an nPort object
```

### `Tlin`

```js
// Tlin: Transmission line
nP.Tlin(
    60,         // Z: characteristic impedance, Ω
    0.5 * inch  // Length: m
);
// returns an nPort object
```

### `Tclin`

```js
// Tclin: Transmission coupled line
nP.Tclin(
    100,        // Zoe: even-mode impedance, Ω
    30,         // Zoo: odd-mode impedance, Ω
    1.47 * inch // Length: m
);
// returns an nPort object
```

`Tclin` has four ports. Coupled-line ports run clockwise from the upper left. `Tee4` has four ports and `Tee5` has five.

### `Coupler180`

```js
// Coupler180: ideal frequency-independent 180° directional coupler
nP.Coupler180({
    couplingDb: 10 * Math.log10(2), // dB; exact equal-power split
    fList: nP.global.fList          // Hz; optional analysis frequencies
});
// returns an nPort object
```

The default is a 3.0103 dB coupler. Port 1 is the input, port 2 is through, port 4 is forward coupled, and port 3 is isolated. A wave returning into port 2 couples to port 3. All ports are matched, and the same real, lossless S-matrix applies at every frequency, including DC. Terminate port 4 in a matched load when using port 3 as a reflection receiver.

### `Attn`

```js
// Attn: Attenuator
nP.Attn(
    3,             // attenuationDb: dB
    nP.global.Temp // temperature: K
);
// returns an nPort object

// Equivalent object form:
nP.Attn({
    attenuationDb: 3,             // dB
    temperature: nP.global.Temp   // K
});
// returns an nPort object
```

### `Amp`

The positional form is a matched, unilateral amplifier:

```js
// Amp: Amplifier
nP.Amp(
    20, // gainDb: dB
    4,  // noiseFigureDb: dB
    290 // referenceTemperature: K
);
// returns an nPort object
```

`Amp()` is equivalent to `Amp(20, 4)`. The object form is frequency flat and has these defaults:

```js
// Amp: Amplifier
nP.Amp({
    spars: [
        nP.complex(0, 0),  // s11
        nP.complex(0, 0),  // s12
        nP.complex(10, 0), // s21: 20 dB matched gain
        nP.complex(0, 0)   // s22
    ],
    fMinDb: 4,                    // dB
    gammaOpt: nP.complex(0, 0),  // complex reflection coefficient
    noiseResistanceOhms: 25,     // Ω
    referenceTemperature: 290,   // K
    im2PhaseDeg: 0,              // degrees
    harmonic2PhaseDeg: 0,        // degrees
    im3PhaseDeg: 0               // degrees
});
// returns an nPort object
```

The object form also accepts these **optional** properties. Each is omitted by default:

```js
// Amp: Amplifier
nP.Amp({
    gainDb: 20,            // dB; use instead of spars
    noiseFigureDb: 4,     // dB; sets fMinDb if fMinDb is absent; checked against the noise model
    oip2dBm: 42,          // dBm; two-tone IM2 source
    harmonicOip2dBm: 40, // dBm; second-harmonic source
    oip3dBm: 30           // dBm; IM3 source
});
// returns an nPort object
```

That last call is an **example with OIP values**, not a default call. If an OIP property is omitted, that product is not generated. `gainDb` and `spars` cannot both be supplied. The four `spars` entries are complex values in row-major order. The noise inputs must yield a valid covariance; changing only `fMinDb` can conflict with the default `noiseResistanceOhms`. OIP calibration currently requires matched, unilateral S-parameters and positive real `s21`.

## Physical microstrip components

Each physical microstrip constructor accepts no arguments for defaults or one options object. **Every property below is a JavaScript number**, with physical lengths in meters. Shared geometry is listed as widths or spacing, then height, length where applicable, and thickness. Material, loss, and temperature inputs follow. Positional values are rejected. The legacy `rho` object property is a dimensionless multiplier of copper resistivity (`1.72e-8 Ω·m`) in the line, coupled-line, tee, step, bend, and cross models. The old via-model `rho` alias already has units of Ω·m. New calls should use absolute `resistivity`.

### `mlin`

```js
// mlin: microstrip line
nP.mlin({
    width: 23 * mil,               // m
    height: 25 * mil,              // m
    length: 0.5 * inch,            // m
    thickness: 0.0000125 * inch,   // m
    relativePermittivity: 10,     // dimensionless
    resistivity: 1.72e-8,         // Ω·m
    lossTangent: 0.001,           // dimensionless
    roughnessRms: 0,              // m
    temperature: nP.global.Temp   // K
});
// returns an nPort object
```

### `mclin`

```js
// mclin: microstrip coupled line
nP.mclin({
    width: 19.1155 * mil,         // m
    spacing: 5.82185 * mil,      // m
    height: 25 * mil,            // m
    length: 719.794 * mil,       // m
    thickness: 0.0000125 * inch, // m
    relativePermittivity: 10,   // dimensionless
    resistivity: 1.72e-8,       // Ω·m
    lossTangent: 0.001,         // dimensionless
    roughnessRms: 0,            // m
    temperature: nP.global.Temp // K
});
// returns an nPort object
```

### `mtee`

```js
// mtee: microstrip tee
nP.mtee({
    commonWidth: 23 * mil,        // m, port 1
    branch1Width: 23 * mil,       // m, port 2
    branch2Width: 23 * mil,       // m, port 3
    height: 25 * mil,            // m
    thickness: 0.0000125 * inch, // m
    relativePermittivity: 10,   // dimensionless
    resistivity: 1.72e-8,       // Ω·m
    lossTangent: 0.001,         // dimensionless
    roughnessRms: 0,            // m
    temperature: nP.global.Temp // K
});
// returns an nPort object
```

### `mstep`

```js
// mstep: microstrip step
nP.mstep({
    inputWidth: 46 * mil,          // m
    outputWidth: 23 * mil,         // m
    height: 25 * mil,             // m
    thickness: 0.0000125 * inch,  // m
    relativePermittivity: 10,    // dimensionless
    resistivity: 1.72e-8,        // Ω·m
    lossTangent: 0.001,          // dimensionless
    roughnessRms: 0              // m
});
// returns an nPort object
```

### `mbend`

```js
// mbend: microstrip bend
nP.mbend({
    turn: 'right',             // 'right' (default) or 'left'; schematic orientation only
    width: 23 * mil,              // m
    // miterLength: 0,            // m; omitted by default, effective value 0
    height: 25 * mil,             // m
    thickness: 0.0000125 * inch,  // m
    relativePermittivity: 10,    // dimensionless
    resistivity: 1.72e-8,        // Ω·m
    lossTangent: 0.001,          // dimensionless
    roughnessRms: 0              // m
});
// returns an nPort object
```

### `mcross`

```js
// mcross: microstrip cross
nP.mcross({
    leftWidth: 23 * mil,          // m
    topWidth: 23 * mil,           // m
    rightWidth: 23 * mil,         // m
    bottomWidth: 23 * mil,        // m
    height: 25 * mil,            // m
    thickness: 0.0000125 * inch, // m
    relativePermittivity: 10,   // dimensionless
    resistivity: 1.72e-8,       // Ω·m
    lossTangent: 0.001,         // dimensionless
    roughnessRms: 0             // m
});
// returns an nPort object
```

### `mtfr`

```js
// mtfr: microstrip thin film resistor
nP.mtfr({
    ohmsPerSquare: 50,            // Ω/□
    width: 10 * mil,              // m
    height: 25 * mil,             // m
    length: 10 * mil,             // m
    thickness: 0.0000125 * inch,  // m
    relativePermittivity: 10,    // dimensionless
    lossTangent: 0.001,          // dimensionless
    temperatureCoefficient: 0,  // K⁻¹
    referenceTemperature: 298.15, // K
    // sections: 10              // optional positive integer; 10 for default geometry
});
// returns an nPort object
```

`mtfr` uses `nP.global.Temp` as its operating temperature. If `sections` is omitted, it is calculated from `length/width`. The legacy `temperatureReference` option has a different temperature scale; prefer `referenceTemperature`.

### `mvgnd`

```js
// mvgnd: microstrip via ground
nP.mvgnd({
    diameter: 100e-6,            // m
    height: 25 * mil,            // m
    thickness: 0.0000125 * inch, // m
    resistivity: 1.72e-8        // Ω·m
});
// returns an nPort object
```

### `mvia`

```js
// mvia: microstrip via
nP.mvia({
    diameter: 100e-6,            // m
    connectionHeight: 25 * mil,  // m
    thickness: 0.0000125 * inch, // m
    padDiameter: 0,             // m
    antipadDiameter: 0,         // m
    topPadHeight: 0,            // m
    bottomPadHeight: 0,         // m
    topStubLength: 0,           // m
    bottomStubLength: 0,        // m
    relativePermittivity: 10,  // dimensionless
    resistivity: 1.72e-8       // Ω·m
});
// returns an nPort object
```

Every physical microstrip options object also accepts `fList`, an array of frequencies in hertz, defaulting to `nP.global.fList`. For the physical object forms, use `resistivity` in Ω·m. Legacy `rho` defaults to **1** as a copper multiplier for `mlin`, `mclin`, `mtee`, `mstep`, `mbend`, and `mcross`; for `mvia` and `mvgnd` it defaults to **`1.72e-8 Ω·m`**. Do not supply `rho` and `resistivity` together. Other legacy property aliases are described in `developmentDocs/components/physicalModelApi.md`.

## NPN transistor

`NPN()` returns a three-port: **1 base, 2 collector, 3 emitter**. Select `2N3904` (default) or `BFR93A`. It uses the current `global.fList`, initially `[2e9]`, or an options-level `fList`.

`model` also accepts a plain record: `var myModel = {name: 'My NPN', parameters: {IS: 1e-15, BF: 150}}; var q1 = nP.NPN({model: myModel});`. No catalog registration or rebuild is required. `parameters` is required; omitted values use generic defaults, not a built-in part. Optional provenance strings and `inductors`/`capacitors` follow the existing catalog record shape; omitted arrays are empty and omitted name is `'custom'`. Links are metadata, never fetched. Unknown or invalid parameters are rejected; inputs are copied. See [supported parameters, units, defaults and package node mapping](../semiconductors/transistorModels.md#user-supplied-model-records). Named calls and their results are unchanged.

```js
// NPN: defaults for DC curves and the fixed RF operating point
nP.NPN({
    model: '2N3904',
    configuration: 'commonEmitter',
    bias: {
        ib: {
            start: 0,       // A
            stop: 50e-6,    // A
            points: 6
        },
        vce: {
            start: 0,       // V
            stop: 10,       // V
            points: 201
        }
    },
    qPoint: {
        ib: 20e-6,         // A
        vce: 5             // V
    },
    temperature: nP.global.Temp // K
});
```

`ivTable()` returns a chart-ready family in volts/amperes without moving the fixed RF Q point. Partial nested objects keep default fields. `commonCollector` retains IB and positive VCE but reports outward IE. `commonBase` instead uses `bias.ie` (0–5 mA, 6 points), `bias.vcb` (0–10 V, 201 points), and default `qPoint: {ie: 2e-3, vcb: 5}`. The selected `configuration` describes DC constraints; external `nodal()` connections determine RF configuration. No terminal is silently grounded.

Returned metadata includes `.bias`, `.qPoint`, `.smallSignal`, `.model` and `.dc`. The `.smallSignal` conductances use intrinsic hybrid-π definitions, including base-collector conductance in saturation; terminal resistances are reported separately. The model supplies active noise covariance and direct second/third-order current and charge sources. Intercept selectors require the normal two-tone grid before construction. They estimate direct Taylor products, omitting quadratic remixing and large-signal behavior. Package coverage and model limits are documented in [transistorModels.md](../semiconductors/transistorModels.md). Internally, fixed-Q construction and rebuilding from solved intrinsic junction voltages share one RF/noise/nonlinear builder. Reused placements can receive independent states without changing the original object. This handoff introduces no new public constructor or required user call. With an external `V()` supply, `nodal()` determines the Q point from the connected bias network before RF combination. See [external transistor bias](#external-transistor-bias).

Every completed **two-port** now has `.stability` rows `{frequency, K, deltaMag, unconditionallyStable}` and `.out('K', 'deltaMag')`. These are calculated from the final S-parameters; K values are not combined through networks. The unconditional test requires K > 1 and |Δ| < 1. A three-port transistor has no two-port K dataset. Intermediate K < 1 does not prevent network construction.

## PNP transistor

`PNP()` selects **2N3906** and exposes the same **1 base, 2 collector, 3 emitter** RF port order and methods as `NPN()`. Its physical signed defaults are:

`PNP({model: myPnpModel})` also accepts the same user-supplied record schema and generic parameter defaults as NPN. The PNP constructor supplies polarity; use physical negative Q-point currents/voltages as below.

```js
// PNP: DC curve family and fixed RF Q point
nP.PNP({
    model: '2N3906',
    configuration: 'commonEmitter',
    bias: {
        ib: {
            start: 0,       // A
            stop: -50e-6,   // A
            points: 6
        },
        vce: {
            start: 0,       // V
            stop: -10,      // V
            points: 201
        }
    },
    qPoint: {
        ib: -20e-6,        // A
        vce: -5            // V
    },
    temperature: nP.global.Temp // K
});
```

The frequency grid defaults to `global.fList`, initially `[2e9]`; options-level `fList` overrides it. `ivTable()` returns signed volts/amperes in sweep order without moving the RF Q point. PNP IB/IC are negative and the library's outward IE is negative. Common collector retains negative IB/VCE and reports IE. Common base instead uses `bias.ie` (0 to −5 mA, 6 points), `bias.vcb` (0 to −10 V, 201 points), and default `qPoint: {ie: -2e-3, vcb: -5}`. External wiring determines the RF configuration.

The returned `.bias`, `.qPoint`, `.smallSignal`, `.model`, `.dc`, `.noise` and nonlinear behavior follow the NPN contract. The 2N3906 uses its own sourced parameters, sharing the Gummel–Poon engine and SPICE defaults. It includes terminal resistances but no explicit package L/C model. Noise and direct Taylor IP limitations are the same as NPN; see [transistorModels.md](../semiconductors/transistorModels.md).

## JFET transistors

`NJF({model: myRecord})` and `PJF({model: myRecord})` accept supplied records with `parameters`, optional name/provenance and generic defaults. The constructor supplies polarity; conflicting record polarity is an error. See [supported parameters and defaults](../semiconductors/customModels.md#njf--pjf). No catalog registration or rebuild is required.

### `NJF`

`NJF({model: 'MMBF5457LT1', qPoint: {vgs: -1, vds: 10}, temperature: global.Temp, fList: global.fList})` returns a three-port in **gate, drain, source** order. These shown values are defaults. `PJF` selects `MMBFJ175LT1` with default `qPoint: {vgs: 1, vds: -10}`. Both use onsemi silicon parameter records and SPICE level-1 Shichman–Hodges equations, contact RD/RS and gate junction charge. No explicit package L/C is supplied.

### `PJF`

Both accept only `model`, `qPoint`, `bias`, `temperature` (K), `fList` (Hz). `bias.vgs` and `bias.vds` each take `{start, stop, points}`. Defaults are VGS 0 to the signed cutoff voltage (5 curves), VDS 0 to ±10 V (101 points). `.ivTable({vgs, vds})` returns terminal VDS (V) versus signed ID (A); it never changes the selected RF Q point. All three currents ig/id/is enter the device.

`.qPoint`, `.bias`, `.smallSignal`, `.model`, `.dc`, active covariance and direct Taylor IM2/IM3 follow the nPort contracts. Supply-driven networks solve DC first and rebuild each placement from intrinsic VGS/VGD and source reference. NLEV=1 channel/flicker noise is an approximation with an ohmic-region limitation and no induced gate/gate shot noise; direct Taylor products omit quadratic remixing and large-signal behavior. See [JFET models](../semiconductors/jfetModels.md) for full defaults, provenance, equations and limits, and [common-source harness](../../examples/commonSource.html).

## MESFET transistors

`MESFET({model: myRecord})` accepts supplied Statz/MES1 records. Omitted values use [generic defaults](../semiconductors/customModels.md#mesfet), not the reference example or NE760 fit. Electrical temperature stays fixed at 300.15 K.

### `MESFET`

`MESFET({model: 'SPICE3_REFERENCE', qPoint: {vgs: -0.5, vds: 2}, temperature: global.Temp, fList: global.fList})` shows defaults. It returns G/D/S ports 1/2/3. The N-channel Statz/MES1 current and differential gate-capacitance law includes RD/RS and gate leakage. This published SPICE reference profile is **not a commercial part fit**. An additional `model: 'NE760'` selects Intusoft's published NEC commercial-family Statz card, with RD=5.45 ohms and RS=4.88 ohms. It is not manufacturer-certified or package-specific and supplies no lead L/C or measured noise fit. Verify model selection in older bundles; the presence of MESFET alone does not imply NE760 support.

`bias` and `ivTable()` use `vgs`/`vds` intervals; defaults are 0 to the record's VTO (−2 V reference, −1 V NE760) in 5 curves and 0 to 3 V in 101 points. Output is a header plus numeric V/A rows. Q point and curves are independent. Signed ig/id/is enter the device. Supply-driven networks solve bias before rebuilding RF, approximate classical noise and direct Taylor sources. Electrical scaling is fixed at 300.15 K; selected temperature affects thermal noise only. No P-channel, trapping, dispersion, self-heating or characterized package is supplied. See [MESFET model contract](../semiconductors/mesfetModels.md).

## HEMT/pHEMT transistors

`HEMT({model: myRecord})` accepts supplied Statz/Divekar records. Supply the [required core values](../semiconductors/customModels.md#hemt); optional values receive generic defaults. Raw packageParameters regenerate the existing die/SC-70 topology. Derived terminal/contact/L/C fields in a complete record must match; omit stale derived fields when editing raw values. This does not select arbitrary HEMT equations or package wiring.

### `HEMT`

`HEMT({model: 'ATF35143_DIE', qPoint: {vgs: -0.6, vds: 2}, temperature: global.Temp, fList: global.fList})` shows defaults. Ports are **1 gate, 2 drain, 3 source**, with all currents entering. This is a nominal-temperature die adaptation of the manufacturer's ATF-35143 Statz record at W=400 µm. It includes RG/RD/RS, die LG/LD/LS, CDS and empirical RC/CRF output conductance; the separate `model: 'ATF35143'` adds the complete p.16 SC-70 circuit, with both external source pins joined at port 3 and all three source bonds retained. ATF35143_DIE stays the default. Unknown built-in names, unsupported parameters and unknown options are rejected; new part names belong in supplied records.

`bias` and `ivTable()` accept the same vgs/vds intervals as JFETs: gate 0…−0.95 V, 5 curves; drain 0…3 V, 101 points. Tables contain numeric V/A rows after one header; curves do not change Q point or RF settings. The public metadata follows MESFET's signed-current and intrinsic-voltage conventions, adding rg. Distinct static Qgs/Qgd and manufacturer P/R/C correlated gate/drain noise are retained; this is not MES1's differential capacitance partition. Positive RF frequencies and a conducting Q point with positive intrinsic VDS are required; DC curves may include cutoff and zero drain voltage. Electrical parameters stay at 300.15 K; selected temperature scales noise only. Package nominal range is 0.1–6 GHz; independent SPICE checks do not establish a measured-device bandwidth/NF guarantee. No electrical temperature fit, trapping, self-heating or avalanche is implied. Direct weak Taylor products omit quadratic remixing and large-signal behavior.

Networks with V() solve bias through all three contact resistances before RF reconstruction. `network.operatingPoint` reports the solved state, and reused templates retain separate placement biases. Packaged contact metadata comes from a shared graph reduction (1.1/0.6/0.283333 ohms); network DC retains every branch. Against the published 2 V/15 mA table, S21 differs by up to about 2.1 dB/28° over 0.5–6 GHz; fixture source vias are excluded. See [HEMT contract](../semiconductors/hemtModels.md).

## MOSFET transistors

`NMOS({model: myRecord})` and `PMOS({model: myRecord})` accept supplied level-1 records. Omitted values use [generic MOS1 defaults](../semiconductors/customModels.md#nmos--pmos), including L/W=100 µm. Keep body at constructor options level; a supplied device record body field must agree. No registration/rebuild is needed; other MOS equations and arbitrary package L/C remain unsupported.

### `NMOS`

`NMOS({model: 'DMN55D0UT', body: 'source', qPoint: {vgs: 1.5, vds: 5, vbs: 0}, temperature: global.Temp, fList: global.fList})` shows defaults. It returns G/D/S ports 1/2/3, with body tied to **external source**. `body: 'external'` exposes port 4 body. RD/RS and intrinsic body bias remain in either form.

### `PMOS`

`PMOS()` defaults to `DMP58D0SV` (one channel of the dual part), VGS=−2.6 V, VDS=−5 V, VBS=0 V, otherwise the same API. These are Diodes silicon enhancement MOSFET records using level-1 Shichman–Hodges. Their fixed L=W=100 µm belongs to the discrete fit; no geometry scaling or general SPICE import is offered.

Only model/body/qPoint/bias/temperature/fList are accepted. `bias.vgs` and `bias.vds` take {start,stop,points}; default gate sweeps 0 to +2 V or −3.1 V, 5 curves, and drain sweeps 0 to ±5 V, 101 points. `bias.vbs` is a constant, default zero. `.ivTable({vgs,vds,vbs})` returns signed volts/amperes without moving RF bias. Source-tied bodies reject nonzero VBS. All public terminal currents enter the device; source-tied IS includes the body return. Independent-body IB is an additional terminal current; bodyCurrent reports the internal body current in either form.

Explicit supplies trigger DC-before-RF reconstruction per placement. An insulated floating gate gives DC_FLOATING_BIAS, rather than using qPoint as a source. The default body tie is RF/DC-equivalent to joining an external-body four-port's source and body. The commonSource board covers three-terminal divider/self-bias arrangements.

Noise is classical channel/contact thermal noise, without a measured fit (vendor KF=0); inversion charge is absent because the records omit TOX. Body junction and overlap charge remain. Direct Taylor IM omits remixing and large-signal effects. See [full equations, source provenance and limits](../semiconductors/mosfetModels.md) and [browser harness](../../examples/mosfetCommonSource.html).

## Diode

### `D`

The generic SPICE-style diode constructor supports **1N4148** and the Skyworks per-junction Schottky records **SMS7621/SMS7630**, plus the **SMV1231-079LF** varactor and archived **BZX384-B4V7** Zener. It returns a two-port series branch: **1 anode, 2 cathode**. Defaults are:

```js
// D: DC sweep and a separate fixed RF Q point
nP.D({
    model: '1N4148',
    bias: {
        vd: {
            start: 0,       // V
            stop: 0.8,      // V
            points: 201
        }
    },
    qPoint: {
        vd: 0.6            // V, anode minus cathode
    },
    temperature: nP.global.Temp, // K
    fList: nP.global.fList       // Hz; initially [2e9]
});
```

`ivTable()` returns `['vd (V)', 'id (A)']` followed by numeric rows. An optional `ivTable({vd: {start, stop, points}})` overrides the curve range without changing RF data. Partial nested options retain omitted defaults. Voltage is anode minus cathode; positive current flows from anode to cathode.

`.bias` and `.qPoint` contain the solved terminal voltage/current, internal junction voltage/current and temperature. `.smallSignal` reports junction conductance, terminal dynamic resistance, series/leakage resistance and junction/diffusion/total capacitance. `.model` identifies the selected card and provenance; `.dc.bias` holds the curve settings. S-parameters, noise covariance and weak nonlinear sources use the fixed Q point. With an explicit `V()` supply, `nodal()`/`cascade()` solve DC before RF composition and rebuild each diode placement independently. RF-only networks preserve the selected construction bias.

The default 1N4148 record uses the archived NXP SPICE card, including RS and its external leakage resistor, continuous junction charge and temperature scaling. It differs numerically from the older datasheet-fit `diode1N4148()`, which remains unchanged. The model does not include an explicit package L/C network, self-heating, large-signal transients or calibrated avalanche/excess noise. Intercepts use direct Taylor sources. See [diodeModels.md](../semiconductors/diodeModels.md).

`D({model: myRecord})` accepts supplied junction/Schottky/Zener/varactor records. A parameters object is required; [documented generic defaults](../semiconductors/customModels.md#d-junction-and-schottky-diodes) fill omissions. Optional record-level leakageResistance defaults to Infinity; schematicVariant: schottky selects the symbol. Source links are provenance only and never fetched. Nonempty package L/C arrays are rejected.

For Zener behavior, use `D({model: 'BZX384-B4V7', qPoint: {vd: -4.7}})` or a supplied record with `schematicVariant: 'zener'` and compatible BV/IBV/NBV parameters. Current is negative A-to-K in reverse breakdown; the canonical Zener symbol is selected. Defaults remain forward-biased, so explicitly choose negative VD or an external supply. The archived card has no calibrated avalanche excess noise, breakdown temperature coefficient or package L/C. See [Zener provenance and checks](../semiconductors/zenerModels.md).

For Schottky records, use `D({model: 'SMS7630', qPoint: {vd: 0.05}})` or `model: 'SMS7621'`. Defaults remain VD=0.6 V and the 0–0.8 V/201-point curve. The records select the hooked-cathode Schottky symbol; they include RS, no external leakage resistor, and no package L/C network. Temperature is kelvin; noise and weak IM follow the shared SPICE diode law, not a calibrated detector fit. See [Schottky model details](../semiconductors/schottkyModels.md).

`D({model: 'SMV1231-079LF', qPoint: {vd: -3}})` selects the sourced varactor and symbol. Hyperabrupt M values, including M=1, are supported. Optional model.packageParameters contains finite nonnegative seriesInductance (H) and parallelCapacitance (F), both default 0, with LS in series with [CP parallel to (RS + junction)]. RF/noise/IM share this package transfer; at DC LS shorts and CP opens. Arbitrary package arrays remain unsupported.

`d1.cvTable({vr: {start: 0, stop: 15, points: 31}})` returns a header plus numeric `[VR, CJ, CT]` rows in V/F/F. VR defaults to 0–10 V/201 points, must be nonnegative and increasing. CJ is depletion capacitance; CT is the zero-frequency port-admittance slope. In reverse blocking CT is effectively intrinsic-plus-diffusion capacitance plus CP. The sweep preserves fixed Q, RF data and I–V settings. smallSignal adds packageCapacitance, terminalCapacitance and seriesInductance; its existing totalCapacitance stays intrinsic. See [varactor models, package law and validation](../semiconductors/varactorModels.md).

`diode1N4148` takes one options object. Its scalar properties are JavaScript numbers; `ivPoints` is an integer. It also accepts `fList`, an array of frequencies in hertz, defaulting to `nP.global.fList`.

Both D() and diode1N4148() now participate in network DC solving. With an explicit V() supply, nodal()/cas()/cascade() solve before RF combination and expose network.operatingPoint. Diode component qPoint records contain vd, id, junctionVoltage, junctionCurrent, va, vk and temperature. Absolute va/vk may be null. RF/noise/nonlinearity rebuild independently per placement, leaving original objects and I–V settings unchanged. Standalone/RF-only devices retain their selected construction bias. See [diode network bias](../../examples/diodeBias.html) and [DC analysis](../analysis/dcAnalysis.md).

### `PIN`

Default: `nP.PIN({model:'CHARGE_STORAGE_REFERENCE',qPoint:{vd:.8}})`.
This generic reference implements five-section charge storage, automatic bias
state, two PN junctions, conductivity modulation, current-dependent lifetime,
SPICE depletion charge, coupled shot/flicker/thermal noise and cubic Volterra
IM including local quadratic feedback. It is not a fitted manufacturer part.
`region` is omitted or 'automatic'; temperature defaults to 298.15 K and uses
nominal PN scaling. Default I–V sweep −5 to 1.2 V, 201 points.
smallSignal reports conductance, bulkResistance, storedCharge,
carrierLifetime and junctionCapacitance. Complete supplied records use
modelType:'charge-storage' and require positive W/TAU/REPI/RLIM (SI).
No general network transient or harmonic-balance solver is added; cross-device
quadratic remixing remains outside the shared IM engine. See the full contract
below for parameter defaults, supported noise assumptions and independent tests.

The older named manufacturer equivalent remains available:

```js
nP.PIN({
    model: 'SMP1307-011LF', // or compatible supplied record
    region: 'forward',     // 'forward' or 'reverse'; selected before DC/RF
    qPoint: {vd: .8},      // V; reverse default is 0 V
    temperature: 300.15,   // K; must equal record.referenceTemperature
    fList: nP.global.fList // Hz
});
```

Floating two-port: 1 anode, 2 cathode. External V/R networks solve current
before per-placement RF rebuilding, within the selected region. This named model
band is 10 MHz–3 GHz, forward current 20 µA–100 mA. No automatic region
switching, temperature scaling, transient-storage or deterministic IM model.
Noise is an explicit RF-resistance thermal approximation. `ivTable()` returns
VD/ID in V/A; `.smallSignal` reports intrinsic RF R/C, residual RF resistance
and steady stored charge. Defaults: forward sweep VI–1.1 V, reverse −20–0 V,
201 points. Own pin-diode.svg symbol. [Parameters, equations and evidence](../semiconductors/pinModels.md).

### `NoiseDiode`

```js
nP.NoiseDiode({
    model: 'NC406_REFERENCE', // or a complete compatible record
    fList: nP.global.fList,   // Hz, within the fit interval
    temperature: 300         // K, must equal the record referenceTemperature
});
// returns a floating two-port: 1 anode, 2 cathode
```

Fixed 16.7 mA, 300 K, 2–40 GHz plot-derived avalanche/drift research reference.
`noiseTable({coldTemperature:290,referenceTemperature:290})` returns frequency,
ENR dB, available noise temperature K, available/delivered noise dBm/Hz and
one-port reflection magnitude. Cold temperature is an assumption, not a fitted
off state. RF and noise are implemented; DC I-V and deterministic IM are
explicitly unsupported. No external bias handoff or interpolation is supplied.
Custom records require core RF parameters and a spectral multiplier fit;
[parameters, equations, fit residuals and reference-plane limits](../semiconductors/noiseDiodeModels.md).
NoiseDiode has its own noise-diode.svg symbol and gallery entry, using the
same avalanche/Zener geometry without sharing the ordinary D model.

### `diode1N4148`

```js
// diode1N4148: diode 1N4148
nP.diode1N4148({
    is: 2.75e-11,              // A, saturation current
    n: 2,                     // dimensionless ideality factor
    rs: 0.568,                // Ω, series resistance
    cj0: 4e-12,               // F, zero-bias junction capacitance
    vj: 0.75,                 // V, junction potential
    m: 0.5,                   // dimensionless capacitance exponent
    tt: 4e-9,                // s, transit time
    leakageResistance: 4e9,  // Ω
    breakdownVoltage: 100,   // V
    breakdownCurrent: 100e-6, // A
    breakdownSoftness: 2,    // V
    biasVoltage: 0,          // V, applied DC bias
    temperatureK: nP.global.Temp, // K
    ivStart: -110,           // V, first displayed DC sweep point
    ivStop: 1,               // V, last displayed DC sweep point
    ivPoints: 401            // number of DC sweep points
});
// returns an nPort object
```

The returned diode is a two-port with RF S-parameters, noise covariance, weak-signal nonlinear sources, and a DC I–V table.

## Digital waveform functions

### `waveform`

```js
var g = nP.global;
g.tList = g.tGen(0, 255e-3 / 256, 256); // s; one period, no duplicate endpoint

var triangle = nP.waveform({
    shape: 'triangle', // default shape
    period: 1e-3,      // s; required
    riseFraction: 0.5, // 0 to 1; peak location within the period
    lowVolts: -1,      // V
    highVolts: 1,      // V
    time: g.tList      // s; defaults to the selected global.tList
});

var square = nP.waveform({
    shape: 'square', // 50% duty cycle by default
    period: 1e-3,   // s; required
    dutyCycle: 0.5, // fraction of each period at highVolts
    lowVolts: -1,   // V
    highVolts: 1,   // V
    time: g.tList   // s; defaults to the selected global.tList
});

var rectified = nP.waveform({
    shape: 'rectifiedSine', // full-wave rectification of an ideal sine
    period: 1e-3,          // s; original sine period
    lowVolts: 0,           // V; default minimum
    highVolts: 1,          // V; default maximum
    time: g.tList          // s; defaults to the selected global.tList
});

var custom = nP.waveform({
    shape: 'custom', // required when points are supplied
    period: 1e-3,
    points: [[0, -1], [0.3e-3, 1], [1e-3, -1]]
});
```

`waveform()` samples a periodic voltage on a uniformly spaced time list; it does not change `global.tList` or `global.fList`. A custom waveform requires both `shape: 'custom'` and `points`. It interpolates linearly between time-voltage pairs that start at 0 and end at the period, then repeats the pattern. A triangle with `riseFraction: 0.5` is symmetric; a square with `dutyCycle: 0.5` spends half the period at each level. Both have only odd harmonics when ideal and symmetric. Changing the rise fraction or duty cycle can introduce even harmonics. `rectifiedSine` uses `lowVolts + (highVolts - lowVolts) × |sin(2πt / period)|`; `period` is the original sine period, so the rectified output repeats every half period and has DC plus even multiples of the original frequency. It does not use `riseFraction` or `dutyCycle`. `waveform` returns an object with copied `time`, `samples`, `sampleRateHz`, and `period`. `out('waveform')` returns a chart-ready `Time (s)`/`Voltage (V)` table; `out('time')` and `out('samples')` return copies. Other selectors are `sample count`, `sample rate`, and `period`. For an FFT of one period, sample at times from 0 through `(N - 1) × period / N` so the endpoint is not repeated. This waveform is not an nPort, and `mod({input: ...})` currently accepts PN waveforms only.

### FFT output for sampled voltages

```js
var fft = nP.FFT(rectified.out('samples'));
var harmonics = fft.out('dBV'); // frequency and one-sided RMS voltage in dBV
```

`FFT()` uses the selected `global.tList` and fills `global.fList`. Its complex result has `.out('dBV')` for real voltage samples. The table has `Frequency (Hz)` and `Amplitude (dBV)` columns from DC through Nyquist. DC and the Nyquist bin use `|X[k]| / N` for RMS volts; other bins use `sqrt(2) |X[k]| / N`. dBV is `20 log10(Vrms / 1 V)`, clamped to −80 dBV by default so zero and numerical-noise bins remain chartable. Pass `{floorDbv: finiteNumber}` as a second argument to change the floor. The table can go directly to `nP.lineChart({inputTable: [harmonics], plotType: 'bar', barBaseline: -80})`.

### `PN`

```js
// PN: Pseudorandom Noise sequence driven by clock ticks
var g = nP.global();
g.tList = g.tGen(0, 126e-9, 127); // s; 127 clock ticks, 1 ns apart
g.fList = [];
var pn = nP.PN({
    stages: 7, // integer from 2 through 16; defaults to 7
    time: g.tList,
    seed: 0x7f,
    lowVolts: 0,
    highVolts: 1
});
var tx = nP.mod({input: pn});
// PN returns one bit per clock tick; mod samples the waveform for its FFT
```

`PN()` supports 2 through 16 stages, with a maximal-length period of `2 ** stages - 1` bits. Seven stages and the all-ones seed are defaults. Each entry in `time` clocks the shift register once, so a PN3 period needs 7 ticks and a PN7 period needs 127. `time` defaults to the selected context's `tList`; it must be uniformly spaced, increasing, and contain a whole number of periods. The time spacing determines bit rate. The PN period extends one clock interval beyond the last tick. `pn.out('bits')`, `pn.out('samples')`, and `pn.out('time')` return copies; each sample is the output voltage at a clock tick. `pn.out('waveform')` returns a chart-ready table in nanoseconds and volts. Other selectors are `bit count`, `sample count`, `bit rate`, `clock rate`, and `sample rate`. The PN object is a digital waveform, not an nPort; pass it to `mod({input: pn})` before constructing frequency-dependent components. `mod()` creates eight FFT samples per bit by default, or uses its optional `samplesPerBit` setting.

For PN3, use `var clockTimes = g.tGen(0, 6e-9, 7)` and `var pn = nP.PN({stages: 3, time: clockTimes})`. Before `nP.mod({input: pn})`, set `g.tList = g.tGen(0, 55 / 8e9, 56)` for its 56 waveform samples. The shorter direct form is `nP.mod({mode: 'PN3'})`; direct modes run from `PN2` through `PN16` and also require the complete sample grid.

### `mod`

```js
// mod: Modulator; baseband or real cosine carrier
var g = nP.global;
g.tList = g.tGen(0, 1015 / 8e9, 1016); // PN7: 127 bits × 8 samples
g.fList = [];
var tx = nP.mod({
    mode: 'PN7',      // 'PN2' through 'PN16', 'ASCII', or 'bits'; defaults to 'PN7'
    carrierHz: 0,    // Hz; zero for baseband, positive below sample Nyquist
    bitRate: 1e9,    // bits per second
    samplesPerBit: 8,// positive integer
    lowVolts: 0,     // voltage for bit 0
    highVolts: 1     // voltage for bit 1
});
// returns a signal description with an out() method, not an nPort object
```

`mod()` accepts no arguments for its mode defaults but requires a selected `tList`. For sampled modes, it needs one uniformly spaced time per final waveform sample and checks that the spacing matches its sample rate. For ASCII, supply `message`; for a custom bit sequence, use `mode: 'bits'` and `bits`. To transform a waveform from `PN()`, use `{input: pn}` with an optional `samplesPerBit`; the clock spacing determines bit rate, while the selected `tList` describes the expanded waveform samples. With no `fftList`, it sets the selected context's `fList`. At `carrierHz: 0`, the PN, ASCII, and raw-bit modes produce a baseband spectrum. At a positive carrier below sample Nyquist, these modes multiply the sampled voltage by a cosine before its FFT. Other digital modes below use their own symbol mappings. `tx.out('settings')` reports the selected mode, carrier, sample rate, sample and frequency counts, and applicable mode settings. `tx.out('waveform')` returns the sampled transmit voltage in a chart-ready table. `tx.out('frequency table')` returns `[['Bin', 'Frequency (Hz)'], ...]`, with one row per FFT frequency, including DC. Check `tx.out('frequency count')` before constructing components or running `nodal()` on a large grid. A carrier at or above Nyquist raises `RangeError`.

The optional `fftList` property is an array of frequencies in hertz. `mod()` replaces its contents with the computed FFT frequencies while preserving the array itself. Without `fftList`, `mod()` replaces the selected context's `fList` with its computed frequencies. To build a circuit, create its context, set its `fList` to an empty array, call `mod()`, and then construct the components with their usual defaults:

```js
var g = nP.global();
g.tList = g.tGen(0, 1015 / 8e9, 1016);
g.fList = [];
var tx = nP.mod({mode: 'PN7', carrierHz: 0});
var stage = nP.Attn(3);
var chain = nP.cascade(stage, {signal: tx});
```

For another independent circuit, call `var h = nP.global()` and repeat the workflow with `h.fList`. Call `nP.global(g)` to select the first circuit again when constructing more components for it. The existing `nP.global.fList = ...` form continues to work for a single circuit. `mod()` sets the selected context's `fList` when `fftList` is omitted.

For sampled bit modes, `mod()` uses an FFT and produces a plain signal description with `fList`, complex `spectrum`, `bits`, `sampleCount`, `sampleRateHz`, `samplesPerBit`, and `referenceImpedanceOhms`. In ASCII mode, each character is encoded as eight bits, most-significant bit first. In bits mode, supply `bits: '0101'` or an array of zeros and ones. The sequence is treated as one repeating period. Construct components after `mod()` so their frequency rows match. Pass the source as the final connection argument: `nP.nodal([stage, 1, 2], ['out', 1, 2], {signal: tx, inputPort: 1})` or `nP.cascade(stage, {signal: tx, inputPort: 1})`. Input port 1 is the default. `nP.global.twoTone` must be unset.

```js
tx.out('mode');            // 'PN2' through 'PN16', 'ASCII', or 'bits'
tx.out('bit count');       // bits in one repeated sequence
tx.out('sample count');    // time samples in one repeated sequence
tx.out('frequency count'); // FFT frequencies, including DC
tx.out('frequencies');     // copy of the frequency array in Hz
tx.out('spectrum');        // copy of the complex FFT values
```

VNA mode uses the selected `tList` to set a uniform low-pass frequency grid. It needs at least four times, a power-of-two count, and a zero first time. It fills `fList` from DC through Nyquist with `N/2 + 1` points. The complex reference is 1 V at every bin except Nyquist, which is zero so the inverse transform remains real. This is a synthetic impulse response, not a simultaneous multitone transmission or a physical pulse generator. VNA mode has no bits, carrier, or `samplesPerBit`.

```js
// mod: VNA-style swept-frequency reference
var g = nP.global();
g.tList = g.tGen(0, 4095 / 250e6, 4096); // s; 250 MHz sample grid
g.fList = [];
var tx = nP.mod({
    mode: 'VNA', // frequency-independent unit reference bins
    fftList: g.fList // optional; fills this list in place
});
// returns a signal description with 2,049 frequencies
```

When `fftList` is omitted, VNA mode replaces the selected context's `fList`. `tx.out('waveform')` shows the synthetic input impulse in nanoseconds; `tx.out('settings')` reports the sample rate, bin spacing, and maximum frequency. After attaching the source to a circuit, `nP.demod(circuit, {noise: false}).out('waveform')` gives the synthetic output impulse without any receiver code changes. A step response, windowing, and arbitrary pulse weighting are not yet provided.

For the 68-character ASCII message in `examples/timeDomain.html`, `tx.out('frequency count')` returns `2177`. Unknown selectors raise `RangeError`.

For explicit on-off keying or two-level amplitude-shift keying, set `mode` to `'OOK'` or `'ASK'`. Both require a positive `carrierHz` below the sample Nyquist frequency. `dataMode` chooses the bit source and defaults to `'PN7'`; `message` infers `'ASCII'`, and `bits` infers `'bits'` when `dataMode` is omitted. A `PN()` waveform can instead be passed as `input`, with its bits mapped to the selected voltage levels.

```js
// mod: On-Off Keying
var ook = nP.mod({
    mode: 'OOK',
    carrierHz: 200e6, // Hz; required and positive
    dataMode: 'PN7',   // 'PN2' through 'PN16', 'ASCII', or 'bits'; default 'PN7'
    lowVolts: 0,       // bit 0; must be zero
    highVolts: 1       // bit 1; positive peak V
});
// returns a sampled signal description, not an nPort object
```

```js
// mod: two-level Amplitude Shift Keying
var ask = nP.mod({
    mode: 'ASK',
    carrierHz: 200e6, // Hz; required and positive
    dataMode: 'PN7',   // 'PN2' through 'PN16', 'ASCII', or 'bits'; default 'PN7'
    lowVolts: 0.5,     // bit 0; positive peak V, default 0.5
    highVolts: 1       // bit 1; greater than lowVolts, default 1
});
// returns a sampled signal description, not an nPort object
```

All other sampled-waveform options, including `bitRate`, `samplesPerBit`, `seed`, `message`, `bits`, `input`, and `fftList`, retain their existing meanings. `tx.out('mode')` returns `'OOK'` or `'ASK'`, and `tx.out('settings').dataMode` reports the bit source. The completed nPort carries both through `nodal()` and `cascade()`. `demod(chain).out('mode')` and `.out('data mode')` report them after coherent detection; `out('bits')`, `out('ASCII text')`, and `bitErrorRate()` still work.

For single-tone analog AM, `mod()` uses three complex peak-voltage phasors rather than sampled bits or an FFT. The carrier and tone frequencies are required; the modulation index defaults to 0.5 and the carrier peak voltage to 1 V. The modulation index must be between 0 and 1, and the carrier must exceed the tone frequency.

```js
// mod: single-tone analog amplitude modulation
var tx = nP.mod({
    mode: 'AM',
    carrierHz: 200e6,        // Hz; required
    toneHz: 300,             // Hz; required
    modulationIndex: 0.5,    // 0 through 1; default 0.5
    carrierAmplitudeVolts: 1 // peak V; default 1
});
// returns a three-tone signal description, not an nPort object
```

`tx.fList` and the selected context's `fList` contain `[carrierHz - toneHz, carrierHz, carrierHz + toneHz]`. The input peak-voltage phasors are `[mA/2, A, mA/2]`, where `m` is the modulation index and `A` is the carrier peak voltage. `tx.out('settings')`, `out('tones')`, `out('frequencies')`, `out('frequency count')`, `out('frequency table')`, and `out('spectrum')` are available. As in digital mode, `fftList` can receive the frequencies in place instead of replacing the selected context's `fList`; the property name reflects the existing API, although AM performs no FFT. Construct components after `mod()` and attach `{signal: tx}` to the final `nodal()` or `cascade()` call.

Single-tone analog FM uses the same sparse-frequency nPort path. `beta` is the modulation index, so the unfiltered peak frequency deviation is `beta * toneHz`. `mod()` calculates the signed sideband coefficients of `exp(i * beta * sin(2π * toneHz * t))` with an FFT of the **modulation phase**, not of the RF waveform. It retains sidebands from order `-N` through `+N` until omitted spectral power is below `sidebandPowerTolerance`, which defaults to `1e-6`. This makes the number of S-parameter rows depend on `beta`.

```js
// mod: single-tone analog Frequency Modulation
var tx = nP.mod({
    mode: 'FM',
    carrierHz: 200e6,          // Hz; required and positive
    toneHz: 300,               // Hz; required and positive
    beta: 5,                   // required; nonnegative modulation index
    carrierAmplitudeVolts: 1,  // peak V; default 1
    sidebandPowerTolerance: 1e-6 // omitted power fraction; default 1e-6
});
// returns a sparse multi-tone signal description, not an nPort object
```

`tx.out('settings')` reports `sidebandOrder`, `frequencyCount`, and `frequencyDeviationHz`. `tx.out('tones')` reports every input tone's frequency, peak voltage, and phase. Other selectors are `frequencies`, `frequency count`, `frequency table`, and `spectrum`. `fftList` can receive the generated frequencies in place; although that option retains its name for consistency, FM does not create a full RF FFT grid. A lower sideband at or below 0 Hz is rejected.

Single-tone PM uses the same sparse sideband path, but `beta` means peak phase deviation in radians: the source phase is `beta * cos(2π * toneHz * t)`. Its first sidebands are approximately `beta / 2` of the carrier when beta is small. The sideband count grows with beta, and the input's peak instantaneous frequency deviation is `beta * toneHz`.

```js
// mod: single-tone analog Phase Modulation
var tx = nP.mod({
    mode: 'PM',
    carrierHz: 200e6,             // Hz; required and positive
    toneHz: 300,                  // Hz; required and positive
    beta: 0.1,                   // required; nonnegative peak phase radians
    carrierAmplitudeVolts: 1,   // peak V; default 1
    sidebandPowerTolerance: 1e-6 // omitted power fraction; default 1e-6
});
// returns a sparse multi-tone signal description, not an nPort object
```

PM supports the same transmitter `.out()` selectors as FM; `out('settings')` also reports `peakPhaseRadians`. The optional `fftList` receives the generated frequencies in place. Construct components after `mod()`, then attach `{signal: tx}` to the final `nodal()` or `cascade()` call.

Binary FSK uses the sampled digital path and accepts the same PN, ASCII, raw bits, or PN clock input choices as OOK and ASK. A zero bit selects `carrierHz - frequencyDeviationHz`; a one bit selects `carrierHz + frequencyDeviationHz`. The generated cosine phase is continuous across bit boundaries.

```js
// mod: binary Frequency Shift Keying
var tx = nP.mod({
    mode: 'FSK',
    carrierHz: 200e6,           // Hz; required and positive
    bitRate: 10e6,              // bits/s; default 1e9
    samplesPerBit: 64,          // integer; default 8
    message: 'Hi',              // ASCII data; PN7 is the default data mode
    frequencyDeviationHz: 5e6, // positive; default bitRate / 2
    carrierAmplitudeVolts: 1    // peak V; default 1
});
// returns a sampled digital signal description, not an nPort object
```

The lower tone must remain positive, and the upper tone must be below the sample Nyquist frequency. `tx.out('settings')` adds `lowFrequencyHz`, `highFrequencyHz`, `frequencyDeviationHz`, and `carrierAmplitudeVolts`. Use `dataMode: 'bits'` with `bits`, or `dataMode: 'PN7'`; an `input` from `PN()` is also accepted. `fftList` can receive the FFT grid in place.

Binary PSK uses a single positive carrier frequency. A 0 has 180° phase and a 1 has 0° phase, both at the same peak amplitude. It accepts the same PN, ASCII, raw bits, or PN clock input choices as FSK. The carrier must be below the sample Nyquist frequency.

```js
// mod: binary Phase Shift Keying
var tx = nP.mod({
    mode: 'PSK',
    carrierHz: 200e6,          // Hz; required and positive
    bitRate: 10e6,             // bits/s; default 1e9
    samplesPerBit: 64,         // integer; default 8
    message: 'Hi',             // ASCII data; PN7 is the default data mode
    carrierAmplitudeVolts: 1   // peak V; default 1
});
// returns a sampled digital signal description, not an nPort object
```

`tx.out('settings')` reports `phaseZeroDeg: 180`, `phaseOneDeg: 0`, `carrierAmplitudeVolts`, and the sampled frequency count. `dataMode`, `bits`, `input`, and `fftList` follow the FSK input conventions.

Set `encoding: 'Manchester'` for bi-phase PSK. The default is `'NRZ'`, the existing whole-bit phase mapping. Manchester sends 0° then 180° for a 1, and 180° then 0° for a 0. The two halves have equal duration, so every bit has a mid-bit phase reversal. In an aligned FFT analysis, their equal and opposite carrier contributions cancel even for repeated identical bits.

```js
// mod: Manchester-coded binary Phase Shift Keying
var tx = nP.mod({
    mode: 'PSK',
    encoding: 'Manchester',    // NRZ by default
    carrierHz: 200e6,         // Hz; required and positive
    bitRate: 10e6,            // bits/s; default 1e9
    samplesPerBit: 64,        // even integer; default 8
    message: 'Hi',            // ASCII data; PN7 is the default data mode
    carrierAmplitudeVolts: 1  // peak V; default 1
});
// returns a sampled digital signal description, not an nPort object
```

`tx.out('settings').encoding` reports the selected encoding. `tx.out('frequencies')` and `tx.out('spectrum')` expose the generated FFT bins. Manchester requires an even `samplesPerBit` of at least two. The encoding is retained on the nPort when the signal passes through `nodal()` or `cascade()`.

Additional implemented `mod({...})` modes follow the same frequency-first workflow. Each example below is a separate call in its own circuit context:

```js
// mod: Differential Phase Shift Keying
var dpsk = nP.mod({mode: 'DPSK', carrierHz: 200e6,
    bitRate: 10e6, samplesPerBit: 64, message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Quadrature Phase Shift Keying
var qpsk = nP.mod({mode: 'QPSK', carrierHz: 200e6,
    symbolRate: 5e6, samplesPerBit: 64, message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Quadrature Amplitude Modulation
var qam = nP.mod({mode: 'QAM', order: 16, carrierHz: 200e6,
    symbolRate: 2.5e6, samplesPerBit: 64, message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Minimum Shift Keying
var msk = nP.mod({mode: 'MSK', carrierHz: 200e6,
    bitRate: 10e6, samplesPerBit: 64, message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Gaussian Minimum Shift Keying
var gmsk = nP.mod({mode: 'GMSK', carrierHz: 200e6,
    bitRate: 10e6, samplesPerBit: 64, bt: 0.3, message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Orthogonal Frequency Division Multiplexing
var ofdm = nP.mod({mode: 'OFDM', carrierHz: 200e6,
    subcarrierCount: 64, fftSize: 256, symbolRate: 5e6,
    subcarrierMode: 'QPSK', message: 'Hi'});
// returns a sampled signal description, not an nPort object
```

```js
// mod: Single Sideband
var ssb = nP.mod({mode: 'SSB', sideband: 'USB',
    carrierHz: 200e6, toneHz: 300, toneAmplitudeVolts: 1});
// returns a one-tone signal description, not an nPort object
```

```js
// mod: Double Sideband Suppressed Carrier
var dsb = nP.mod({mode: 'DSB-SC', carrierHz: 200e6,
    toneHz: 300, toneAmplitudeVolts: 1});
// returns a two-tone signal description, not an nPort object
```

`carrierAmplitudeVolts` defaults to 1 V peak for the new sampled RF modes. DPSK includes one known reference bit interval. QAM defaults to order 16 and includes one known reference symbol; supported square orders are 4, 16, 64, and 256. QPSK and QAM accept `symbolRate`, which determines `bitRate`; if both are supplied, they must agree. MSK uses deviation `bitRate / 4`; GMSK defaults to `bt: 0.3`. OFDM defaults to 64 data subcarriers, `fftSize: 256`, `symbolRate: 5e6`, and QPSK on each subcarrier. Its `subcarrierMode` may be `'QAM'` with a supported square `order`. The carrier must align to the subcarrier spacing, and all occupied tones must lie between DC and Nyquist. SSB defaults to the upper sideband; SSB and DSB-SC default to `toneAmplitudeVolts: 1` and use no FFT. See [modDemod.md](../signals/modDemod.md) for frequency-row counts and receiver assumptions.

### `demod`

```js
// demod: Demodulator; baseband or coherent cosine carrier
var rx = nP.demod(chain, {noise: true}); // noise defaults to true
var bits = rx.out('bits');
var directRx = nP.demod(tx);             // direct connection; no nPort needed
// returns a receiver result with an out() method
```

`demod()` accepts receiver options such as `outputPort`, `inputPort`, `noise`, `thresholdVolts`, and `referenceTemperature`. Pass either a completed nPort carrying a signal or the result of `mod()` directly. The direct form uses an internal ideal matched connection with the transmitter's frequency grid and reference impedance; it does not depend on the currently selected global circuit. It draws matched-source thermal noise by default in either form; `{noise: false}` disables the random noise realization. For a positive carrier, it reconstructs the received passband waveform, correlates each bit interval with a cosine at the transmitted carrier frequency and zero phase, then decides bits from the recovered levels. `out('carrier waveform')` and `out('carrier spectrum')` expose the received passband data; `out('waveform')` and `out('spectrum')` expose the recovered bit levels. This path assumes the carrier phase and bit timing are known; it does not recover either from the signal.

`demod()` needs only the completed nPort because its `.signal` contains the complex output waves. It draws a new random noise spectrum from the nPort's calculated source, termination, and component noise on each call, then uses `invFFT()` to reconstruct received samples. The output port can be any valid port of that nPort. `inputPort` defaults to 1, and the noise calculation uses the same matched 290 K source and termination conditions as `out('noiseFloor')` unless measurement options specify otherwise. Set `noise: false` to recover the deterministic waveform. With a VNA-mode source, `out('waveform')` is the synthetic impulse response; bit and text outputs do not apply.

For an AM signal, `demod()` instead uses the three propagated output phasors. It reports `out('envelope')` as a time-and-voltage table over one modulation period, `out('phase')` as a time-and-phase-deviation table in degrees relative to the output carrier, and `out('amToPmDeg')` as the largest absolute phase deviation on that table. The default table has 1,001 points; `{points: 201}` selects another count. `out('tones')` returns frequency, output peak voltage, phase, and power for the selected output port. AM demodulation is deterministic; `{noise: true}` is rejected because random AM receiver noise has not been implemented. The AM signal metadata is retained when the nPort is reused in `nodal()` or `cascade()`.

For FM, `demod()` sums the propagated sideband phasors into a complex envelope. `out('envelope')` gives its magnitude, `out('phase')` its wrapped phase deviation from the first time point, and `out('frequency deviation')` the instantaneous frequency offset in hertz, calculated from the complex envelope derivative. `out('peak frequency deviation Hz')` is the largest absolute value in that table. `out('tones')` and `out('frequencies')` inspect the propagated spectrum. The default table has 1,001 points over one modulation period; `{points: 201}` changes it. This FM path is deterministic, and `{noise: true}` is rejected.

For PM, `demod()` uses the same phasor sum. `out('phase')` returns an unwrapped degree-valued phase trace centered on its period mean; `out('peak phase deviation radians')` gives its largest absolute swing. `out('envelope')`, `out('frequency deviation')`, `out('peak frequency deviation Hz')`, `out('tones')`, and `out('frequencies')` are also available. `{points: 201}` changes the trace length; high beta requires enough points to unwrap phase. Random receiver noise is not yet included.

For FSK, `demod()` reconstructs the passband waveform, compares in-phase and quadrature energy at the two known tones over each bit interval, and chooses the stronger tone. It uses known bit timing but does not need a carrier phase reference. `out('bits')` and `out('ASCII text')` return decisions; `out('tone energies')` gives one row per bit; `out('tone frequencies Hz')` returns the two tones. `out('waveform')`, `out('spectrum')`, and `out('frequencies')` expose the received passband data. Receiver noise is on by default and can be disabled with `{noise: false}`.

For PSK with default NRZ encoding, `demod()` correlates each bit interval with a zero-phase carrier and decides 1 for a positive result and 0 for a negative result. With Manchester encoding, the receiver reverses its reference for the second half-bit before making the same decision. The default decision threshold is zero volts. `out('encoding')` reports `'NRZ'` or `'Manchester'`; `out('bits')`, `out('ASCII text')`, `out('waveform')`, and `out('carrier waveform')` use the ordinary sampled digital receiver API. Both are coherent detection: bit timing and carrier phase must already be known. There is no carrier phase recovery. Noise is on by default and can be disabled with `{noise: false}`.

`DPSK` decodes phase changes relative to its known first symbol. `QPSK` decodes the signs of coherent I/Q symbol averages. `QAM` divides received symbols by its known reference to correct one gain and phase before choosing the nearest Gray-coded point. `MSK` and `GMSK` use the phase slope near bit centers. `OFDM` uses a carrier pilot in each block and decodes QPSK or square QAM on its active subcarriers. These digital receivers offer `out('bits')`, `out('ASCII text')`, `out('symbols')`, `out('waveform')`, and `out('carrier waveform')`. Their noise is on by default. Carrier and timing recovery and per-subcarrier OFDM equalization are not implemented.

For single-tone `SSB` or `DSB-SC`, `demod()` coherently reconstructs the baseband tone from one or two propagated phasors. Its selectors are `waveform`, `envelope`, `tones`, and `frequencies`; `noise: true` is not supported.

```js
var rx = nP.demod(chain, {outputPort: 2}); // output port 2 is the default
rx.out('bit count');       // received bit count, when bit timing is available
rx.out('bits');            // decoded array of 0 and 1 decisions
rx.out('sample count');    // received time samples
rx.out('frequency count'); // frequency bins, including DC
rx.out('frequencies');     // copy of the frequency array in Hz
rx.out('spectrum');        // copy of the complex received voltage FFT bins
rx.out('waveform');        // chart-ready Time (ns), Output (V) table
rx.out('ASCII text');      // decoded JavaScript string
```

The spectrum, waveform, bits, and text use the same received noise realization. Unknown selectors raise `RangeError`. If combined signals have no common bit timing, `out('bit count')`, `out('bits')`, and `out('ASCII text')` are unavailable. For ASCII reception, `demod()` samples the center of each bit and estimates the centers of two voltage clusters to choose a decision threshold. Set `thresholdVolts` for a known level. The bit count must form complete bytes; a received byte above seven-bit ASCII becomes `�`. It does not recover a clock or correct errors. Use `referenceTemperature` to change modeled source and unused-port termination noise temperature.

### `bitErrorRate`

```js
// bitErrorRate: compare known transmitted bits with independent receiver decisions
var ber = nP.bitErrorRate(tx, chain, {receptions: 100});
// returns a number: bit errors divided by total received bits
```

The helper calls `demod(chain)` once per reception and compares `out('bits')` with the known `tx.bits`. The receiver itself does not need the transmitter. `receptions` defaults to 100 and must be a positive integer. Receiver options such as `outputPort`, `thresholdVolts`, and `referenceTemperature` can be passed in the same options object. At one percent BER, a 544-bit message produces only about five errors on average, so repeated receptions give a steadier estimate.

## The `nPort` object

Every electrical constructor above returns an `nPort` object. `nP.nodal()`, `nP.cascade()`, and the instance method `.cas()` also return one. The base `nPort` constructor is internal; browser users create n-ports through the public component and combining functions.

### Data carried by an n-port

```js
// nPort: common data carried by every electrical component
var stage = nP.Attn();

var sRows = stage.spars;       // same rows returned by stage.getspars()
var settings = stage.global;   // same object returned by stage.getglobal()
var noiseRows = stage.noise;   // frequency-aligned noise covariance rows
var signal = stage.signal;     // deterministic waveform, when present
```

Each `spars` row starts with frequency in hertz, followed by a complete **row-major** S matrix of `nP.complex()` values. For a two-port, one row has this shape:

```js
// nPort.spars: one frequency and a row-major two-port S matrix
var sRow = [
    frequency, // Hz
    s11,       // row 1, column 1
    s12,       // row 1, column 2
    s21,       // row 2, column 1
    s22        // row 2, column 2
];
```

Each `noise` row has the same frequency and a full complex covariance matrix. A two-port row has this shape:

```js
// nPort.noise: intrinsic two-port noise covariance at one frequency
var noiseRow = {
    frequency: frequency,
    C: [
        [c11, c12],
        [c21, c22]
    ]
};
```

For an *n*-port, each S row contains `1 + n²` entries and each `C` has *n* rows and *n* columns. `C` describes the component's own outgoing noise waves in W/Hz; source and termination noise are added during an NF or noise-floor measurement. Passive parts without an explicit noise model derive thermal covariance from their S matrix and construction temperature when `.noise` is first read. Active parts such as `Amp()` and biased `diode1N4148()` provide their own covariance. The `.global` field is a snapshot of the settings used to build the nPort; changing `nP.global.fList` later does not change existing S rows or metadata. Some constructors also attach model-specific metadata such as `.microstrip`, `.diode`, or `.physicalModel`.

When a digital transmitter is connected, `.signal` contains `sampleCount`, `sampleRateHz`, `samplesPerBit`, `referenceImpedanceOhms`, and `rows`. Each row has the same frequency as its S row and a `waves` array of one complex outgoing wave per port. `nodal()`, `cascade()`, and `.cas()` propagate these wave vectors and retain them on the resulting nPort. The sources must have matching sample grids and reference impedances. `demod()` reads this data without referring back to the transmitter.

For analog AM, FM, or PM, `.signal` retains the mode, carrier and tone frequencies, and frequency-aligned wave rows. FM and PM also retain `beta` and `sidebandOrder`. `chain.out('signal2V', 'signal2Deg', 'signal2dBm')` returns the actual output signal at port 2 for each retained tone. Replace `2` with another output port number for a multiport. The voltage is peak voltage, the phase is in degrees, and the power assumes the nPort's reference impedance. These selectors require an AM, FM, or PM signal; `s21dB` remains the circuit transfer gain rather than the driven signal level.

### Reading and setting S and global data

```js
// nPort: S-parameter and analysis-setting accessors
var sRows = stage.getspars();    // returns stage.spars
var settings = stage.getglobal(); // returns stage.global

stage.setspars(
    replacementRows // frequency-aligned rows of complex S values
);

stage.setglobal(
    nP.global // active analysis settings
);
```

`setspars()` and `setglobal()` are mainly for constructor authors. They store the supplied data; they do **not** recalculate a component from new settings. `setglobal()` captures the current temperature for passive noise fallback and the display frequencies when two-tone analysis is configured. If `.noise` has already been set, `setspars()` checks its frequency and port dimensions against the replacement rows. Direct changes to `.spars` or `.noise` can break that alignment, so reconstruct a component when its physical inputs change. Assigning `.noise` requires rows shaped like the covariance example above.

### Combining two-ports with `.cas()`

```js
// nPort.cas: cascade this two-port with another two-port
var amp = nP.Amp();
var attenuator = nP.Attn();
var chain = amp.cas(
    attenuator // another two-port nPort
);
```

`cas()` returns a **new** two-port. It combines the S matrices, noise covariance, deterministic signal waves when present, and known internal intermodulation sources without changing either input object. Both inputs must have matching frequency rows and the same positive, finite captured `Ro`. `nP.cascade(amp, attenuator)` performs the same two-port operation and checks all stages before any partial composition; `nP.nodal()` handles arbitrary multiport connections. All three reject incompatible contexts before automatic DC bias solving or RF analysis, without interpolation or renormalization. `nodal()` rejects dangling labels and duplicate output labels. A label that occurs on three or more terminals or external ports forms an ideal junction internally for electrical analysis. Explicit junction constructors remain available for schematic placement.

Here, `stage` is the single attenuator used in the earlier data examples. `chain` is the amplifier followed by the attenuator. The `.out()` calls below measure `chain`; the noise options example changes its measurement conditions.

### Extracting results with `.out()`

The final options object supports a common `units` map on measurement tables:
`network.out('s21dB',{units:{frequency:'GHz'}})`,
`source.out('waveform',{units:{time:'us',voltage:'mV'}})`,
`network.out('ic',{component:q1,units:{current:'mA'}})` and
`curves.out('ic',{units:{current:'mA'}})`. Existing calls and selector suffixes
remain compatible; explicit units override a suffix for the same quantity.
FFT supports axis units and calibrated voltage through its `dBV` selector;
raw coefficients are not implicitly volts. Typed output headings state the
chosen units. All selected columns of a requested quantity are converted.
Unknown, incompatible and unused requests reject. Scalars, raw vectors, bits,
settings and older `noiseOut`/`outTable` do not accept this map.

Original unit-selected tables tell charts to use their current numeric units,
without another default metricPrefix division. Omit metricPrefix or use `none`;
another explicit prefix rejects. Plot inputs must share horizontal units.
Copies/JSON/worker transport lose the private metadata: always use
`metricPrefix:'none'` there. See [the complete output-unit contract](../analysis/outputUnits.md)
and the [public unit reference](../../docs/guide/output-units.md).

Device-curve arrays returned by `ivTable()` and `cvTable()` also provide a
non-enumerable `.out()` reader while preserving their original SI array data.
For example, assign `var curves = q1.ivTable();`, then
`var current = curves.out('icmA');`. FET/diode curves use `id`, common-collector
BJT uses outward `ie`, and C–V selects `cj`/`ct`, for example
`capacitance.out('cjpF', 'ctpF')`. All existing bias-step columns and signs remain.
Optional first selector controls the existing voltage axis units, such as
`curves.out('vcemV', 'icuA')`; it is not a new sweep. Current units are
A/mA/uA/nA/pA, voltage V/mV/uV and capacitance F/mF/uF/nF/pF/fF. Base units apply
without suffixes. At least one dependent measurement is required. A final
`{label:'Q1'}` names one trace with units or prefixes multiple quantity/bias
headings. Each call returns a fresh table from captured samples, independent of
edits to the mutable raw array. JSON/structured clones retain only the plain
data. See [device-curve output](../analysis/deviceCurveOutput.md).

```js
// S-parameter result
var sParameters = chain.out('s21dB');

// Noise results: output port 2, input port 1
var noiseResults = chain.out('NF21dB', 'noiseFloor');
```

For intermodulation, construct a chain with two-tone settings and an output intercept:

```js
var intermodContext = nP.global();
intermodContext.fList = [1e9];
intermodContext.twoTone = {spacingHz: 1e6, p1dBm: -30, p2dBm: -25};

var intermodAmp = nP.Amp({gainDb: 20, oip3dBm: 30});
var intermodChain = nP.cascade(intermodAmp, nP.Attn(3));
var intermodResults = intermodChain.out('OIP3lower21dBm');
```

`out()` returns a chart-ready numeric table: `['Freq', ...selectors]` followed by one row per frequency selected when the nPort was constructed. The port digits are **output row, input column**; `NF31dB` means output port 3 from input port 1. Supported selector families are:

- `s21dB`, `s21mag`, `s21ang`, `s21Re`, `s21Im`: S-parameter magnitude in dB, linear magnitude, phase in degrees, real part, or imaginary part.

Noise selectors:

- `c22`, `c12Re`, `c12Im`, `c12mag`, `c12dB`: intrinsic noise covariance entries; `c22` means the real part.
- `NF21` or `NF21dB`: linear noise factor or noise figure in dB.
- `noiseFloor` or `noiseFloor31dBmHz`: output noise density in dBm/Hz; `noiseFloor` means port 2 from port 1.

Intermodulation selectors:

- `IM2sum21dBm`, `IM2diff21dBm`, `IM3lower21dBm`, `IM3upper21dBm`: two-tone product power.
- `H2f121dBm`, `H2f221dBm`: second-harmonic power for the first or second tone.
- Matching `OIP...dBm` and `OIP2f...dBm` forms: extrapolated output intercepts.

The S and covariance selectors shown here use single-digit port numbers. NF, noise-floor, IM, harmonic, and OIP selectors also accept parenthesized ports for larger n-ports, for example `NF(10,1)dB`. Intermodulation selectors require a two-tone setup.

The final options object also accepts a nonempty string `label`:

```js
var gain = chain.out('s21dB', {label: 'Amplifier gain (dB)'});
var response = chain.out('s11dB', 's21dB', {label: 'Amplifier'});
```

One selector uses the label as its heading. Multiple selectors use
`Amplifier: s11dB`, `Amplifier: s21dB`, etc. The frequency heading remains
`Freq`; numeric rows, selected frequencies and units remain unchanged.
Labels do not infer or append units; include units in a single custom heading
when needed. Without `label`, headings remain the selector strings. Empty or
nonstring labels reject. Labels coexist with noise and `twoTone` options.
At least one measurement selector is required, even with a final options object.
An empty call reports an error suggesting `s21dB`; it no longer returns a
frequency-only table. Read `spars` frequency entries or the captured frequency
settings when frequencies alone are needed. Existing explicit selectors keep
their headings and numeric results. DC and rectification output also require
explicit selectors.

The same final options object sets the noise measurement conditions:

```js
// nPort.out: specify source and termination conditions
var measured = chain.out(
    'NF21dB',
    'noiseFloor',
    {
        source: {
            reflection: nP.complex(0, 0) // source Γ; number or complex
        },
        terminations: {
            2: {
                reflection: 0, // output-load Γ; number or complex
                temperature: 0 // K
            }
        },
        referenceTemperature: 290 // K
    }
);
```

By default, the source and all terminations are matched. The source and unused-port terminations are at 290 K; the selected output termination is at 0 K. `noiseFloor` is a 1 Hz output noise density. For intermodulation, the final options object can also contain `twoTone` to override the object's configured two-tone settings for that call.

### Weak-signal RF-to-DC analysis

`{analysis: {detection: {frequencyHz, inputPowerDbm, inputPort: 1,
outputNodes: [positive, negative], outputPath: ''}}}`. The detection request
solves RF-off DC, junction RF voltages and a second-order DC correction on the
retained network. It supports named/supplied `D()` records; other nonlinear
families reject. Source power is available dBm into matched RF ports at captured
Ro; explicit DC loads/returns are required. The frequency must already exist.
`inputPowerDbm:-Infinity` means RF off. Outputs are signed `baselineVoltage`,
`deltaVoltage`, `voltage` and `sensitivityVoltsPerWatt` (null at RF off), plus
immutable operating-point/source/increment records. Nested outputPath uses DC
placement IDs. Excessive junction RF voltage or DC shift rejects. No attached
mod()/signal, compression, charging transient or detector-noise analysis.
`inputPowerDbm` also accepts a nonempty dBm list or `{start,stop,points}` for a
linear endpoint-inclusive sweep (distinct finite endpoints, integer count >=2;
either direction). Sweeps solve RF-off bias once and return immutable
`inputPowerDbm` and `results` arrays; each entry has the scalar result fields.
Use `network.out(...selectors, {label})` for scalar and sweep results, returning a
fresh table with input dBm followed by selected measurements. Select
`baselineVoltage`, `deltaVoltage`, `detectedVoltage` in V, any of these with
`mV`/`uV` suffixes, or `sensitivityVoltsPerWatt` in V/W. The optional label names
a trace; multiple selectors prefix their measurement names. Use
`metricPrefix:'none'` for charts/tables. RF-off values remain inspectable as
scalar data; `.out()` requires finite powers/results. Every sweep point must
pass the weak-signal checks or the whole call rejects.
At least one measurement selector is required; `.out()` or a label-only call
reports an error suggesting `deltaVoltageuV`. Use `.out('deltaVoltage')` to
request the former default explicitly.
See [rectification](../analysis/rectification.md) for the complete contract and
[the browser example](../../examples/schottkyDetector.html).

### Older output methods

```js
// nPort.noiseOut and nPort.outTable: older output methods
var covarianceTable = stage.noiseOut(
    'c11', // real part of C11
    'c12'  // real part of C12
);

var sTable = stage.outTable(
    's11dB', // S11 in dB
    's21dB'  // S21 in dB
);
```

Both methods still exist. `noiseOut()` extracts covariance entries only; `outTable()` extracts S-parameter values only. Use `.out()` for new code because it accepts both kinds plus NF, noise floor, and intermodulation results in one table. Unlike `.out()`, the older methods walk every internal frequency row, including two-tone product rows.

## Math constructors and array helpers

These are all six public exports from `src/np-math`. The returned complex and matrix objects also have the methods listed below. **None of the six functions has a default argument.** The numbers below are example inputs, not defaults.

### `complex`

```js
// complex: complex
var z = nP.complex(
    3, // real: number
    4  // imaginary: number
);
// returns a complex object with numeric .x and .y fields
```

### `matrix`

```js
// matrix: matrix
var A = nP.matrix(
    [                // mat: two-dimensional array
        [1, 0],      // row 1; entries may be numbers or nP.complex() values
        [0, 1]       // row 2
    ]
);
// returns a matrix object with its entries in .m
// The input array is held by reference; use nP.dup() first for a separate array.
```

### `dim`

```js
// dim: dimension
var cells = nP.dim(
    2, // rows: nonnegative integer
    3, // cols: nonnegative integer
    0  // initial: value placed in every cell; any type
);
// returns a two-dimensional JavaScript array
// If initial is an object, each cell initially refers to that same object.
```

### `dup`

```js
// dup: duplicate
var copiedCells = nP.dup(
    cells // copied: nonempty two-dimensional array
);
// returns a new outer array and new row arrays
// Entries are copied by reference, so contained objects are shared.
```

### `FFT`

```js
// FFT: fast Fourier transform
var g = nP.global;
g.tList = g.tGen(0, 3e-3, 4);
g.fList = [];
var spectrum = nP.FFT(
    [1, 0, 0, 0] // samples: one finite number or nP.complex() per tList entry
);
// returns an array of nP.complex() values, in FFT-bin order
var frequencyTable = spectrum.out('magnitude'); // frequency and raw magnitude
```

`FFT()` requires at least two samples and a uniformly spaced selected `tList` of the same length. It accepts arbitrary lengths, including 1,016 samples for one oversampled PN7 period. It uses the forward sign convention `exp(-i 2πkn/N)` and does not divide by `N`. It fills the selected context's `fList` with one signed frequency per output bin. At sample rate `Fs`, bin `k` is at `k * Fs / N` through Nyquist; higher bins represent negative frequencies at `(k - N) * Fs / N`. The returned complex array also has `.out('magnitude')`, `.out('real')`, and `.out('imaginary')`; its table covers nonnegative frequencies through Nyquist. `.out()` defaults to raw magnitude and snapshots the frequency grid. For real voltage samples, `.out('dBV')` gives a one-sided RMS voltage spectrum with header `Amplitude (dBV)`. DC and Nyquist use `|X[k]| / N`; other bins use `sqrt(2) |X[k]| / N`. The default floor is −80 dBV; pass `{floorDbv: finiteNumber}` as a second argument to change it. Complex-valued input does not support this one-sided dBV output.

### `invFFT`

```js
// invFFT: inverse fast Fourier transform
var samples = nP.invFFT(
    spectrum // nonempty array of numbers or nP.complex() values
);
// returns an array of nP.complex() time samples
var timeTable = samples.out('real'); // time and real sample value
```

`invFFT()` uses `exp(+i 2πkn/N)` and divides by `N`, so `invFFT(FFT(samples))` recovers the original samples to floating-point precision. Real inputs may return tiny imaginary roundoff values. The returned complex array has `.out('real')`, `.out('imaginary')`, and `.out('magnitude')`; its table covers every time sample. `.out()` defaults to real. The table uses the time grid captured by its FFT input, or the selected `global.tList` when given a plain spectrum array.

### Complex object methods

The following methods are available on every value returned by `nP.complex()`. Arithmetic leaves `z` unchanged and returns a new complex object. Angle is in degrees.

```js
var z = nP.complex(3, 4);
var other = nP.complex(2, -1);

z.getR();          // returns the real part as a number
z.getI();          // returns the imaginary part as a number

z.add(other);      // returns a new complex sum
z.sub(other);      // returns a new complex difference
z.mul(other);      // returns a new complex product
z.div(other);      // returns a new complex quotient
z.inv();           // returns a new complex reciprocal
z.neg();           // returns a new complex value with both signs reversed
z.copy();          // returns a new complex object with the same value

z.mag();           // returns magnitude as a number
z.ang();           // returns angle in degrees as a number
z.mag10dB();       // returns 10 * log10(magnitude) as a number
z.mag20dB();       // returns 20 * log10(magnitude) as a number
z.sinhCplx();      // returns a new complex hyperbolic sine
z.coshCplx();      // returns a new complex hyperbolic cosine

z.set(3, 4);       // changes z.x and z.y; returns z
z.setR(3);         // changes z.x; returns z
z.setI(4);         // changes z.y; returns z
```

### Matrix object methods

Use the plain methods with numeric entries and the `Cplx` methods with `nP.complex()` entries. Matrix arithmetic, copying, transposition, inversion, and solving return new matrix objects. `set()` changes the receiver.

```js
var A = nP.matrix([[2, 1], [1, 2]]);
var B = nP.matrix([[1, 0], [0, 1]]);

A.add(B);          // returns a new matrix with elementwise sums
A.sub(B);          // returns a new matrix with elementwise differences
A.mul(B);          // returns a new matrix product
A.transpose();     // returns a new matrix with rows and columns exchanged
A.invert();        // returns a new inverse matrix; A is unchanged
A.copyMatrix();    // returns a new matrix with copied row arrays
A.dimension(2, 3, 0); // returns a new 2-by-3 matrix filled with zeros
A.set([[3, 0], [0, 3]]); // changes A.m; returns A
```

`copyMatrix()` and `transpose()` copy or rearrange array entries by reference. Complex values in those results can still refer to the same objects as in the input.

```js
var c = nP.complex;
var Ac = nP.matrix([[c(2, 0), c(1, 1)], [c(1, -1), c(2, 0)]]);
var Bc = nP.matrix([[c(1, 0), c(0, 0)], [c(0, 0), c(1, 0)]]);

Ac.addCplx(Bc);        // returns a new matrix with complex sums
Ac.subCplx(Bc);        // returns a new matrix with complex differences
Ac.mulCplx(Bc);        // returns a new complex matrix product
Ac.transposeCplx();   // returns a new conjugate-transpose matrix
Ac.invertCplx();      // returns a new complex inverse; Ac is unchanged
```

The solve methods take an **augmented matrix**: coefficient columns followed by one right-hand-side column. Their result is a new one-column matrix of solutions. The input matrix is unchanged.

```js
var realSystem = nP.matrix([[2, 1, 5], [1, -1, 1]]);
realSystem.solveGaussFB(); // returns [[2], [1]] as a matrix

var c = nP.complex;
var complexSystem = nP.matrix([
    [c(2, 0), c(1, 0), c(5, 0)],
    [c(1, 0), c(-1, 0), c(1, 0)]
]);
complexSystem.solveGaussFBCplx(); // returns a complex one-column matrix
```

## Low-pass filter helpers

Four helpers are exported: `chebyLPNsec()` chooses the section count, `chebyLPgk()` calculates normalized prototype values, `chebyLPLCs()` scales them to component values, and `lpfGen()` builds the two-port filter. The first three return numbers or arrays; `lpfGen()` returns an nPort that can be used in NF and IP analysis.

The Chebyshev helpers require finite positive frequencies, ripple, rejection
and impedance, a positive integer section count, and finite positive prototype
entries. Rejection frequency must exceed pass frequency and rejection dB must
exceed ripple dB. Prototype arrays need source/load entries and at least one
reactive value. Unrepresentable calculated results reject; caller arrays remain
unchanged. `lpfGen` retains its existing positive-value validation.

### `chebyLPNsec`

```js
// chebyLPNsec: Chebyshev Low Pass Number of sections
var sections = nP.chebyLPNsec(
    0.2, // passFreq: frequency, same units as rejFreq
    1.5, // rejFreq: rejection frequency
    0.1, // ripple: passband ripple, dB
    30   // rejection: stopband rejection, dB
);
```

Returns the calculated integer section count.

### `chebyLPgk`

```js
// chebyLPgk: Chebyshev Low Pass g k
var g = nP.chebyLPgk(
    3,   // n: number of sections, integer
    0.1  // ripple: passband ripple, dB
);
```

Returns an array of normalized Chebyshev `g` values.

### `chebyLPLCs`

```js
// chebyLPLCs: Chebyshev Low Pass Inductors Capacitors
var parts = nP.chebyLPLCs(
    [
        1,                  // cheby[0]: source g value
        1.0315851425078764,// cheby[1]
        1.1474003299537219,// cheby[2]
        1.0315851425078761,// cheby[3]
        1                   // cheby[4]: load g value
    ],
    0.2e9, // maxPassFrequency: Hz
    50     // zo: Ω
);
```

Returns the source and load resistances plus alternating capacitor and inductor values. The array shown is the default `cheby` argument.

### `lpfGen`

```js
// lpfGen: low pass filter Generator
nP.lpfGen([
    50,                       // filt[0]: source resistance, Ω
    1.641818746502858e-11,  // filt[1]: shunt capacitance, F
    4.565360855435164e-8,  // filt[2]: series inductance, H
    1.6418187465028578e-11, // filt[3]: shunt capacitance, F
    50                        // filt[4]: load resistance, Ω
]);
// returns an nPort object
```

These are the defaults when `filt` is omitted. `lpfGen()` copies the supplied
array and preserves it, including when frozen. Supply at least three finite
positive numbers: source resistance, alternating shunt C/series L values
starting with C, and load resistance. Invalid shapes or values throw a
descriptive error before component construction; invalid entries identify the
array index and electrical role. Endpoint resistances are design information,
not physical terminations. An optional second argument `{fList: frequencies}`
selects the component grid.

The ideal lossless ladder adds no noise or intermodulation products, while
preserving propagation of noise and products generated elsewhere. Its retained
DC model opens shunt capacitors and shorts series inductors. Repeated calls
with the same values produce the same filter without altering caller data.

## Network composition

These functions create n-port objects from existing n-port objects. They have no default arguments. They preserve internal DC models and placement identity alongside RF data; DC analysis reuses these connections without requiring another netlist.

### `cascade`

```js
// cascade: cascade
nP.cascade(
    firstTwoPort, // n-port object
    secondTwoPort // n-port object; more may follow
);
// returns an nPort object
```

### `nodal`

```js
// nodal: nodal
nP.nodal(
    [component, 1, 2], // component plus one node label per port
    ['out', 1, 2]       // required external-port labels
);
// returns an nPort object
```

After `['out', ...]`, a row such as `[36, 21, 'cross']` tells the schematic
renderer that wire 36 passes under wire 21. Place crossover rows before
alignment rows and network options. The renderer requires exactly one existing
intersection between the two wires. The row adds no electrical connection.

`nodal()` also accepts component groups, mixed with ordinary connection rows. Groups are flattened once before the existing electrical calculation and retained as occurrence metadata for schematics:

```js
// Grouped nodal: repeated groups and component reuse
nP.global.fList = [2e9];
var r1 = nP.R(75);
var r2 = nP.R(50);
var network = nP.nodal(
    {series: [
        [r1, 1, 2],
        [r2, 2, 3]
    ]},
    {series: [
        [r1, 3, 4]
    ]},
    ['out', 1, 4]
);
nP.schematic(network);
```

The result is one nPort with the same S-parameters, noise and signal calculations as the equivalent flat rows. Each group records its name and occurrence indices. A group may contain both components and child groups. Keep one `out` and all drawing operations at the top level. Each component enters analysis once. Groups are listed parent first. A child records its immediate parent's zero-based index in `parent`. Parent membership includes descendants. Use unique group names for operations. Layout applies child operations before transforming the parent. Repeated names use separate objects. Keep one output row outside the groups. Group names do not select layouts. Routes can cross group boundaries.

`nP.lineChart()`, `nP.lineTable()`, and `nP.smithChart()` are display functions, not electrical n-port constructors.

**Keep this catalog current:** Add each new public n-port, math, or prototype constructor here when its source export is added, and update its block whenever an argument or default changes.
