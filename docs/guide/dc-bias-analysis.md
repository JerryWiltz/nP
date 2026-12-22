<!-- Modified: 2026-12-19 -->
# DC bias analysis

DC analysis determines voltages and currents from the circuit's sources, components and connections. nP retains that information when you use `nodal()`, `.cas()` or `cascade()`, so DC and RF share one network description.

The current standalone bundle supports linear DC networks and bias solving for the implemented BJT, JFET, MOSFET, MESFET, HEMT and diode families. An installed npm or Obsidian build can have different capabilities; use the APIs supported by the supplied bundle.

## What changes at DC

| Element or connection | DC interpretation |
| --- | --- |
| Ideal resistor | Retains its resistance. |
| External ideal capacitor | Open circuit. |
| External ideal inductor | Short circuit. |
| `V(voltage)` | Constrains terminal 1 minus terminal 2 to the supplied voltage. |
| `paV(voltage)` | Holds both through terminals at the supplied voltage relative to ground. |
| `Ground()` | Sets the connected node to zero volts. |
| `Short()` | Terminates a port with an ideal short to the reference. |
| `Load()` | Supplies its captured reference resistance to ground. |
| External measurement ports and `Ro` | Add no DC sources or load resistors. |

These DC rules do not replace the components' frequency-dependent RF behavior. A bypass capacitor is open for bias calculations and retains its impedance for RF. Numeric node 0 is an ordinary connection label; use an explicit ground reference.

## Solve a resistor circuit

Here a 1 V supply drives a 100 Ω resistor to ground. Node 2 joins the source, resistor, and measurement port. The expected DC current is **10 mA**.

```js
var g = nP.global();
g.Ro = 50;
g.fList = [1e6];

var v1 = nP.V(1);
var r1 = nP.R(100);
var ground1 = nP.Ground();

var network = nP.nodal(
    [v1, 2, 4],
    [ground1, 4],
    [r1, 2, 5],
    [ground1, 5],
    ['out', 2],
    {analysis: {dc: true}}
);

var results = network.out('resistorOhms', 'v12', 'i1mA', {component: r1, label: 'R1'});
nP.schematic(network);
nP.lineTable({inputTable: [results], metricPrefix: 'none'});
```

Use `network.out('resistorOhms', 'v12', 'i1mA')` for all `nP.R()` placements.

The positive current enters the resistor's first terminal. The measurement port introduces no extra 50 Ω DC load.

## Apply DC at an external port

Hold a port at a signed voltage relative to ground with
`{analysis: {dc: {port: 1, voltage: 75}}}`. Port numbers start at 1 and
follow `['out', ...]` in `nodal()`. The same option works on the external
ports of a completed `cascade()`. The DC drive leaves the RF connections as
drawn and sets the bias for supported nonlinear devices.

```js
nP.global.fList = [1e9];
var r1 = nP.R(75);
var ground = nP.Ground();
var network = nP.nodal(
    [r1, 1, 2],
    [ground, 2],
    ['out', 1],
    {analysis: {dc: {port: 1, voltage: 75}}}
);
var current = network.out('i1', {component: r1});
nP.lineTable({inputTable: [current], metricPrefix: 'none'});
```

The DC current entering the resistor is **1 A**. Ground supplies the
return path.

## Solve a closed circuit with no external ports

End the nodal rows with `['out']` when all connections are internal.

```js
nP.global.fList = [1e9];
var v1 = nP.V(75);
var r1 = nP.R(75);
var loop = nP.nodal([v1, 1, 2], [r1, 1, 2], ['out'], {analysis: {dc: true}});
var current = loop.out('i1', {component: r1});
nP.lineTable({inputTable: [current], metricPrefix: 'none'});
```

The source fixes the voltage difference across the resistor at 75 V, so
**1 A** enters its first terminal. Absolute node voltages float until the
circuit has a ground reference. `nP.schematic(loop)` draws the internal
connections. `nP.cascade(loop, options)` also accepts the closed circuit as
its sole stage.

## Read the operating point

The DC operating-point record includes these fields.

