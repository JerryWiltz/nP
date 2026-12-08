<!-- Modified: 2026-12-08 -->
# Schematics

**Signature**

```js
nP.schematic(
    input,
    options
)
```

The drawing uses component symbols and electrical connections. The second argument is optional. You can draw a component, a network returned by `nP.nodal()` or `nP.cascade()`, or a transmitter–circuit–receiver path. Each call adds a drawing to the page; in the REPL, it appears in Output.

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
var tee = nP.Tee();
var short = nP.Short();

var network = nP.nodal(
    ['R1', r1, 1, 2, 'R1.2 right T1.2'],
    ['T1', tee, 4, 2, 3, 'T1.1 down S1.1', 'T1.3 right port 2'],
    ['S1', short, 4],
    ['out', 1, 3],
    ['R1', 'T1', 'alignY']
);
var drawing = nP.schematic(network);
```

`R1.2 right T1.2` runs right on node 2, from resistor terminal 2 to tee
terminal 2. The tee row routes node 4 down to the short and node 3 right to
port 2. The renderer infers the straight lead from port 1 to R1. The short's
row needs no sentence because the tee row already describes that wire.

Use `right`, `left`, `up`, or `down` for a straight wire. Put `corner` between
perpendicular directions for a turn. Alignment rows go after `out`.
`['R1', 'T1', 'alignY']` keeps the symbol centers at the same height. Use a
reference such as `T1.2` to align a specific terminal.

Use `[36, 21, 'cross']` to draw wire 36 passing under wire 21. Put crossover
rows after `out` and before alignment rows. The two distinct nodes must
already cross once on perpendicular segments. The row sets which wire has
the visible gap while preserving the electrical connections.

## Point a junction in a specific direction

Use `junctions` when a drawing needs a particular junction orientation. In
this example, `t1` is the original `Tee()` or `Tee4()` object used once in
`network`'s `nodal()` connections.

```js
var drawing = nP.schematic(network, {
  junctions: [{component: t1, port1: 'south'}]
});
```

`north`, `east`, `south` and `west` refer to the direction port 1 leaves the
symbol in the finished drawing. The layout engine chooses the remaining
orientation and routes the numbered terminals without changing the circuit.
On a fixed shape, the direction must agree with the shape's geometry. Use
`shapes: ['generic']` for automatic placement when a fixed shape conflicts.

## Set a resistor or source axis

Use `axes` for straight two-terminal parts such as resistors and voltage
sources. It can be used in the same call as `junctions`.

```js
var drawing = nP.schematic(network, {
  axes: [
    {component: r1, axis: 'horizontal'},
    {component: v1, axis: 'vertical'}
  ]
});
```

The axis sets whether the terminals are side by side or above and below.
The renderer chooses which way the part faces along that axis, keeping the
numbered terminal connections and source polarity. Pass the original component
object used once in the `nodal()` connections.

## Draw from a schematic description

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

Each row gives the designator, symbol and terminal nodes, followed by any wire sentences. `R1.2 right R2.1` starts at R1 terminal 2, goes right, and ends at R2 terminal 1. Both terminals share node 37. A component can have zero or several sentences, and each sentence starts at a terminal on its row. Append the same sentence as a trailing string in a named `nodal()` row. Values in parentheses are display text.

Start with a sentence for the first turn. For example, `R1.2 right corner down R2.1` turns into R2 from above. The renderer carries that direction through a straight series chain of additional parts and draws straight port leads from `out`. Add a sentence when a wire needs a turn or when the terminal directions leave its route unresolved.

When a from-to sentence names endpoints on the same electrical node but its directions cannot be drawn as written, the renderer tries to show the recognized directions in order on a dashed wire. For example, `R2.2 down corner up R3.1` can show a down leg, a sideways jog, and an up leg before meeting R3. The renderer uses a safe provisional route if the requested legs cannot fit. A sentence that names incompatible electrical endpoints reports an error. Provisional wires are marked with `provisional: true` in `drawing.graph.wires`.

When a route is unresolved, the page shows the available drawing and identifies the next wire by its node and terminals. The returned `drawing.graph.unresolvedRoutes` lists the remaining `{node, terminals}` records. Add the route and render again. In a drawing object, `R1.1 left open` leaves the end of a wire unlabeled. A turn in a port lead can be written as `X2.3 up corner right port 2`, using the port number from `out`. Add a field such as `CL2.1 mirror` to reflect a component across the axis of terminal 1.

The `out` row numbers ports in order, just like `nodal()`. Here port 1 is at node 45 and port 2 is at node 1. At an open end, the renderer derives the label side from the wire direction. Use port annotations instead of the `out` row when you need explicit port numbers, reference nodes, or label sides. Other annotations work with either form.

Approach hints such as `'T1, Tee 10 1 2, T1.2 right mirror'` and route-first paths such as `'1 right T1=Tee[1,2,3] 10 1 2 mirror'` remain available. Use one routing grammar per drawing. Use the same alignment row in `paths` and `nodal()`, for example `['Vin.1', 'R6.1', 'alignY']`. Bare designators select symbol centers. Older verb-first strings such as `'alignY Vin.1 R6.1'` still work for terminals.

Write `corner` between perpendicular wire directions, as in `'11 up corner right R1=R 6'`. A single direction draws a straight wire. Each `corner` specifies exactly one turn. The older approach and route-first grammars report an error when their geometry conflicts with a terminal, alignment, or obstacle. From-to sentences can use dashed provisional routes instead.

For drawing objects and hinted networks, the engine places symbols and wires first. Unaligned one-terminal parts on a one-corner route are placed close to the connected symbol, starting with 40 drawing units per straight segment. When a series branch leaves a junction through one corner, the engine tries the shortest clear first leg, starting at 40 drawing units. It moves the branch together and respects explicit alignments. Circled node numbers have first choice of label space near their wire dots. They share a baseline where there is room near each dot. The engine places component captions, port labels and arrows afterward.

For an open series chain with from-to routes, pass `{wireClearance: 60}` to `nP.schematic()` to reserve at least 60 drawing units between parallel runs. Clearance is measured between the envelopes of their wire centerlines and symbol bodies. The layout lengthens straight runs as needed and honors declared corners and alignments. This applies to drawing objects and directly drawn `nodal()` networks. Straight chains, branched layouts, and drawings with declared crossovers use their ordinary spacing. Omit the option or set it to `0` for the default layout. Node numbers and captions are placed afterward and their visibility is independent of spacing.

Pass `{boxClearance: 60}` to `nP.schematic()` to leave at least 60 drawing units between symbol bodies. This works with drawing objects and routed `nodal()` networks, including branches. The layout keeps the declared directions and alignments and makes room before placing labels.

Port labels line up with their port dots, with a preferred gap of 20 drawing units. If the preferred spot is occupied, the renderer tries nearby positions around the dot before moving the label farther away. An explicit port annotation with a `side` keeps the label on that side. The SVG view expands to fit the labels while the symbols and wires stay in place.

The [Schematic authoring example](./repl#example-schematic-authoring) shows a voltage source, source/load resistors and a series-resistor DUT, with a dotted enclosure, voltage labels, inward current arrows and reference-node port annotations. This is drawing input; selecting `V` source artwork does not run a voltage-source model. The returned `.svgText` and **Save SVG** button provide self-contained vector artwork for Inkscape. The existing nPort workflow below remains available.

## How nP turns a network into an SVG

A schematic communicates both **electrical connectivity** and **engineering organization**. nP already has the connections from your circuit construction. Producing the picture requires a separate layout calculation to decide where everything belongs.

The process has four stages:

1. **Read the network and its symbols.** Constructors record component information, and `nodal()` records which node connects to each numbered component port. Cascades record the order of their connected stages. This construction information is retained in the network's `_schematic` metadata. The bundled symbol library supplies the canonical artwork and terminal positions for each component. The S-parameter matrix describes the network's external electrical behavior; the construction metadata supplies the connections needed to draw its internal circuit.
2. **Examine the connections and choose an arrangement.** The layout code treats components and electrical nodes as a connection graph: a record of what joins what. It can trace a signal path, find branches, and detect loops. Shape detection compares those connections with supported arrangements. Engineer-supplied shape groups or explicit shape options guide the choice; otherwise nP tries whole-network detection and then a generic layout.
3. **Calculate the drawing geometry.** For supported shapes, a shared board interpreter organizes component and wire boxes according to the shape definition. Layout code measures the actual symbols, places and rotates them on a common grid, connects their numbered terminals, and positions labels. Composed sections must leave room for their internal branches while meeting neighboring sections at the correct nodes. The resulting drawing model contains symbol positions, wire paths, dots, text positions, and the rectangle enclosing the drawing.
4. **Render the geometry as SVG.** SVG means *Scalable Vector Graphics*: the browser draws paths, lines, and text from coordinates. nP's SVG renderer reads the completed drawing model, inserts the canonical symbol artwork with its calculated transformations, and draws the wires and annotations. The browser displays that SVG, which remains sharp when enlarged. The schematic toolbar provides the fit and PNG-copy controls described below.

**Layout decides where things go; rendering draws them there.** By the time the SVG renderer runs, the component arrangement and wire routes have already been chosen. The returned `drawing.graph` exposes that geometry, while `drawing.topology` summarizes the electrical connections for inspection.

```text
Network connections + component symbols + available shape guidance
                              ↓
                    Match and calculate layout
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

