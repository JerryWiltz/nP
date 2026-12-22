<!-- Modified: 2026-12-21 -->
# Connecting nPorts

Constructors such as `nP.R()`, `nP.L()`, and `nP.Tee()` return [nPort objects](./nport-object.md). Connect those objects to make a larger circuit, then call `.out()` on the result. Set the [analysis frequencies](./global-settings.md#frequency-list) before creating the components.

For the signatures, connection rules, and analysis options for both functions, see [Networks and analyses](./reference/networks.md).

## Choose a connection method

| Method | Use it for |
| --- | --- |
| `nP.nodal(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`...connections,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options`<br>`)` | Circuit wiring, shunt branches, junctions, and multiport networks. Supply the optional options object last. |
| `nP.cascade(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`first,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`second,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`...moreStages`<br>`)` | A chain of two-port stages in signal-flow order, with an optional final one-port termination. |
| `first.cas(second)` | Cascading exactly two two-port nPorts; returns a new nPort and can be chained. |

Each method returns an nPort with the combined S-parameters. The result also carries the combined noise and any compatible attached signal or known intermodulation sources. See [Noise](./noise.md) and [Intermodulation](./intermodulation.md) for those measurements.

## Component groups for schematics {#shape-groups-for-schematics}

When a network will be drawn, you can group related connection rows under a name. The final result is still one nodal nPort:

```js
// Two groups, one nodal analysis
nP.global.fList = [2e9];
var r1 = nP.R(75);
var r2 = nP.R(50);
var c1 = nP.C(1e-12);
var network = nP.nodal(
  {series: [
    [r1, 1, 2],
    [r2, 2, 3]
  ]},
  {series: [
    [c1, 3, 4],
    [r1, 4, 5]
  ]},
  ['out', 1, 5]
);
nP.schematic(network);
```

Group names organize the code. Node numbers determine connectivity. Repeated names use separate objects. A component can be reused across groups because each row records its own occurrence. The existing flat syntax remains supported, and both forms use the same electrical matrices. Put network options last, after any drawing rows. Pass display settings separately to `nP.schematic()`.

### Nested groups

You can turn a pair of resistors within a larger section, then mirror the whole section. Keep the output row outside the groups. Each resistor enters the electrical calculation once.

```js
nP.global.fList = [2e9];
var r = nP.R(75);
var network = nP.nodal(
    {section: [
        {pair: [
            ['R1', r, 1, 2],
            ['R2', r, 2, 3]
        ]},
        ['R3', r, 3, 4]
    ]},
    ['R4', r, 4, 5],
    ['out', 1, 5],
    ['pair', 'R1.1', 'R2.2', 45, 'rotate'],
    ['section', 'horizontal', 'mirror']
);
var result = nP.schematic(network);
```

See the [same drawing in paths](./reference/schematics.md#nested-groups) and [Schematics](./schematics.md) for automatic layout, routes and alignments.

## Wire components with `nodal()`

Give each component one connection label for **each of its ports**, in that component's port order. The final `['out', ...]` entry lists the labels to expose as ports on the resulting circuit.

Use `['R1', r1, 1, 2]` to give a row an explicit schematic designator.
`R1` names that occurrence. The renderer reads the resistance from `r1`.
Named and unnamed rows can be mixed, including within component groups. Use a
unique designator starting with a letter or underscore, followed by letters,
digits, underscores, or hyphens. `out` is reserved for the external-port row.

A route sentence follows the node labels. Here `R1.2 right L1.1` draws the wire on node 2 from R1 to L1.
Alignment rows such as `['R1', 'L1', 'alignY']` follow the `out` row and
precede any analysis options. The [schematic guide](./schematics.md#put-directions-and-alignments-in-a-nodal-network)
shows a complete example.

```js
nP.global.fList = nP.global.fGen(100e6, 2e9, 51);

var r1 = nP.R(25);
var l1 = nP.L(2e-9);

var circuit = nP.nodal(
    ['R1', r1, 1, 2, 'R1.2 right L1.1'],
    ['L1', l1, 2, 3],
    ['out', 1, 3]
);

var response = circuit.out('s11dB', 's21dB');
nP.schematic(circuit);
nP.lineChart({inputTable: [response], title: 'Series R-L response'});
```

Here, label `2` joins port 2 of `r1` to port 1 of `l1`. Labels `1` and `3` become the circuit's external ports 1 and 2. The labels are identifiers, not voltages; their numeric size has no electrical meaning.

**Use the same label wherever terminals share a node.** Two occurrences make a direct connection. With three or more, `nodal()` creates the ideal junction internally. An `out` entry on the node counts as a branch. When updating a circuit that uses a `Tee()` solely to join wires, remove its row and give every connection that met at the tee the same node label. Keep explicit tee components where the circuit calls for a splitter, combiner, or modeled junction. For control over where the dots appear in the schematic, use [junction route sentences](./schematic-sentences.md#junction-routes).

`nodal()` checks the labels before automatic DC bias solving or RF analysis. Each label needs at least two occurrences, and each output label can appear only once in the `out` row.

## Add a shunt branch

Use the same node label on the main path and on the shunt component. Connect the far end of the shunt component to `nP.Ground()`.

```js
nP.global.fList = nP.global.fGen(100e6, 2e9, 51);

var ground = nP.Ground();
var r1 = nP.R(25);
var c1 = nP.C(3.17e-12);

var lowPass = nP.nodal(
    [r1, 1, 2],
    [c1, 2, 5],
    [ground, 5],
    ['out', 1, 2]
);

var response = lowPass.out('s11dB', 's21dB');
nP.lineChart({inputTable: [response], title: 'RC low-pass'});
```

Node `2` joins the resistor, capacitor and output port. Node `5` connects the capacitor to ground.

## Set the resulting port order

The order of labels after `'out'` becomes the port order of the returned nPort. For example:

```js
nP.global.fList = nP.global.fGen(1e9, 3e9, 21);

var tee = nP.Tee();
var branch1 = nP.Tlin(50, 0.0254);
var branch2 = nP.Tlin(50, 0.0254);

var divider = nP.nodal(
    [tee, 1, 2, 3],
    [branch1, 2, 4],
    [branch2, 3, 5],
    ['out', 1, 4, 5]
);
```

The result is a three-port: label `1` is port 1, label `4` is port 2, and label `5` is port 3. `divider.out('s21dB', 's31dB')` reports transmission from input port 1 to each output branch. For coupled lines such as `Tclin()` and `mclin()`, supply connection labels in their published port order: 1 at upper left, then 2, 3, and 4 clockwise.

## Cascade two-port stages

`nP.cascade()` connects two-port nPorts from left to right. The output of one stage feeds the input of the next.

```js
nP.global.fList = nP.global.fGen(1e9, 5e9, 21);

var line1 = nP.Tlin(50, 0.0127);
var line2 = nP.Tlin(60, 0.0254);

var chain = nP.cascade(line1, line2);
var response = chain.out('s11dB', 's21dB');
```

For two stages, `line1.cas(line2)` produces the same connection. `cas()` returns a new nPort, so `line1.cas(line2).cas(line3)` is also possible. Use `nodal()` when the circuit has a shunt branch or more than two external ports.

### End a cascade with a one-port

A final one-port terminates the chain and leaves Port 1 exposed. Use
`Short()`, `Open()`, `Load()`, or a custom one-port. The termination
participates in S11 and in DC analysis.

```js
nP.global.fList = [1e9];
var r1 = nP.R(75);
var short = nP.Short();
var network = nP.cascade(r1, short, {analysis: {dc: {port: 1, voltage: 75}}});
var current = network.out('i1', {component: r1});
nP.schematic(network);
```

This draws a 75 Ω resistor followed by the short. The DC current entering
the resistor at Port 1 is **1 A**.

Name an RF trace directly in `.out()`:

```js
var transmission = chain.out('s21dB', {label: 'Transmission (dB)'});
nP.lineChart({inputTable: [transmission]});
```

One selector uses that label as its column heading and chart trace name.
For multiple selectors, `{label: 'Chain'}` produces headings such as
`Chain: s11dB` and `Chain: s21dB`. The label must be a nonempty string;
numeric values, frequencies and units stay unchanged. Without a label,
headings remain the selector names. Include units in a custom single-trace
label when needed; the library does not append them.

## Reuse a completed circuit

A network returned by `nodal()` or `cascade()` is itself an nPort. You can connect it as a building block in another network. Give it one label per exposed port, in the order chosen by its original `out` entry.

```js
nP.global.fList = nP.global.fGen(100e6, 2e9, 51);

var r1 = nP.R(25);
var l1 = nP.L(2e-9);
var stage = nP.nodal(
    [r1, 1, 2],
    [l1, 2, 3],
    ['out', 1, 3]
);

var attenuator = nP.Attn(3);
var complete = nP.cascade(stage, attenuator);
```

![R-L stage followed by an attenuator](/schematics/stage-and-attenuator.svg)

## Keep analysis settings aligned

Components in the same connection must have the **same frequency rows in the same order** and the **same positive, finite reference impedance `Ro`**. `nodal()`, `cascade()` and `.cas()` reject mismatches before automatic DC bias solving or RF analysis; they do not interpolate or renormalize. `cascade()` validates all stages before combining any of them. Independent construction contexts are compatible when their captured frequencies and `Ro` agree. Set two-tone analysis before constructing all stages if the network needs intermodulation products.

For a sampled digital source or `VNA-time`, select a valid `nP.global.tList` before `nP.mod()`; sampled modes need one time per generated waveform sample. The analog modes also currently require a valid time list, although they construct sparse tone frequencies. `VNA-frequency` uses `fList` and requires no `tList`. Create the source before its frequency-dependent components, then attach `{signal: tx}` as the final argument to `nodal()` or `cascade()`. The [Tutorial](./tutorial.md#send-a-digital-signal-through-a-circuit) shows the sampled-signal sequence.

## RF-induced DC output

The `analysis.dc` request reports the RF-off operating point. Current standalone networks also
accept `analysis.detection` with frequency, power and output nodes
for weak single-CW detection with D() devices. It independently establishes
RF-off bias, including passive zero-bias networks, and solves a second-order
DC increment with the actual loads and shared bias network.
For a power sweep, supply `inputPowerDbm: {start: -90, stop: -60, points: 7}`
or a power array. `network.out('deltaVoltageuV')` provides an input-dBm
and DC-microvolts table directly, without a user-written loop or conversion.
See [weak-signal power detection](./rf-constructors.md#weak-signal-power-detection) for its matched-port convention,
result fields, validation and limits. It does not add a nonlinear transient or
harmonic-balance solver.