| Returned field | Value |
| --- | --- |
| `converged` | Whether the solve converged. |
| `method` | Linear or nonlinear solve. |
| `nodes` | Node voltages. |
| `ports` | External port measurements. |
| `components` | Component placement paths, terminal voltages in V, and currents entering the terminals in A. The arrays follow the constructor’s terminal order. |
| `diagnostics` | Solver diagnostics. |

The example selects the original `r1` component, so reordering its netlist row does not change which resistor is measured. Placement paths distinguish repeated uses of the same component object and nested networks. For a reused template, select its path through `{component: 'p4'}`. Floating absolute voltages or undetermined currents remain `null` in raw data and display as `undetermined` in output tables.

Use `network.out(...selectors, options)` for explicit or automatic DC analysis.
Device selectors read solved fields, for example
`network.out('vgs', 'vds', 'idmA', {component: q1, label: 'Q1'})`.
Terminal `v1` is absolute voltage; `v12` means terminal 1 minus terminal 2;
`i1` enters terminal 1. BJT named `ie` retains its outward convention.
Voltage/current suffixes V/mV/uV and A/mA/uA select units inside the library.
Charge-storage PIN also provides `bulkResistance` in ohms.

Use `network.out('voltage', {node: 'rail'})` for an absolute node observation or
`network.out('voltagemV', {nodes: ['detector', 'reference']})` for a difference.
An optional node `path` selects a nested namespace. Differences can be determined
even when both absolute voltages float. Numeric and string node IDs remain distinct.
Selectors are required; missing measurements and ambiguous component reuse report errors.

Each call returns a fresh table with a text Component/Node column, suitable for
`lineTable()` using `metricPrefix:'none'`. Reading or changing that table does
not alter the solved result. JSON/structured clones preserve data without `.out()`.

## Set transistor bias before RF analysis

A supported network containing an explicit `V()` supply and nonlinear devices automatically solves DC before combining RF. For NPN/PNP, the solver estimates the bias, refines it with the nonlinear model, then rebuilds each placed transistor's RF, noise and weak nonlinear data at the solved point.

Read `network.operatingPoint` for that result. The original transistor object retains its construction state; the solved operating point belongs to its placement in the network. Networks using a prescribed transistor Q point without an explicit DC supply retain that fixed-Q RF workflow.

The [Gummel–Poon Tech Note](./tech-notes-npn-constructor.md#let-an-external-network-determine-the-bias) contains a complete divider-biased amplifier example. It shows the coupling capacitors, emitter bypass, voltage source and retained resistor paths in one `nodal()` description.

## Supply behavior and supported models

```js
nP.paV(
    voltage = 1,
    options
)
```

**Returns** an nPort for a grounded supply with two through ports.
Cascade it directly with a shunt resistor to bias their common node.

```js
nP.global.fList = [1e9];
var supply = nP.paV(75);
var load = nP.paR(75);
var network = nP.cascade(supply, load, {analysis: {dc: true}});
var result = network.out('v1', 'i1', {component: load, label: 'R1'});
nP.schematic(network);
nP.lineTable({inputTable: [result], metricPrefix: 'none'});
```

The resistor draws **1 A**. At positive RF frequencies the supply branch
is open and the stage transmits through. At 0 Hz the incremental model
shorts both ports to ground. The supply itself contributes zero noise.

`V()` is a floating two-terminal nPort, with positive terminal 1 relative to terminal 2. Its positive-frequency RF branch is open. Its 0 Hz incremental S-parameters describe a through connection; they do not encode the DC voltage constraint. Ground and bypass connections remain explicit.

Constructors retain DC model information, but some physical or fitted RF models require additional DC information before solving. Unsupported models and inconsistent constraints report an error; do not silently replace them with an open, short or assumed transistor bias. Supported diode network adapters use their existing current laws; I–V curve methods remain separate analyses. The dedicated NoiseDiode fit has no DC I–V law and still requires a physical bias model.

See [Connecting nPorts](./connecting-nports.md) for wiring rules, [Transistors and Diodes](./diodes-and-active-components.md) for device options, and the [DC model and solver details](https://github.com/JerryWiltz/nP/blob/master/developmentDocs/analysis/dcAnalysis.md) for model coverage and convergence diagnostics.