You know which parts form an input matching section, a divider, a filter, or a combining section. An ungrouped connection list can leave those boundaries ambiguous. For example, a resistor immediately before a ladder could belong to an upstream series section or to the ladder's first series arm. Both interpretations preserve its electrical connections, but they organize the drawing differently.

Shape guidance passes that knowledge to nP. Supply a supported arrangement name and identify the connection rows belonging to it. For a larger circuit, separate groups describe the successive or parallel sections you expect to recognize in the finished schematic. Direction can matter too: the same passive divider network can be used as a combiner, so the intended view may need guidance.

The renderer then handles coordinates, rotations, spacing, wires, and labels within its supported layouts. Automatic detection can save this work for recognized whole networks. Group information is needed when the renderer cannot infer your intended sections reliably. It improves the drawing without changing component values, port numbers, node connections, or S-parameters. The next section introduces nP's term **shape** and shows how to supply that information beside the electrical connections.

## Put shape groups beside the connections

An RF engineer usually has a picture in mind before drawing a circuit. A low-pass filter has a main signal path with shunt elements descending toward ground. A Wilkinson divider has two arms arranged symmetrically around an isolation resistor. A branch-line coupler has transmission-line arms forming a rectangular loop. Those familiar arrangements make the drawing easy to recognize and read.

