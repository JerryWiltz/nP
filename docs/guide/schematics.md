<!-- Modified: 2026-12-21 -->
# Schematics

**Signature**

```js
nP.schematic(
    input,
    options
)
```

Choose the input that matches what you have.

| Starting point | What to pass to `nP.schematic()` |
| --- | --- |
| A sketch for an article or note | A [drawing object](#draw-from-a-schematic-description) with `paths` |
| A circuit you want to analyze | The network returned by `nP.nodal()` |
| A chain of stages | The result of `nP.cascade()` or `.cas()` |
| A single component | The component itself |
| A transmitter, circuit and receiver | An object containing those three parts |

Call `nP.schematic()` with no arguments to see a sample drawing. Each call adds a drawing to the page or the REPL Output pane. Put all display settings in one optional second argument, as in `nP.schematic(network, { showBox: true, boxClearance: 80 })`.

Browse drawings by circuit family in the [Schematic gallery](./schematic-gallery.md).

For the drawing grammar, accepted options, and return fields, see the [Schematics API Reference](./reference/schematics.md).

A named nodal row such as `['R17', r1, 2, 3]` keeps the designator `R17`
in every layout. The resistor value still comes from `r1`. The renderer
assigns designators to unnamed rows in netlist order, skipping names already
supplied by named rows. Drawing descriptions use the designators in their
`paths` entries.

## Put directions and alignments in a nodal network

Add each from-to route sentence as a string after the component's node
numbers. Start the sentence at a terminal of the component named on that row.
Give the wire's direction and end at a terminal or port on the same node.
Use the same network for analysis and drawing.

```js
nP.global.fList = [1e9];
var r1 = nP.R(50);
var r2 = nP.R(75);
var ground = nP.Ground();

var network = nP.nodal(
    ['R1', r1, 1, 2, 'R1.2 right port 2'],
    ['R2', r2, 2, 3, 'junction 2 down R2.1'],
    ['G1', ground, 3],
    ['out', 1, 2]
);
var drawing = nP.schematic(network);
```

`R1.2 right port 2` draws the main rail on node 2, from the resistor's second
terminal to the output. For a branch starting at a junction, put the sentence on the component it reaches. Here `junction 2 down R2.1` taps the rail and runs down to R2. The renderer infers the straight leads from port 1 to R1 and from R2 to ground.

Use `right`, `left`, `up`, or `down` for a straight wire. Put `corner` between
perpendicular directions for a turn. Alignment rows go after `out`.
`['R1', 'R2', 'alignY']` keeps two symbol centers at the same height. Use a
reference such as `R2.2` to align a specific terminal.

Use `[36, 21, 'cross']` to draw wire 36 passing under wire 21. Put crossover
rows after `out` and before alignment rows. The two distinct nodes must
already cross once on perpendicular segments. The row sets which wire has
the visible gap while preserving the electrical connections.

## Point a tee terminal down {#point-a-junction-in-a-specific-direction}

Write the direction on the wire leaving terminal 1. Here the shunt resistor sits below the tee.

```js
nP.global.fList = [1e9];
var t1 = nP.Tee();
var r1 = nP.R(75);
var ground = nP.Ground();
var network = nP.nodal(
  ['T1', t1, 3, 1, 2, 'T1.1 down R1.1'],
  ['R1', r1, 3, 4, 'R1.2 down G1.1'],
  ['G1', ground, 4],
  ['out', 1, 2]
);
var drawing = nP.schematic(network);
```

The sentence names T1, so it still identifies the right tee if you reuse `t1` in another row. For a tap on a shared wire, use the `junction` noun instead.

## Turn from a resistor to a voltage source {#set-a-resistor-or-source-axis}

Follow the wire from R1 to V1. It leaves R1 to the right, turns down and reaches terminal 1 of V1 from above. That puts the resistor horizontally and the source vertically, with its positive terminal on top.

```js
nP.global.fList = [1e9];
var r1 = nP.R(75);
var v1 = nP.V(10);
var ground = nP.Ground();
var network = nP.nodal(
  ['R1', r1, 1, 2, 'R1.2 right corner down V1.1'],
  ['V1', v1, 2, 3, 'V1.2 down G1.1'],
  ['G1', ground, 3],
  ['out', 1]
);
var drawing = nP.schematic(network);
```

## Draw from a schematic description

Build up a drawing one wire at a time with the [Schematic sentences tutorial](./schematic-sentences.md).

For a note, article or presentation, pass a drawing description instead of constructing an electrical network. No frequency list or S-parameter calculation is required:

```js
// Draw two resistors without an RF calculation
var mySchematic = {
  paths: [
    'R1, R(50 ohm) 45 37, R1.2 right R2.1',
    'R2, R(75 ohm) 37 1',
    ['out', 45, 1]
  ]
};

var mySchematicSVG = nP.schematic(mySchematic);
```

Each row gives the designator, symbol and terminal nodes, followed by any wire sentences. `R1.2 right R2.1` starts at R1 terminal 2, goes right, and ends at R2 terminal 1. Both terminals share node 37. A component can have zero or several sentences. A terminal-to-terminal sentence goes on the starting component’s row. Append the same sentence as a trailing string in a named `nodal()` row. Values in parentheses are display text.

To draw a shared node as a rail, start with a straight route such as `R1.2 right R4.1`. Add `junction 2 down R2.1` on R2’s line and `junction 2 down R3.1` on R3’s line to tap that rail in order. A sentence can end at the rail as well, as in `R3.2 down corner left junction 4`. Each tap adds one junction box on its shared node. [Junction syntax](./reference/schematics.md#junctions-on-a-straight-rail)

Start with a sentence for the first turn. For example, `R1.2 right corner down R2.1` turns into R2 from above. The renderer carries that direction through a straight series chain of additional parts and draws straight port leads from `out`. Add a sentence when a wire needs a turn or when the terminal directions leave its route unresolved.

When a from-to sentence names endpoints on the same electrical node but its directions cannot be drawn as written, the renderer tries to show the recognized directions in order on a dashed wire. For example, `R2.2 down corner up R3.1` can show a down leg, a sideways jog, and an up leg before meeting R3. The renderer uses a safe dashed route if the requested legs cannot fit. A sentence that names incompatible electrical endpoints reports an error. Dashed wires are marked with `provisional: true` in `drawing.graph.wires`.

When a route is unresolved, the page shows the available drawing and identifies the next wire by its node and terminals. The returned `drawing.graph.unresolvedRoutes` lists the remaining `{node, terminals}` records. Add the route and render again. In a drawing object, `R1.1 left open` leaves the end of a wire unlabeled. A turn in a port lead can be written as `X2.3 up corner right port 2`, using the port number from `out`. Add a field such as `CL2.1 mirror` to reflect a component across the axis of terminal 1.

Every `paths` drawing requires one `out` row, just like `nodal()`. Here `['out', 45, 1]` puts Port 1 at node 45 and Port 2 at node 1. For an illustration without external ports, write `['out']`. A `paths` drawing runs no electrical analysis. The renderer places port labels according to wire direction. Use port annotations to choose label sides, add measurement ports or specify reference nodes.

Approach hints such as `'T1, Tee 10 1 2, T1.2 right mirror'` and route-first paths such as `'1 right T1=Tee[1,2,3] 10 1 2 mirror'` remain available. Use one routing grammar per drawing. Use the same alignment row in `paths` and `nodal()`, for example `['Vin.1', 'R6.1', 'alignY']`. Bare designators select symbol centers. Older verb-first strings such as `'alignY Vin.1 R6.1'` still work for terminals.

Write `corner` between perpendicular wire directions, as in `'11 up corner right R1=R 6'`. A single direction draws a straight wire. Each `corner` specifies exactly one turn. The older approach and route-first grammars report an error when their geometry conflicts with a terminal, alignment, or obstacle. From-to sentences can use dashed routes instead.

For drawing objects and hinted networks, the engine places symbols and wires first. Unaligned one-terminal parts on a one-corner route are placed close to the connected symbol, starting with 40 drawing units per straight segment. When a series branch leaves a junction through one corner, the engine tries the shortest clear first leg, starting at 40 drawing units. It moves the branch together and respects explicit alignments. Circled node numbers have first choice of label space near their wire dots. They share a baseline where there is room near each dot. The engine places component captions, port labels and arrows afterward.

For an open series chain that turns back alongside itself, pass `{wireClearance: 60}` to `nP.schematic()` to reserve at least 60 drawing units between parallel runs. Clearance is measured between the envelopes of their wire centerlines and symbol bodies. The layout lengthens straight runs as needed and honors declared corners and alignments. This applies to drawing objects, directly drawn `nodal()` networks and cascades with physical bends. Straight chains, branched layouts, and drawings with declared crossovers use their ordinary spacing. Omit the option or set it to `0` for the default layout. Node numbers and captions are placed afterward and their visibility is independent of spacing.

Pass `{boxClearance: 60}` to `nP.schematic()` to leave at least 60 drawing units between symbol bodies. This works with drawing objects, flat `nodal()` networks and cascades. The layout keeps the declared directions and alignments and makes room before placing labels.

Port labels line up with their port dots, with a preferred gap of 20 drawing units. If the preferred spot is occupied, the renderer tries nearby positions around the dot before moving the label farther away. An explicit port annotation with a `side` keeps the label on that side. The SVG view expands to fit the labels while the symbols and wires stay in place.

For a drawing object, nodal network or cascade, pass [annotations](./reference/schematics.md#annotations) in the second argument. Use `nP.schematic(drawing, { annotations })` for a drawing with `paths`. For example, `nP.schematic(network, { showBox: true, annotations })` shows layout boxes and adds the specified markings.

The [Schematic authoring example](./repl#example-schematic-authoring) shows a voltage source, source/load resistors and a series-resistor DUT, with a dotted enclosure, voltage labels, inward current arrows and reference-node port annotations. This is drawing input; selecting `V` source artwork does not run a voltage-source model. The returned `.svgText` and **Save SVG** button provide self-contained vector artwork for Inkscape. The existing nPort workflow below remains available.

## How nP turns a network into an SVG

A schematic communicates both **electrical connectivity** and **engineering organization**. nP already has the connections from your circuit construction. Producing the picture requires a separate layout calculation to decide where everything belongs.

The process has four stages:

1. **Read the network and its symbols.** Constructors record component information, and `nodal()` records which node connects to each numbered component port. Cascades record the order of their connected stages. This construction information is retained in the network's `_schematic` metadata. The bundled symbol library supplies the canonical artwork and terminal positions for each component. The S-parameter matrix describes the network's external electrical behavior; the construction metadata supplies the connections needed to draw its internal circuit.
2. **Choose an arrangement.** Start with the automatic drawing. Use route sentences to direct individual wires and alignments to line up related components.
3. **Calculate the drawing geometry.** The layout engine measures the symbols, rotates them on a common grid, connects their numbered terminals and positions labels.
4. **Render the geometry as SVG.** SVG means *Scalable Vector Graphics*: the browser draws paths, lines, and text from coordinates. nP's SVG renderer reads the completed drawing model, inserts the canonical symbol artwork with its calculated transformations, and draws the wires and annotations. The browser displays that SVG, which remains sharp when enlarged. The schematic toolbar provides the fit and PNG-copy controls described below.

**Layout decides where things go; rendering draws them there.** By the time the SVG renderer runs, the component arrangement and wire routes have already been chosen. The returned `drawing.graph` exposes that geometry. Inspect each component’s `ports` in `drawing.graph.components` for its node assignments.

```text
Network connections + component symbols + optional routes
                              ↓
                    Calculate layout
                              ↓
                 Drawing model with SVG coordinates
                              ↓
                         SVG renderer
                              ↓
                     Schematic on the page
```

## Why a readable schematic is a hard problem

A netlist gives connections without a unique picture. Two resistors in series are straightforward: a short path from input to output usually communicates everything needed. Add several shunt branches, parallel signal paths, or coupled sections, and many electrically equivalent arrangements become possible. Detecting a loop establishes that a path closes; it leaves open whether the engineer expects a rectangular coupler, an upper bridging branch, or another familiar arrangement.

Each placement also affects its neighbors. Rotating a Tee changes where its common branch emerges. Giving a long shunt arm enough room can change the spacing of an entire ladder. Placing two divider arms symmetrically requires space for both arms and their isolation resistor. Wires, terminal positions, node numbers, and component labels must remain legible together. Improving one part of the drawing can create a collision or an unnecessarily long wire elsewhere.

Engineering convention adds knowledge beyond connectivity. A familiar branch-line coupler should read as a compact rectangular structure. A filter should reveal its main path and shunt arms. A divider should make its balanced branches apparent. A generic connected drawing can preserve the circuit while obscuring these relationships. The layout therefore has to balance electrical correctness, geometric constraints, and the arrangement an RF engineer recognizes.

The schematic's spacing serves readability. Component values and transmission-line lengths still determine the electrical calculation; the drawn wire lengths and symbol spacing express the schematic arrangement rather than a physical board layout.

## Why the engineer supplies layout information

A passive divider and a combiner can have the same connections. Route sentences let you put the common port on the side that makes the signal flow clear. Start with the automatic drawing, then add routes where they help explain the circuit.

## Group related rows {#put-shape-groups-beside-the-connections}

A group keeps related rows together in the source. Its name has no effect on the drawing or the analysis. In this example the route from R1 to R2 crosses a group boundary just like any other wire.

~~~js

var g = nP.global;
g.fList = g.fGen(100e6, 2e9, 41);

var r1 = nP.R(75);
var r2 = nP.R(50);
var c1 = nP.C(1e-12);
var ground1 = nP.Ground();

// The groups organize rows. Routes connect the components across groups.
var network = nP.nodal(
  {series: [
    ['R1', r1, 1, 2, 'R1.2 right R2.1']
  ]},
  {ladder: [
    ['R2', r2, 2, 3, 'R2.2 right R3.1'],
    ['C1', c1, 3, 6, 'junction 3 down C1.1', 'C1.2 down G1.1'],
    ['G1', ground1, 6],
    ['R3', r2, 3, 7]
  ]},
  {series: [
    ['R4', r1, 7, 8, 'R4.1 left R3.2']
  ]},
  ['out', 1, 8]
);

var drawing = nP.schematic(network);
~~~

To move the ladder 100 units to the right, add a comma after `['out', 1, 8]` and add `['ladder', 100, 0, 'move']` on the next line. The ladder keeps its internal spacing. The name `series` occurs twice, so give those groups different names before moving either one. See [Move a group](./reference/schematics.md#move-a-group).

### Divider-biased transistor amplifier

The [externally biased NPN example](./tech-notes-npn-constructor#let-an-external-network-determine-the-bias) uses route sentences in the component rows and calls `nP.schematic(amplifier)`.

### Common-source JFET stage

Use gate, drain and source terminal order. Route the input to the gate and the output from the drain. For a divider bias, connect both bias resistors at the gate node. Draw the source resistor and its bypass capacitor as parallel branches.

## Automatic layout {#flat-networks-and-generic-layout}

Start with `nP.schematic(network)`. Grouped and flat rows follow the same layout rules. To change the direction of a part, add a route on one of its terminals.

## Migrating a named layout {#explicit-shape-options}

Remove the old `shapes` option, including any sections described by `from` and `to`. Keep the node list and port order. Add routes to reproduce the intended arrangement. Compare [Choosing a schematic layout](./repl.md#example-schematic-shape-detection) and [Schematic groups and dots](./repl.md#example-schematic-groups-and-dots) in the REPL.

## Diode detectors {#diode-detector-shapes}

Keep the RF input as the sole external port. Route the load and bypass branches from the detector output node. DC measurements use internal nodes, so you can measure the voltage without adding an RF output port.

## Returned API, labels and controls

**Returns** a drawing object.

| Returned field | Value |
| --- | --- |
| `svg` | Displayed SVG element. |
| `svgText` | SVG markup for saving or editing. |
| `graph` | Drawing geometry. `graph.layout` identifies the layout that rendered. |
| `error` | `null` for a drawing or usable partial preview. A rendering failure shows an inline message and returns an `Error`. |

On a rendering failure, `svg`, `svgText`, and `graph` are `null`. The circuit’s computed electrical results remain available.

## Show layout boxes

Set `showBox: true` in the options to show thin blue outlines around components, straight wires and corners. This works with `cascade()`, `nodal()`, and drawing objects with `paths`. Changing this option leaves the drawing geometry in place.

## Cascade detail and block views

A cascade uses the same placement rules as a flat nodal network. The order of the arguments supplies the connections, so you can leave out node numbers and route sentences. A cascade connects successive two-port symbols with straight wires. A physical bend component turns the chain. Each internal node dot is centered on its wire.

For example, the wire between the first two stages is node 2. Use that number to label the wire.

```js
nP.global.fList = [1e9];
var r1 = nP.R(25);
var r2 = nP.R(50);
var network = nP.cascade(r1, r2);
var annotations = [
  {type: 'label', node: 2, label: 'Test point'}
];
var drawing = nP.schematic(network, {
  boxClearance: 120,
  annotations: annotations
});
```

A final one-port ends the last wire at the termination symbol and leaves
only Port 1 exposed.

Each nodal stage appears as a numbered block such as `NODAL1` in both views. To see the resistors, capacitors and wire routes inside a stage named `amplifier`, draw it separately with `nP.schematic(amplifier)`. Its internal node numbers stay local to that drawing.

By default, each argument in a multi-stage `nP.cascade()` gets one symbol. For example, if `filter` and `amplifier` are cascades, `nP.cascade(filter, amplifier)` draws two blocks, `CAS1` and `CAS2`. Draw `nP.schematic(filter)` to inspect the filter separately. Use `nP.schematic(network, {view: 'detail'})` to expand nested cascades in place.

## Dot options

The default drawing shows external-port dots, wire-node dots, and junction dots. Component-terminal dots are hidden. In paths, nodal and cascade, the port dot marks the outside end of a lead. The numbered node dot sits along the wire. You can hide either kind independently.

```js
// These are the defaults; schematic(network) uses them automatically
nP.schematic(network, {
  dots: {
    ports: true,
    nodes: true,
    terminals: false,
    junctions: true
  }
});
```

| Option | Default | Controls |
| --- | --- | --- |
| `dots.ports` | `true` | Solid dots at external ports such as Port 1 and Port 2 |
| `dots.nodes` | `true` | Solid dots for numbered nodes without a junction |
| `dots.terminals` | `false` | Solid dots where wires meet component leads |
| `dots.junctions` | `true` | Solid dots where three or more leads on the same node meet |

Omitted fields keep their defaults. Use `dots: {terminals: true}` to show component connections, or `dots: {junctions: false}` to hide wire-junction dots. Each field accepts a boolean. These switches apply to nodal, grouped, cascade, and MOD/DEMOD drawings. They change dot visibility only. Marks built into canonical symbol artwork remain part of the symbol.

Set `showNodeNumbers: false` to hide the circled numbers, and `showLabels: false` to hide component captions. Both default to `true` and work independently of `dots`. External-port labels and explicit drawing annotations remain visible.

A connection retains one electrical node identity through all its straight wires, corners, and taps. Each tap gets a junction dot and the node number sits next to one of those dots. On a node with junctions, the renderer uses the selected junction as the number’s anchor. The drawing shows one dot where a junction coincides with a terminal or port.

For a node without junctions, the numbered dot belongs on a straight wire. The renderer prefers the midpoint before the first corner and can shift the dot along the wire to clear crossings and terminals. Straight connections keep their midpoint markers. In the [returned graph](./reference/schematics.md#return-value), `drawing.graph.nodes` gives the numbered marker positions and `drawing.graph.junctions` gives the tap positions.

## Labels and drawing controls

Labels show three significant digits by default. Set `significantDigits` from 1 to 15 when a drawing needs more or less detail:

```js
// Label precision changes the drawing text
nP.global.fList = [2e9];
var l1 = nP.L(45.65360855435164e-9);
nP.schematic(l1, {significantDigits: 4});
```

Component captions center the designator above the value on two lines.
In drawing objects and hinted networks, captions use nearby open space when
their usual positions would crowd each other.
For example, a 5670 Ω resistor shows `R1` above `5.67K`. Inductors and
capacitors retain units such as `1 µH` and `100 pF`. A designator with no
value occupies one line.

The same `significantDigits` setting formats numeric resistor, inductor and capacitor values in both drawing objects and hinted networks. Free-form captions are display text. Both inputs place circled node numbers and captions in the same spatial order. The circuit calculation and numeric values in `graph` keep their original precision. The drawing opens at its natural scale and grows to its full height; wide drawings scroll horizontally. **Fit drawing** scales to the available width, and **Actual size** restores the natural scale. **Copy as png** copies the whole drawing. **Save SVG** downloads the same vector geometry, available as `drawing.svgText`, for editing or publication.

Named-node labels use measured rounded enclosures at normal text size rather
than shrinking a long name into a fixed circle. Ordinary short numeric node IDs
retain their circled style. The same measured enclosure is reserved for labels
in nodal networks, cascades and drawing objects. Bounds
and exported SVG include the full label. Node identities and wiring are unchanged.


## Transmitter, RF circuit and receiver

For a transmitter, RF circuit, and receiver, pass the three objects together so the drawing includes the signal blocks:

```js
var g = nP.global;
g.tList = g.tGen(0, 1e-3, 2);
g.fList = [];

var tx = nP.mod({mode: 'AM', carrierHz: 200e6, toneHz: 300});
var attenuator = nP.Attn(3);
var circuit = nP.cascade(attenuator, {signal: tx});
var rx = nP.demod(circuit, {noise: false});

nP.schematic({transmitter: tx, circuit: circuit, receiver: rx});
```

The MOD and DEMOD connectors describe signal flow; they are not RF S-parameter ports. Omit `receiver` when the displayed path ends at the circuit.