**A shape is nP's name for that expected engineering arrangement.** It gives the schematic renderer advance information about how you want a circuit, or a section of a circuit, organized on the page. Names such as `series`, `ladder`, and `powerDivider` express drawing intent in terms of arrangements you already know.

The electrical connections alone leave many drawing choices open. The node list in `nodal()` tells nP which numbered component ports connect. It supports the same electrical calculation whether the resulting picture places a shunt resistor below the main path, above it, or far off to one side. To produce the drawing you expect, the renderer also needs to choose signal-flow direction, component orientation, branch spacing, and the arrangement of loops. A shape supplies a familiar arrangement within which it can make those choices.

Three kinds of information work together:

- **Component symbols** provide the artwork and numbered terminals for each part.
- **Network connections** specify which terminals are electrically joined. These remain authoritative throughout the drawing process.
- **Shapes** guide the placement of those parts and their connecting wires into a recognizable schematic.

For example, `series` asks for a succession of two-port components along a signal path. It can contain two resistors, thirteen transmission-line sections, or other two-port nPorts. `ladder` asks for a main path with tee-led shunt branches drawn downward to their terminations. Its series and shunt arms can each contain several components; a tee branch may also connect directly to a one-port termination such as `nP.Short()`. The ladder shape also supports a one-port form: the main path ends at a one-port termination, while a tee branch is separately terminated. The renderer considers `mesh` when all the network’s multi-terminal junctions belong to one region with at least two independent loops and three junctions. It uses the internal junctions and routes external leads after internal connections. The renderer takes the actual parts, values, and connections from your network and fits them into the supported arrangement. You supply the intended arrangement; it calculates the drawing coordinates.

You can begin with **`nP.schematic(network)`**. The renderer tries the detected whole-network shape, then uses the generic layout if that shape cannot produce a drawing or if no shape matches. Explicit shape requests report a layout error when the requested board cannot draw the circuit. For a larger network containing several recognizable sections, your knowledge of where those sections begin and end becomes valuable. The current detector cannot automatically divide every flat netlist into the sections an engineer has in mind. Supplying shape groups gives it that information and makes a familiar layout more dependable. The groups affect the drawing while preserving the electrical analysis.

In the following example, the intended picture is a series section, then a ladder section, then another series section. Put each shape name around the connection rows belonging to that section in `nP.nodal()`, then draw the completed network with **`nP.schematic(network)`**. Each group tells the renderer both the arrangement to use and which component occurrences belong to it. You do not need to supply shape names or boundary nodes again in the schematic call.

```js
// Series–ladder–series: one network, repeated shape names, reused components
var g = nP.global;
g.fList = [2e9];

var r1 = nP.R(75);
var r2 = nP.R(50);
var c1 = nP.C(1e-12);
var tee1 = nP.Tee();
var short1 = nP.Short();
var network = nP.nodal(
  {series: [
    [r1, 1, 2],
    [r2, 2, 3]
  ]},
  {ladder: [
    [tee1, 4, 3, 5],
    [c1, 4, 6],
    [short1, 6],
    [r2, 5, 7]
  ]},
  {series: [
    [r1, 7, 8]
  ]},
  ['out', 1, 8]
);

var drawing = nP.schematic(network);
var detected = drawing.detected;
nP.log(detected);
```

The shape name describes how the engineer expects that section to look. Ordinary node numbers specify every electrical connection. The renderer finds where each group connects to its neighbors and derives the section boundaries automatically. Use separate objects when a shape repeats; do not repeat a property inside one JavaScript object, because the later property would replace the earlier one.

Each group belongs to one final nodal network. It adds no intermediate nPort, extra electrical node or network block. The same component object can appear in several groups, as `r1` and `r2` do above; each connection row remains a separate occurrence. Grouped and ordinary flat syntax use the same electrical calculations. Keep `['out', ...]` outside the groups as the final connection row; optional signal settings still follow it.

| Shape name | Engineering arrangement |
| --- | --- |
| `series` | A continuous path of two-port components, with bends when present |
| `ladder` | A main path with tee-led, downward terminated shunts |
| `bridgedT` | A main path with upper bridges and downward terminated shunts |
| `branchline` | Rectangular transmission-line cells with four external ports |
| `edgeCoupledFilter` | A staircase of coupled sections with explicit terminations |
| `powerDivider` | Transformer, single-stage Wilkinson, or a junction with two or more output arms |
| `powerCombiner` | The corresponding reflected combining arrangement |
| `commonEmitter` | A divider-biased NPN/PNP amplifier with coupling capacitors, collector load and emitter resistance/bypass |

A group must fit the actual connections supported by its board. Put all two-port rows in groups when composing sections. Direct junctions such as `Tee()` and `Tee4()`, and one-port terminations, may remain ordinary rows outside groups. Group values contain component rows; nested group objects are not part of this syntax. Section-level crossover routing remains deferred.

### Divider-biased transistor amplifier

The [externally biased NPN example](./tech-notes-npn-constructor#let-an-external-network-determine-the-bias)
is recognized as `commonEmitter` by `nP.schematic(amplifier)`. For explicit guidance,
use `var drawing = nP.schematic(amplifier, {shapes: ['commonEmitter']});`.
The input appears on the left, the collector output on the right, the collector
load above, and the emitter network below. The voltage source sits at the far
right, beyond the optional supply bypass capacitor. A supported supply rail
runs from the upper divider resistor through the collector-feed Tee, then the
bypass Tee and voltage source. The earlier grouping with a source branch before
the collector Tee remains supported; the supplied connections select the layout.

Related terminated branches share a baseline even when their symbols have
different heights. The renderer measures component, caption and terminal space;
supply returns stay above the signal path. Layout is calculated from these
relationships rather than fixed amplifier coordinates.

The initial layout covers one `NPN()` or `PNP()`, a `Tee4()` base junction,
a two-resistor divider, a collector resistor and `Tee()`, a grounded `V()`
supply and `Tee()`, and two coupling capacitors. It accepts either a separate
emitter resistor/capacitor with a `Tee()` and separate `Short()` terminations,
a `sePaRC()` ending in `Short()`, or an unbypassed resistor ending in `Short()`.
An optional supply bypass uses another `Tee()`, capacitor and `Short()`.
The collector Tee's common branch may carry the output or the collector resistor.
PNP uses the same numbered base/collector/emitter roles and its own canonical symbol;
the supplied circuit determines source polarity and bias.

Every drawn part comes from the network. Layout does not insert bypass
capacitors or modify the solved bias or RF response. Other bias arrangements,
direct shared-node junctions, missing coupling capacitors and multiple transistors
are outside this first board's coverage. An explicit incompatible shape reports
a drawing error. A supplied drawing-description object still follows its own
directions instead of using network shape detection.

## Existing flat syntax and blind detection

The ordinary `nP.nodal([part, ...nodes], ..., ['out', ...nodes])` syntax remains supported. Without groups or a schematic shape option, the renderer uses the generic layout when no whole-network shape matches or the detected board cannot produce a drawing. In its automatic graph layout, uniquely opposed connected terminals define straight runs. Shared constraints align those electrical axes and reserve measured symbol/label space before routing; longer labels can increase spacing without adding a jog. Measured compaction then removes unused initial gaps while reserving symbol, label, terminal and external-port clearance; existing loop embeddings remain intact. Branches and intentional turns retain their own directions. Automatic decomposition of an entirely ungrouped network is not implemented.

`drawing.detected` reports an independent shape-options object. With grouped input, detection examines the component membership of each group without reading its declared shape name, and returns recognized sections with inferred boundaries. A single group covering the complete network can return a single shape name. A declared group shape controls rendering unless an explicit `schematic()` shape option overrides it. A mismatch is reported rather than quietly changing the requested engineering arrangement.

Passive standalone dividers and combiners have the same topology, so blind detection defaults to `powerDivider`. A `{powerCombiner: [...]}` group requests the reflected view while keeping the simple drawing call. In a composition, neighboring groups can also establish which interface faces the input side.

## Explicit shape options

For a flat network, request one whole-network shape with `shapes: ['series']` or another supported name. For example, this two-resistor network can be drawn automatically or with explicit series guidance:

```js
// Explicit series guidance and independent detection
nP.global.fList = [2e9];
var r1 = nP.R(25);
var r2 = nP.R(50);
var seriesNetwork = nP.nodal(
  [r1, 1, 2],
  [r2, 2, 3],
  ['out', 1, 3]
);
var seriesDrawing = nP.schematic(seriesNetwork, {
  shapes: ['series']
});
var detectedOptions = seriesDrawing.detected;
nP.log(detectedOptions);
nP.schematic(seriesNetwork, detectedOptions);
```

The detector does not read the supplied shape hint. Here it independently returns `{shapes: ['series']}`, which the second call reuses.

To describe multiple sections explicitly, use `{name, from, to}` entries. This call draws the grouped `network` from the first example with the same section boundaries:

```js
nP.schematic(network, {
  shapes: [
    {name: 'series', from: 1, to: 3},
    {name: 'ladder', from: 3, to: 7},
    {name: 'series', from: 7, to: 8}
  ]
});
```

`from` and `to` are the actual node labels from `nodal()`, not component indices or drawing coordinates. Adjacent sections share their boundary node. A divider or combiner interface can use an ordered array, such as `{name: 'powerDivider', from: 1, to: [40, 41]}` followed by `{name: 'powerCombiner', from: [40, 41], to: 50}`. The boundary list order pairs the section ports. The connections must match every requested section; an explicit request overrides stored groups and does not silently fall back on a mismatch.

For runnable examples, choose [Schematic shape detection](./repl.md#example-schematic-shape-detection) or [Schematic groups and dots](./repl.md#example-schematic-groups-and-dots) in the REPL.

## Diode detector shapes

Current standalone renderers recognize `diodeDetector` and
`differentialDetector` from complete networks, or accept explicit guidance:

```js
nP.schematic(detector, {shapes: ['diodeDetector']});
nP.schematic(differentialDetector, {shapes: ['differentialDetector']});
```

Both have one external RF input. Measure DC at internal node labels with
`analysis.detection`; an extra RF output would add another RF termination.

`diodeDetector` matches an input Tee with a grounded L or R return, a diode and
an output Tee feeding separate grounded load-resistor and bypass-capacitor
branches. A series input capacitor is optional. `differentialDetector` matches
two such output networks and diodes, with individual bias chokes, one shared
bias resistor and a V()/Short supply. It requires the detector input coupling
capacitor/Tee; a supply Tee/C/Short bypass is optional. Supported diode artwork
is ordinary junction, Schottky, Zener or varactor, with anode/cathode port order
preserved. Combined RC parts or other bias topologies do not match these boards.

The boards state engineering organization: RF left, common bias above, related
diodes and output junctions aligned, and load/bypass branches below on common
termination baselines. Placement, branch balance, spacing and routing use the
shared measured layout tools. Row order, component object reuse, values and
node spellings do not select a different layout rule.

They can also terminate a grouped/composed RF path. A one-port section uses
`from: inputNode, to: []`; the board's declared interface validates the empty
output. Scalar/array boundaries accept strings or finite numbers, with typed
node identity preserved. Do not use an empty output on a two-port board.
These newer shapes may be absent from older/pinned bundles.

## Returned API, labels and controls

**Returns** a drawing object.

| Returned field | Value |
| --- | --- |
| `svg` | Displayed SVG element. |
| `svgText` | SVG markup for saving or editing. |
| `graph` | Drawing geometry. `graph.layout` identifies the layout that rendered. |
| `topology` | Summary of components and connections. |
| `detected` | Independently detected shape options or `null`. You can pass the options to a later drawing. |
| `error` | `null` for a drawing or usable partial preview. A rendering failure shows an inline message and returns an `Error`. |

On a rendering failure, `svg`, `svgText`, `graph`, and `topology` are `null`. The independent detection result is retained. The circuit’s computed electrical results remain available.

## Show layout boxes

Set `showBox: true` in the options to show thin blue outlines around components, straight wires and corners. This works with `cascade()`, `nodal()`, and drawing objects with `paths`. Changing this option leaves the drawing geometry in place.

## Cascade detail and block views

A cascade connects successive two-port symbols with straight wires. A physical bend component turns the chain. Each internal node dot is centered on its wire.

A final one-port ends the last wire at the termination symbol and leaves
only Port 1 exposed.

The default detail view expands completed cascade and two-port nodal stages. Write from-to wire sentences in each stage's `nodal()` rows. The detail view keeps those internal routes and can rotate the entire stage to meet the preceding wire. The argument order in `cascade()` sets the straight connections between stages. If a name is reused, later occurrences get a stage prefix such as `stage2.R1`.

Use `nP.schematic(network, {view: 'blocks'})` to draw completed stages as two-port blocks in the order supplied. Individual components keep their symbols. Use block view when a nodal stage has a port on an internal wire or its port leads cannot be joined by clear straight wires.

## Dot options

The default drawing shows external-port dots and numbered-node dots, with component-terminal dots hidden:

```js
// These are the defaults; schematic(network) uses them automatically
nP.schematic(network, {
  dots: {
    ports: true,
    nodes: true,
    terminals: false
  }
});
```

| Option | Default | Controls |
| --- | --- | --- |
| `dots.ports` | `true` | Solid dots at external ports such as Port 1 and Port 2 |
| `dots.nodes` | `true` | Solid dots on wires identifying numbered electrical nodes |
| `dots.terminals` | `false` | Solid dots where wires meet component leads |

Omitted fields keep their defaults. Use `dots: {terminals: true}` to show the component connections as well. Each field accepts a boolean. These switches apply to nodal, grouped, cascade, and MOD/DEMOD drawings. They change the rendered dots without changing the layout, topology or circuit calculation. Actual wire-junction dots and dots inside canonical symbol artwork remain visible so connection meaning and symbol artwork are preserved.

Set `showNodeNumbers: false` to hide the circled numbers, and `showLabels: false` to hide component captions. Both default to `true` and work independently of `dots`. External-port labels and explicit drawing annotations remain visible.

A connection retains one electrical node identity through all its straight wires and corners. It receives one numbered marker, regardless of how many wire boxes describe its route. Junction dots mark actual branches; external-port dots and optional component-terminal dots identify endpoints on those same nodes. They do not introduce extra node numbers. In nodal drawings, `drawing.graph.nodes` contains the numbered marker positions. The wire and corner records in `drawing.graph.board.boxes` carry their shared `node` identity and no longer contain per-box `nodeDot` coordinates.

For a connection with corners, the numbered dot belongs on the straight wire before its first corner, following the layout's route direction. The renderer prefers that wire's midpoint and shifts the dot along the wire to avoid crossings and terminals. It chooses branching paths automatically; if the incoming lead has no clear position, another straight segment of the same node carries the marker. Straight connections keep their midpoint markers. Turns inside `Tee()`/`mtee()` symbols are component geometry, so a branchline square made with those symbols keeps its usual markers.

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

The same `significantDigits` setting formats numeric resistor, inductor and capacitor values in both drawing objects and hinted networks. Free-form captions are display text. Both inputs place circled node numbers and captions in the same spatial order. The circuit calculation and numeric values in `graph` and `topology` keep their original precision. The drawing opens at its natural scale and grows to its full height; wide drawings scroll horizontally. **Fit drawing** scales to the available width, and **Actual size** restores the natural scale. **Copy as png** copies the whole drawing. **Save SVG** downloads the same vector geometry, available as `drawing.svgText`, for editing or publication.

Named-node labels use measured rounded enclosures at normal text size rather
than shrinking a long name into a fixed circle. Ordinary short numeric node IDs
retain their circled style. The same measured enclosure is reserved for labels
in named boards, generic layouts, cascades and drawing-language input; bounds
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

### Common-source JFET stage

Current bundles detect `commonSource` for a self-biased NJF/PJF/NMOS/PMOS with a gate return resistor, drain load, AC-coupled ports and source resistance. Source bypass may be separate R/C or `sePaRC`; supply bypass is optional. Shape groups use the same `{commonSource: [component rows]}` syntax as other boards. Divider-biased three-terminal FET stages also use commonSource, with a Tee4 control junction and two divider resistors. The divider board shares measured placement rules with commonEmitter; both supply-rail orders are covered. Independent-body MOSFET amplifier boards and common-gate/common-drain remain future work.
