<!-- Modified: 2026-12-21 -->
# Schematic authoring language

This note explains how to describe the wiring and layout of a schematic. The [current input contract](#current-schematic-inputs) covers the accepted inputs. [From-to wire sentences](#from-to-wire-sentences) name both ends of an authored wire. The [shared schematic and analysis input](#proposed-shared-schematic-and-analysis-input) records the separate proposal for passing a drawing object to an analyzer.

See [Schematic system](schematicSystem.md) for the renderer and [Schematic shape vocabulary](schematicShapeVocabulary.md) for reusable circuit arrangements.

## The box

The nPort analyzers use node lists to determine how a circuit is connected. The node list alone gives no component positions or wire routes. Drawing the intended schematic requires layout information alongside the node list.

Think of the drawing surface as a chessboard. Its squares are called **boxes**. Each box holds one piece of the drawing: a component symbol, a straight wire, a corner, a junction, or an external port. The boxes themselves are invisible in the finished drawing.

Wires meet at the edges of neighboring boxes. A component box connects through the leads of its symbol. A corner box joins two adjacent edges. A junction box joins three or more wire segments at a dot. A port box marks where the circuit connects to the outside.

## Traversing the box: the verbs

`right`, `left`, `up`, and `down` describe how a wire travels from box to box. Read them in order toward the destination. A change in direction makes a corner. The final direction into a component sets its approach and rotates the symbol to meet the wire at the selected terminal.

`mirror` reflects the symbol across the line of approach. The wire still enters at the same terminal. `alignX` puts the specified points in the same column. `alignY` puts them in the same row. The layout rotates and reflects the symbols first, then uses the resulting terminal positions to solve the routing and alignment constraints together. If the constraints conflict, the layout reports an error.

Every turn in a path uses `corner`. The [explicit-route rules](#explicit-wires-and-corners) explain how the layout calculates wire lengths and corner positions.

## Populating the box: the nouns

- A **component** has a symbol, a reference designator, and numbered **terminals**. The designator identifies the placement. Terminal numbers follow the component's public terminal order.
- A **node** identifies an electrical connection. One node can span several straight wire and corner boxes. A **junction** is where wires on that node meet at a dot. A node number can also label a straight wire.
- An **external port** connects the network to the outside. Its port number and its node number serve different purposes. A proposed port symbol occupies its own box and consists of a short line with an arrowhead at one end.

## Describing the movements from box to box: the sentences

A sentence gives a starting point, a direction of travel, and a destination. Read it as you would trace the wire. A component along the way contributes its own terminals to the connection.

```text
11 right R1=R 6
```

Start at node 11, move right into resistor R1, and continue to node 6. In the current drawing syntax, `R1` is the designator and `R` selects the resistor symbol. The proposal below uses the name of an already-defined resistor in place of the symbol name.

## Start with a complete example

The first example is a figure for an S-parameter introduction. An ideal 1 V RMS voltage source drives a 50-ohm source impedance, a 75-ohm series-resistor DUT, and a 50-ohm load. The dotted DUT boundary surrounds R5 and extends down around part of the return conductor.

```text
                 2        3
        ┌──[R1]──●──[R5]──●──┐
      1 ●                    │
        +                    │
       (Vin)               [R6]
        −                    │
        │                    ● 4
        └────────────────────┘
```

The paths start with node 1, the wire from Vin's positive terminal to R1. The numbered marker identifies the whole wire and sits on a straight segment. From Vin's terminal the wire goes up, then turns right into R1. Follow the circuit through the source resistor, DUT, and load to node 4. The final component line follows the return into Vin and closes the loop at node 1. The same example is in [schematicAuthoring.html](../../examples/schematicAuthoring.html).

```js
var mySchematic = {
  paths: [
    '1 up corner right R1=R(50 ohm) 2',
    '2 right R5=R(75 ohm) 3',
    '3 right corner down R6=R(50 ohm) 4',
    '4 down corner left corner up Vin=V(1 Vrms)[1,2] 1 4',

    ['out'],
    'alignY Vin.1 R6.1'
  ]
};

var options = {
  annotations: [
    {
      type: 'rectangle',
      around: 'R5',
      extendTo: {node: 4, segment: 'bottom'},
      style: 'dotted',
      padding: 20
    },

    {type: 'label', node: 2, label: 'V1', position: 'above'},
    {type: 'label', node: 3, label: 'V2', position: 'above'},

    {type: 'arrow', node: 2, toward: 'R5', label: 'I1', position: 'below'},
    {type: 'arrow', node: 3, toward: 'R5', label: 'I2', position: 'below'},

    {type: 'port', number: 1, node: 2, reference: 4, side: 'left'},
    {type: 'port', number: 2, node: 3, reference: 4, side: 'right'}
  ]
};

var mySchematicSVG = nP.schematic(mySchematic, options);
```

Vin's terminal 1 is positive and connects to node 1. Its terminal 2 connects to node 4. V1 and V2 are voltage labels at nodes 2 and 3 relative to node 4; they are not additional source components. Vin denotes the ideal source voltage before R1, rather than the voltage at the DUT input.

For the DUT, port 1 is node 2 relative to node 4, and port 2 is node 3 relative to node 4. Both current-reference arrows point into R5. For this series DUT, `I2 = -I1` under those reference directions. The description draws these labels and arrows; it calculates no voltage, current, or S-parameter.

Suggested caption: **Figure 1. A 75-ohm series resistor measured between a 50-ohm source and a 50-ohm load. Vin is the ideal source voltage.**

## Current schematic inputs

| Property | Required? | Contents |
| --- | --- | --- |
| `paths` | Yes | Component strings or named groups of strings, optional crossover, alignment, move, mirror and rotation rows and exactly one required `out` row |
| `options.annotations` | No | An array of labels, arrows, enclosing rectangles, and port descriptions |

A named group such as `{pair: ['R1, R 1 2', 'R2, R 2 3']}` occupies one entry in `paths`. Use component rows in the same wrapper in `nodal()`. A group may contain both components and child groups. Keep one `out` and all drawing operations at the top level. Each component enters analysis once. Groups are listed parent first. A child records its immediate parent's zero-based index in `parent`. Parent membership includes descendants. Use unique group names for operations. Layout applies child operations before transforming the parent. Each entry in `result.graph.groups` records the name, component IDs, internal nodes, zero-based internal wire indices and external terminal references. A shared node touching any outside terminal or port lies on the group boundary. The renderer solves `localLayout` for each group before placing the full drawing. It cuts boundary nodes into distinct terminals, keeps original node labels and internal alignments, and omits external leads. Local geometry includes `bounds`, `components`, `wires` and `terminals`. Check `unresolvedNodes` and `error` before using the geometry. Grouping alone does not change the displayed layout or analysis.

A final `[name, dx, dy, 'move']` row translates the named group relative to its original full-drawing position. Place it after `out`, crossovers and alignments and before analysis options. Use a unique name and multiples of 10 SVG units (positive right and down). Multiple offsets add. The displacement solver fixes the group's component and internal wire offsets, propagates shared-axis constraints and adjusts external wire lengths. Existing corners retain their orientation. Conflicting pinned offsets produce a drawing error. Annotations follow placement. Inspect `group.move` for the net displacement and the full graph for final positions.

Use a unique group name in `alignX` or `alignY` to align its center. After alignments, `['filter', 'horizontal', 'mirror']` exchanges top and bottom, while `vertical` exchanges left and right. Use `['filter', 'CL1.1', 'CL3.3', 0, 'rotate']` to aim CL3.3 directly right of CL1.1. Specify the final direction in signed multiples of 5° counterclockwise from the right. The engine computes the turn at full precision. The local drawing turns as a unit, with a separate extension to the grid for each off-grid connection. Only the extension changes angle if needed to stay within 40 SVG units. Labels stay upright.

Paths and nodal require components, `out`, then optional crossovers, alignments and group operations in that order. Both can route to measurement ports declared in `annotations` on a closed drawing. Unknown schematic options produce an error. Paths, nodal and cascade share wire markers, a grid-rounded 40-unit margin, `graph.nodeNumbers`, label bounds and wire endpoints (`from`, `to`). Cascade retains stage connections and construction metadata.

For a rotated multiport group, you can omit the outside connections of tapped output rails when each rail has one remaining terminal inside and one outside. Keep the junction sentences. The layout prefers left-to-right flow where the leads permit it. If the rotated group blocks a horizontal exit or the runs crowd together, the solver can use the rotated lead directions. An explicit route fixes the direction and can leave a dashed drawing if the connections cannot fit.

For parallel straight connections between groups, the transformed bounds of the adjoining groups and projecting port leads set the minimum separation between exits. No extra center alignment is required. Map the spacing constraint into the group's local axes before reflection or a multiple of 90 degrees. Preserve a centered junction while widening the arms. Branch compaction must respect this minimum separation. An obliquely rotated group keeps its internal dimensions. Distributed ground symbols belong to their connected loads during layout. The original electrical ground label is restored after indexing each group's wires.

Use a named description object, followed by a separate call and assignment, as in the worked example. `mySchematicSVG` names the returned schematic API object; that variable name does not make the result a raw SVG string.

The two basic signatures are:

```js
// Drawing-input route
var mySchematicSVG = nP.schematic(mySchematic, options);

// Existing nPort-input route
var networkDrawing = nP.schematic(network, options);
```

Drawing input requires no `global.fList`, `tList`, source waveform, nPort construction, or electrical simulation. A token such as `R1=R` looks up canonical artwork; it does not execute `nP.R()`. Parenthesized content supplies display text rather than constructor arguments.

| Input to `nP.schematic()` | Layout source |
| --- | --- |
| Drawing object with `paths` and optional second argument `{annotations}` | The author supplies the wiring and direction statements. |
| `nodal()` network with direction or alignment hints | The renderer reads the existing connections and hints and uses the same path layout engine. |
| `nodal()` network without hints | The renderer uses shape groups, an explicit shape option, or automatic layout. |
| `cascade()` network | Two-port stages run from left to right in cascade order. |

In a hinted nodal network, route strings follow the component's node list. A [from-to sentence](#from-to-wire-sentences) names both terminals. An approach such as `T1.2 right corner down` identifies the entry terminal and its one turn. Both `paths` and hinted nodal networks accept alignment rows with the verb last. In these rows, a designator by itself refers to the symbol center and a designator with a terminal number refers to that terminal. In `nodal()`, place alignments after the `out` row.

The nPort route reads the network's actual connection metadata. Both cascade views draw each nodal stage as a block. Draw the nodal network separately to see its designators, node numbers and route sentences.

The inputs share the drawing graph and SVG facilities. The authoring parser and layout work on data. Browser mounting and toolbar actions happen after the drawing is built.

## Ordinary component lines

Use one line per component to put its layout hint in the same position as a named `nodal()` row.

```js
paths: [
  'T1, Tee 10 1 2, T1.2 right mirror',
  'S1, Short 10, S1.1 up',
  ['out', 1, 2]
]
```

The commas separate the designator, the symbol with its terminal nodes, and the approach hint. The nodes follow terminal order. Name the entry terminal in the hint when it differs from terminal 1. Parentheses on a symbol name supply display text. The `out` row gives port numbers in node-list order. Open end wires determine which side the port labels appear on. Keep the required `out` row and use port annotations to choose a port number, side, or reference node explicitly.

The original route-first sentences can still put one component on a line:

```text
startingNode direction instanceName=symbolName endingNode
```

For example:

```js
[
  '1 right R1=R 2',
  '2 right R5=R 3',
  '3 right corner down R6=R 4'
]
```

The two-terminal shorthand assigns terminal 1 to the starting node and terminal 2 to the ending node. Component instance names are independent of their symbols: `Rin=R` selects the same resistor artwork as `R1=R`.

A compound symbol remains one component instance:

```js
'1 right RL1=seSeRL 2'
```

The existing `seSeRL` artwork contains a resistor followed by an inductor. Its internal R-L connection is part of that symbol, not another numbered external node.

One path string can place several two-terminal components. An omitted continuation direction follows the previous component's exit lead:

```js
'1 right R1=R 2 R5=R 3 right corner down R6=R 4'
```

Each separate component line supplies its own approach directions. One component per line makes review, terminal assignment, and component-specific options easier.

## Values and control expressions

An optional parenthesized caption follows the symbol name:

```js
'2 right R5=R(75 ohm) 3'
'10 up G1=VCCS(gm * Vcontrol) 11'
```

The general ordering is:

```text
name=symbol(optional display text)[optional terminal list]
```

Everything inside parentheses is display content. It is not evaluated as JavaScript, converted into S-parameters, or used to solve the circuit. The parser preserves spaces within it. The renderer centers the instance name above the value. A resistor caption of `5670 ohm` displays as `5.67K` below the designator. An instance without a value uses one line.

The value is optional. A source control expression identifies what the drawing illustrates; numerical source behavior will be defined separately.

## Explicit terminal-to-node assignments

For a multiport symbol, list the component terminal numbers in brackets and then list their corresponding circuit nodes:

```js
'1 right T1=Tee[1,2,3] 10 1 2'
```

| Tee terminal | Circuit node |
| --- | ---: |
| 1 | 10 |
| 2 | 1 |
| 3 | 2 |

The leading node 1 identifies the approached terminal: Tee terminal 2. `right` guides the approach from the left. Every terminal is assigned once. There is no additional `; 1=10` suffix because the full lists already supply that assignment.

These are independent examples, not rows of one circuit:

| Symbol | Component line |
| --- | --- |
| Tee | `'1 right T1=Tee[1,2,3] 10 1 2'` |
| Microstrip tee | `'1 right T1=mtee[1,2,3] 10 1 2'` |
| Four-terminal tee | `'1 right T1=Tee4[1,2,3,4] 10 1 11 2'` |
| Coupled transmission line | `'1 right CL1=Tclin[1,2,3,4] 1 10 2 11'` |
| Microstrip coupled line | `'1 right CL1=mclin[1,2,3,4] 1 10 2 11'` |
| Autotransformer | `'1 right AT1=trfAuto[1,2,3] 1 2 3'` |

The same full form handles polarity and terminal order on a two-terminal source:

```js
'4 down corner left corner up Vin=V(1 Vrms)[1,2] 1 4'
```

The leading node 4 approaches terminal 2; terminal 1 is node 1. Passing through Vin reaches node 1, so the path closes there. Ending at node 4 instead would assign both source terminals to the same node. Direction alone must never silently reverse an explicit terminal assignment or voltage polarity.

## Directions, automatic rotation, and mirror

The direction words are `right`, `left`, `up`, and `down`.

Put `corner` between perpendicular directions. In `4 down corner left corner up Vin=V[1,2] 1 4`, the return route travels down, left, then up to approach Vin. The last direction before a component is its approach direction.

Drawing objects and hinted networks validate the resulting route against the declared direction sequence before drawing it. Each `corner` produces one turn. If straight segments from different nodes overlap or touch end to end on the same line, the path error identifies the two wires so the author can revise the directions.

In an open series chain with from-to routes, straight segments can lengthen beyond 40 units when the initial layout collides. The engine leaves room for the inner wires and measured symbol bodies while preserving explicit corners and alignments. The same directions can describe a single turn or a multi-turn spiral.

A series branch that leaves a junction through one corner can move as a unit along the direction of its first leg. The engine tries the minimum 40-unit leg first, then tests longer legs for symbol and wire clearance. The second leg, the downstream wire lengths, and the alignments across the direction of movement are preserved. An explicit alignment to the rest of the circuit in the direction of movement fixes the branch's position.

The interpreter rotates the complete canonical symbol in 90-degree steps so that the assigned approach terminal accepts that path direction. Numbered terminals and polarity marks stay attached to their original geometry. For a coupled line, its canonical terminal offsets can make the following connection step upward or downward; the symbol is not stretched or renumbered to erase that offset.

The optional `mirror` keyword reflects a component across its approach axis:

```js
'1 right CL1=Tclin[1,2,3,4] 1 10 2 11 mirror'
```

| Approach | Effect of `mirror` |
| --- | --- |
| `right` or `left` | Exchanges above and below |
| `up` or `down` | Exchanges left and right |

For the initial form, place this component-specific option at the end of its component line. An independent `rotate90` command and separate horizontal/vertical flip commands are not part of this agreed first version. Rotation is inferred from the selected terminal and approach; `mirror` selects the other reflected arrangement while preserving that approach.

## Joins, branches, and open ends

Electrical connections use numbers or case-sensitive names. Repeating a node label joins the corresponding terminals, even when their physical coordinates differ. A source or final return to the starting node is not required.

For example, this tee introduces a terminated downward branch:

```js
[
  '1 right T1=Tee[1,2,3] 10 1 2',
  '10 down C1=C 11',
  '11 down S1=Short'
]
```

`Short`, `Open`, `Load`, and `mvgnd` are one-terminal endings when selected from the canonical catalog. A path to one of them has no second terminal/node assignment.

A drawing may have open external connections, explicit termination symbols, branches, parallel paths, or loops. Completeness means accounting for its declared connections and terminals. It does not mean inventing a source, load, termination, or closing wire.

Each instance is declared once. `R1=R` and `R2=R` draw two separate components using the same symbol. Repeating a declaration of R1 produces an error. Reusing the same nPort object in several circuit occurrences remains a separate feature of the existing nPort input route.

Component-terminal references such as `T1.1` are available for alignment and annotation targeting. Ordinary electrical path connections continue to use node numbers, as in `10 down C1=C 11`.

List the paths in the order you would trace the circuit from its input or source. The parser collects the declarations and then resolves the connections by node number.

## The box model behind the drawing

The interpreter turns the engineer's electrical connections and directions into component and interconnect boxes.

- A component's canonical body and pins belong to its component box.
- Straight interconnect boxes run horizontally or vertically.
- Corner boxes make 90-degree wire turns.
- A straight wire separates connected component boxes and separates an external port from a component.
- A corner joins straight wire boxes and never connects directly to a component.
- Terminals, component anchors, wire points, and node markers use the shared 10-unit placement grid.
- Symbols rotate by quarter turns and keep their canonical dimensions.
- The drawing and viewBox expand or translate to accommodate upward/downward paths; they must not clip a path because it extends beyond the starting origin.

For the upper-left connection in Figure 1, the internal sequence is:

```text
Vin's box → wire box (●1) → corner box → unmarked wire box → R1's box
```

All three interconnect boxes belong to electrical node 1. A node identity can occupy several geometry boxes; it is not a single grid coordinate.

### Numbered markers

The following describes the current marker placement. The proposed rule fixes the marker to the first wire of the run.

Each electrical node receives one numbered marker. On a cornered connection, prefer the straight wire immediately before its first corner in the route direction. Place the dot near that wire's midpoint, snapped to the grid, and move it along the wire to clear terminals and crossings. If the entire incoming lead is unusable, use another clear straight segment of the same node. Branch selection uses a stable route order. Straight connections retain their midpoint markers.

The corner and remaining straight segments have no additional numbered markers. Actual junction dots, external-port dots, and optional component-terminal dots are separate visual markers and introduce no new electrical nodes.

Turns inside a tee or physical bend symbol are component geometry. A physical bend retains its two distinct terminal connections. The current branchline examples use tee symbols at their square corners, with straight arm connections; the corner-wire marker rule therefore leaves those examples unchanged.

### The earlier two-loop example

```text
                 2        3
        ┌──[R1]──●──[R5]──●──┐
      1 ●        │           │
       (V1)     [R2]        [R6]
      6 ●        │           │
        └──[R3]──●──[R7]──●──┘
                 5        4
```

This has six nodes. The earlier label A denotes node 2, joining R1/R2/R5; B denotes node 5, joining R2/R3/R7. Each three-way junction has one node identity and its own junction marker. Each outer cornered connection has one numbered marker shared by its wire segments.

To obtain Figure 1, remove R2's branch and replace R3/R7 with a continuous lower return wire. Former nodes 4, 5, and 6 then merge into one electrical node, labeled 4. The return wire includes both lower corners and rises to Vin. Deleting that return wire would produce a different, open circuit.

## Spacing, alignment, and crossings

Automatic spacing measures canonical symbol dimensions, wires, and required clearance. It should accommodate unequal arm lengths and multiple component counts without asking the engineer to enter pixel coordinates. Explicit alignment instructions can express required relationships:

```js
['T1.1', 'T2.1', 'alignX']
['Vin.1', 'R6.1', 'alignY']
```

`alignX` assigns the same horizontal coordinate. `alignY` assigns the same height. The row takes component centers or terminals. The earlier verb-first string form remains available for terminal references.

Different electrical node identities remain separate at a wire crossing. Render a visible gap rather than a junction dot. Shared node identities represent one electrical connection. Drawing a crossing or corner must never create a new electrical node number.

Write `[36, 21, 'cross']` in `nodal()` or `paths` when wire 36 should pass
under wire 21. Put it after the output row and before alignment rows. The
perpendicular wires must already meet at exactly one crossing. Their routes
and node identities stay intact.

These are shared language/interpreter operations. Adding an RF drawing should not require a dedicated JavaScript matcher or placement callback for that circuit.

## Annotations

Annotations add explanatory artwork after the circuit geometry has been established. They do not create sources, components, or electrical connections. Placement should avoid symbol bodies, wires, and other labels.

### Labels

```js
{type: 'label', node: 2, label: 'V1', position: 'above'}
```

The text is a voltage label at node 2 in the worked example. It does not declare another component merely because its text starts with V. The voltage's common reference is node 4 in that figure; the label itself performs no measurement or calculation.

### Arrows

```js
{type: 'arrow', node: 2, toward: 'R5', label: 'I1', position: 'below'}
```

The arrow follows the wire approaching R5. Use the general name `arrow`; the label supplies its physical meaning. For the series DUT, arrows at nodes 2 and 3 both point toward R5, establishing the S-parameter current-reference convention.

### Enclosing rectangles

```js
{
  type: 'rectangle',
  around: 'R5',
  extendTo: {node: 4, segment: 'bottom'},
  style: 'dotted',
  padding: 20
}
```

The left, right, and top boundaries follow the bounds of R5 and its component caption, plus padding. The lower boundary extends below node 4's bottom horizontal wire. This encloses the portion of that wire beneath R5, rather than expanding the rectangle to surround the whole return net. Cornered routes retain one node identity throughout; `segment: 'bottom'` selects geometry, not a new node.

### External ports and reference conductors

```js
{type: 'port', number: 1, node: 45, side: 'left'}
{type: 'port', number: 2, node: 1, side: 'right'}
```

These examples display Port 1 at node 45 and Port 2 at node 1. The two numbering systems are independent. If the reference conductor is explicitly drawn, include it:

```js
{type: 'port', number: 1, node: 2, reference: 4, side: 'left'}
```

This identifies port 1 as node 2 relative to node 4. A port annotation adds no extra electrical node or terminating component. In the nPort-input route, the network's actual external-port ordering remains authoritative.

### Placement defaults

Circled node numbers have first choice of space near their wire dots. Drawing objects and hinted networks use the same top-to-bottom, left-to-right order for number and caption placement. The engine then places component captions in clear space around the numbers and enclosure borders. When captions crowd each other, it checks nearby positions for more space between them. The two caption lines share a center, and clearance uses the full height and the width of the wider line. Numeric resistor, inductor and capacitor captions follow the same `significantDigits` setting for both inputs.

Component names and values belong above horizontal symbols or beside vertical ones. Voltage labels and arrows belong beside their target wires. Rectangles derive their bounds from their target geometry and padding. Optional label/arrow `position` values are `above`, `below`, `left`, and `right`; placement remains grid aligned and avoids collisions. External-port `side` guides port-label placement. Related voltage labels, current arrows, and port labels keep common baselines. Circled node numbers share a baseline when every member can stay within one placement step of its nearest clear position. A crowded group can split so each number stays near its own dot. Grouping uses annotation roles and geometry. Ordinary annotations require no coordinates.

## Explicit wires and corners

Drawing objects and hinted networks use the same rules. Symbol placement and routing come first. Each straight segment starts with a minimum of 40 drawing units. For a one-corner connection to a one-terminal part with no authored alignment, the engine searches for the shortest pair of legs that clears the symbols and wires already placed. Rotated and mirrored connections use the same rule. Caption length, node labels, arrows, port labels and enclosures affect annotation placement after the wiring is fixed.

In an explicit drawing, compatible terminals on the same node can be joined by a straight wire. With from-to sentences, the direction established by an authored route also carries through subsequent compatible terminals. Write each turn with `corner`. A wire that still needs a route stays open in the partial preview.

A **node wire** is one straight horizontal or vertical SVG line. Successive wires within a run meet at a corner. A symbol separates the runs connected to its terminals. Between two connected symbol terminals there must be at least one node wire. A continuous, unbranched run with **N wires has N − 1 corners**. Its wires and corners belong to the same electrical node.

Write `corner` between perpendicular directions. In `1 up corner right R1=R(50 ohm) 2`, node 1 runs up, turns once, then runs right into R1. A single direction is one straight wire. If two approach statements share the same node, their first wires must meet along a straight line.

Paths preserve the written turns or report a path error. The engine supplies lengths and positions. `1 right R1=R(50 ohm) 2` reports a conflict with Vin's upward-facing terminal.

Placing the node marker strictly on the first wire in the written direction remains a proposal. The current behavior is described under [Numbered markers](#numbered-markers).

## From-to wire sentences

Keep one row per component. List its nodes in terminal order, then write any wire sentences that start on that component. Read each sentence as you trace it on the sketch. Start at the first terminal, follow the directions in order, and stop at the last terminal. A row can have zero, one, or several sentences. A sentence describes drawing direction. The terminal order and the connected node still define the electrical connection.

### Three distinct parallel lanes

In `paths`, append each sentence as another comma-separated field in the same component string.

```js
var description = {
    paths: [
        'X1, Tee4 1 4 3 2, X1.4 down corner right R1.1',
        'R1, R(50 Ω) 2 5, R1.2 right corner up X2.2',
        'L1, L(5 nH) 3 6, L1.1 left X1.3, L1.2 right X2.3',
        'C1, C(1 pF) 4 7, C1.1 left corner down X1.2',
        'X2, Tee4 8 5 6 7, X2.4 up corner left C1.2',
        ['out', 1, 8]
    ]
};

var drawing = nP.schematic(description);
```

In `nodal()`, append the exact same sentences as strings after the nodes. Each sentence gets its own array entry.

```js
nP.global.fList = [1e9];

var tee4 = nP.Tee4();
var r1 = nP.R(50);
var l1 = nP.L(5e-9);
var c1 = nP.C(1e-12);

var network = nP.nodal(
    ['X1', tee4, 1, 4, 3, 2, 'X1.4 down corner right R1.1'],
    ['R1', r1, 2, 5, 'R1.2 right corner up X2.2'],
    ['L1', l1, 3, 6, 'L1.1 left X1.3', 'L1.2 right X2.3'],
    ['C1', c1, 4, 7, 'C1.1 left corner down X1.2'],
    ['X2', tee4, 8, 5, 6, 7, 'X2.4 up corner left C1.2'],
    ['out', 1, 8]
);

var drawing = nP.schematic(network);
```

All six internal wires have a sentence on one of the five component rows. The second sentence on L1 explicitly describes node 6. `out` assigns port 1 to node 1 and port 2 to node 8.

### Route checks and port leads

- In a from-to drawing, infer an omitted destination only when exactly one other terminal or port shares the node. Keep the completed directions and draw the wire dashed while a turn or terminal reference is unfinished. An explicit complete sentence takes priority over an unfinished reverse sentence. Preserve approach semantics for drawings made entirely of approach hints.

- Resolve both terminal names after reading every row. Write the sentence on the starting terminal's component row. Both terminals must share one node. A sentence pointing to incompatible electrical endpoints reports an error.
- Infer straight continuations from already oriented leads when directions and geometry permit. With no route sentence in a drawing object, the first port can start a straight layout. Show a partial preview when an internal route is unresolved. Report the node and terminals, for example “Next wire: L1.2 to X2.3 (node 6).”
- Treat equivalent reversed sentences as one wire. `L1.2 right X2.3` and `X2.3 left L1.2` agree. If same-node sentences disagree or specify directions that cannot be drawn, try a dashed route.
- Each `corner` joins two perpendicular straight segments. The renderer chooses segment lengths and keeps each wire end clear of other nodes. For a dashed wire, first try the recognized direction words in order, using extra bends where needed while respecting the actual terminal directions. If those legs cannot fit, use a safe dashed route. Different wires may cross through the interiors of both straight segments. Leave a route unresolved if it cannot be drawn safely.
- `out` defines the external port numbers and nodes and supplies straight port leads by default. A lead with a turn needs a sentence on the component row, such as `X2.3 up corner right port 2` in the three-way Wilkinson. The port number in the sentence refers to the existing `out` entry.
- To reflect a component, add a field such as `'CL2.1 mirror'` on the CL2 row. The numbered terminal sets the reflection axis. Use the same alignment and crossover rows as in drawings with approach hints.
- Use one routing grammar throughout a drawing. A `nodal()` call with no layout fields uses automatic layout. In a drawing object, `R1.1 left open` gives a wire an unlabeled free end. Use an `Open` symbol for a termination in an analyzed network. Put a Tee symbol at a junction in a from-to drawing. Drawing objects with bare junctions can use the approach grammar. A port annotation on an existing wire remains an annotation.

### Converting an existing drawing

Remove the approach hints. Start with one route on each symbol row, with that symbol's terminal first. Track the wires those sentences cover, then add a route for each wire still uncovered. If both ends describe the same wire, the two sentences must agree. Keep the original terminals, node labels, turns, alignments, crossovers, and external port order.

## Proposed shared schematic and analysis input

The proposed object has two fields. Keep annotations in the separate drawing options. Define the electrical components first.

| Field | Contents |
| --- | --- |
| `components` | Required. Named nPort objects created by the constructors. Several placements can reuse the same object. |
| `paths` | Required. Sentences that place components, wire their terminals, place external ports, and constrain the drawing. |

In a sentence such as `11 right R1=r1 6`, `R1` is the schematic designator and `r1` is the name in `components`. The constructor supplies the electrical model and symbol. The paths supply the connections once, for both drawing and analysis. A two-terminal part defaults to entry terminal 1 and exit terminal 2.

### Complete proposed object

This example records the proposed syntax, including all seven layout verbs. The inline port statements, component bindings, and additional path statements still require implementation. The transistor serves to illustrate terminal wiring. The directions illustrate the statements and should be checked against symbol geometry under the explicit-route rules.

```js
nP.global.fList = [1e9];

var r1 = nP.R(75);
var r2 = nP.R(50);
var tee = nP.Tee();
var q1 = nP.NPN();
var ground = nP.Short();

var drawing = {
    components: {r1, r2, tee, q1, ground},

    paths: [
        'port 67 right 11',
        '11 right R1=r1 6',
        '6 right T1=tee[2,3] 7 mirror',
        '7 right corner down port 45',

        'T1.1 up 9',
        '9 up R2=r2 10',
        '10 up corner left bend B1',
        'B1 down Q1=q1[1]',

        'Q1.2 right 12',
        '12 right port 3',
        'Q1.3 down 0',
        '0 down S1=ground',

        [10, 6, 'cross'],
        'alignX T1.1 R2.1',
        'alignY R1.2 T1.2',
        'portOrder 67 45 3'
    ]
};

var options = {
    annotations: [
        {type: 'label', node: 11, label: 'Input', position: 'above'},
        {type: 'arrow', node: 10, toward: 'R2.2', label: 'Branch current', position: 'left'},
        {type: 'rectangle', around: 'R1', style: 'dashed', padding: 20}
    ]
};
```

| Sentence | Engineering meaning |
| --- | --- |
| `port 67 right 11` | Place the external port box to the left of node 11. The direction runs from the port toward the circuit. |
| `7 right corner down port 45` | Start at node 7 and place the external port after the rightward and downward run. The path supplies the port placement. |
| `6 right T1=tee[2,3] 7 mirror` | Enter the tee at terminal 2 and leave at terminal 3. Reflect the tee across the approach line. |
| `T1.1 up 9` | Route a branch from the tee's common terminal to node 9. Spell out the terminal even when only one remains free. The same convention can address multiple branches on a four- or five-terminal tee. |
| `10 up corner left bend B1` | Route wire 10 to a named bend box. The continuation from B1 remains on node 10. |
| `B1 down Q1=q1[1]` | Place the transistor by approaching terminal 1. Its other terminals get their own sentences. |
| `[10, 6, 'cross']` | Draw wire 10 under wire 6 at their existing crossing. |
| `Q1.3 down 0` and `0 down S1=ground` | Draw node 0 as the wire from the emitter to the ground symbol. The short supplies the ground connection. |
| `portOrder 67 45 3` | Assign solver positions 1, 2, and 3 to the given labels. Transmission from the port labeled 67 to the port labeled 45 is `s21`. |

The annotation fields carry over from the current drawing syntax:

| Annotation `type` | Required fields | Optional fields |
| --- | --- | --- |
| `label` | `node`, `label` | `position` |
| `arrow` | `node`, `toward`, `label` | `position` |
| `rectangle` | `around` | `style`, `padding`, `extendTo` |

For a rectangle, `style` is `solid`, `dotted`, or `dashed`. Use a positive multiple of 10 drawing units for `padding`. To extend the enclosure to the bottom wire of a node, supply its `node` and set `segment` to `bottom` in `extendTo`.

The intended calls are `nP.schematic(drawing, options)` and `nP.nodal(drawing)`. The latter would turn the paths into component rows in public terminal order and an `out` row in solver port order. The current analyzer already accepts that electrical information in the original 2018-style call:

```js
var network = nP.nodal(
    [r1, 11, 6],
    ['out', 11, 6]
);
```

This is enough for the two-port S-parameters of the single series resistor. In the five-mesh conversion check, reconstructing the current component and node rows from the drawing gave the same one-port `|S11|` of 0.98644779 at 1 GHz and the same DC voltage and current for each resistor. Generated DC placement labels depended on row order, so the comparison used resistor identity.

A compound nPort can occupy one placement and remain one electrical row. Displaying its internal components would require their topology and designators. Building the internals as separate electrical parts has different costs. Three series parts add two internal node labels. Three parallel branches between two external leads require two four-terminal junctions and six branch connection labels in the current `nodal()` format.

### Port returns and remaining syntax decisions

Ordinary S-parameter ports use the signal nodes. For a DC port voltage defined against a particular return node, the proposed forms are `port 67 return 0 right 11` and `7 right port 45 return 0`. A return declaration identifies a reference and draws no extra wire. A DC circuit with its own sources and ground connection can already obtain its reference from a wired `Short()` without adding `return` to each external port.

The default solver ordering for arbitrary port labels is still open. The proposal also needs a rule to identify a specific crossing if two wires cross more than once, and a form for using a named bend as an alignment target. Wire and bend placement should remain independent of the electrical node list.

## Checking a schematic against a sketch

A sketch describes both the connections and their placement. Record the symbols that share a row or column, the terminals where branches leave, and the turns along each run. `right corner down corner right` records two corners on one node. Alignment captures which features have to line up. An obstructed explicit run reports a conflict if the layout cannot preserve its directions.

Check the finished drawing against the original sketch at two levels. First compare the overall arrangement. Then trace each wire from terminal to terminal in both drawings and compare its turns, crossings, and junction dots. A connectivity or analysis check alone cannot verify that the drawing follows the sketch. If the requested route and the rendered route differ, identify the difference before handing back the drawing. This check applies whether the engineer or an agent writes the paths.

In the five-mesh exercise, the drawing improved once the paths recorded the corner sequences and the intended rows and columns. The earlier render looked plausible on its own while differing visibly from the reference sketch. A successful render needs to pass the comparison with the supplied sketch as well as the electrical check.

## Canonical sources and separate source behavior

The seven source drawings are in [schematics/symbols](../../schematics/symbols/). The numerical `V` and `paV` constructors are registered under `constructors`. Drawing-only names are registered under `sourceSymbols`.

| Symbol name | Body | Marking and meaning |
| --- | --- | --- |
| `V` | Circle | `+`/`−`, terminal 1 positive relative to terminal 2 |
| `paV` | Circle on a shunt branch | Ports 1 and 2 share the node at the source’s positive terminal. The negative terminal is grounded. |
| `I` | Circle | Arrow from terminal 2 toward terminal 1 |
| `VCVS` | Diamond | Voltage-controlled voltage source; `V = Av × Vc` |
| `VCCS` | Diamond | Voltage-controlled current source; `I = gm × Vc` |
| `CCVS` | Diamond | Current-controlled voltage source; `V = rm × Ic` |
| `CCCS` | Diamond | Current-controlled current source; `I = Ai × Ic` |

The floating sources have electrical terminal 1 above terminal 2, with 20-unit pins and the same grid, fonts, colors, and rotation rules as the rest of the library. Dependent sources have two drawn output terminals; the model separately identifies the controlling voltage or current. In a concrete drawing, the caption can name that control expression. Reference captions are not numerical model definitions.

Drawing syntax still selects geometry without calling numerical constructors. The separate `nP.V()` implementation in `src/np-nport/src/sources/V.js` returns a two-port nPort with a DC voltage-source descriptor and explicit incremental S/noise rows; its terminal order matches this artwork. `I()`, `VCVS()`, `VCCS()`, `CCVS()` and `CCCS()` remain unimplemented numerical APIs. Future source implementations must describe their DC equations and public terminal/control references explicitly. See [DC analysis](../analysis/dcAnalysis.md) and [Dependent sources and a MESFET model](../planning/dependentSourcesAndMesfet.md).

## Validation and errors

Validation should check known symbol names, unique instance declarations, matching terminal/node lists, valid canonical terminal numbers, the assigned approach terminal, resolvable annotation/alignment targets, unique external port numbers, and compatible geometric constraints. The validator must distinguish an intentional open ending from an unresolved or missing terminal assignment.

Errors should identify the path line and problem, for example:

```text
Path line 3: Tee4 requires four terminal assignments; received three.
```

Do not guess a replacement symbol, change a terminal number, or silently invent a connection to make an invalid description appear to work. The public `schematic()` should follow its current error-boundary behavior: display a useful error, return it through `.error`, and allow downstream JavaScript to continue. It must not present a successful-looking partial drawing after a connection failure.

## SVG and the returned API

The drawing mode returns the same kind of schematic API object as the nPort route. `drawing.svg` is the mounted SVG DOM element; `drawing.svgText` is the self-contained SVG string. Save SVG downloads that string as `schematic.svg`. The string represents the original rendered geometry independently of the current Fit drawing scale. The result contains `svg`, `svgText`, `graph` and `error`. On failure the first three fields are null and `error` describes the problem.

SVG output should preserve vector symbols, wires, dots, text, arrows, and enclosing rectangles. Related elements should be grouped by component/annotation so Inkscape can select and edit them. Embed canonical geometry rather than linking remote artwork or rasterizing the schematic. PNG copying remains a separate output operation.

## Audit against the current shape examples

The design was checked against 42 normally rendered drawings in nine [shape harnesses](../../examples/index.html). The optional deliberate crossover-error demonstration in `parallelComposition.html` is separate from those 42 drawings.

| Harness | Drawings | Required language coverage |
| --- | ---: | --- |
| `series.html` | 4 | Two-terminal chains, physical bends, upstream network blocks |
| `ladder.html` | 2 | Tee terminals, downward branches, one-terminal endings |
| `bridgedT.html` | 5 | Three-/four-terminal junctions, bridges, rejoining paths |
| `branchline.html` | 4 | Rectangular loops, shared arms, four external ports |
| `edgeCoupledFilter.html` | 5 | Four-terminal sections, staircases, terminations, reflection |
| `powerDivider.html` | 7 | Multiple branches, unequal arms, composed sections |
| `powerCombiner.html` | 7 | Reflected layouts, transformer terminals, multiple inputs |
| `groupedNetworks.html` | 4 | Connected sections, separate occurrences, dot-display options |
| `parallelComposition.html` | 4 | Parallel/nested tracks and separate outputs |

The object can contain the information these cases need. This is a coverage/design assessment, not evidence that an authoring parser already renders them. Multiport terminal assignments, mirrored geometry, alignment, distinct external-port/node numbering, and true junction versus crossing handling are necessary shared operations.

## Implementation and current limits

`schematicInputParser.js` parses data without executing constructor functions or caption text. Instance names start with a letter or underscore and may contain letters, numbers, underscores and hyphens. Symbol names are case-sensitive catalog names, resolved through generated `schematicDrawingSymbols.js`. Spaces within grouped values and terminal lists are retained. Numeric nodes must be safe integers. Node 0 has no implicit ground meaning. Use plain names such as `bias` or double-quoted names such as `"RF out"` and `"2"` in path strings. Use the matching JavaScript string in array rows and annotations. `['out']` declares no external ports. An approach node must identify exactly one terminal on its component. Duplicate declarations, incomplete terminal maps and unknown references are rejected. Captions are XML-escaped when rendered; `ohm`/`ohms`, `Vrms` and space-delimited `*` have display-only substitutions. There is no expression evaluator or arbitrary SVG input.

The authoring registry includes symbols with bundled runtime geometry. The canonical-only `lpfGen`, `PN`, `waveform`, `bitErrorRate`, `FFT` and `invFFT` drawings still need runtime bounds/lead descriptors before they can be selected by this input mode. Their existing numerical APIs are unchanged. Adding those descriptors is a symbol-data extension, not a new drawing-language matcher.

`schematicInputLayout.js` determines quarter-turn poses from canonical lead directions, builds per-axis equalities and minimum-separation constraints, and invokes `schematicInputConstraints.js` to solve them. Clearance between component boxes is resolved with the same constraints. Stable instance-name order keeps placement deterministic once the approaches are resolved. Drawing objects and hinted networks use the same router. It may vary straight segment lengths to clear artwork while preserving the specified turns. Existing wire/corner box generation and final node-marker selection are reused. Raw multi-terminal wire nodes use a common junction point. Incompatible placement or clearance constraints produce path errors.

`schematic.js` shares graph finalization, SVG and browser controls between the input routes. `schematicInputAnnotations.js` adds labels, arrows and rectangles and clears text away from enclosing boundaries. Arrow targets may name a component or a terminal, for example `toward: 'T1.1'`. Rectangle `segment: 'bottom'` uses the lowest horizontal height on its target node. Node numbers, port labels, voltage labels and arrows are jointly placed in aligned groups around the fixed component captions and rectangle borders; annotations do not alter electrical connections. Port annotations on an existing wire share the finalized marker position; ports at open ends retain their endpoint position. Drawing input uses its own directions/mirror/alignment and rejects nPort-only shape/block-view/whole-drawing-flip options.

The browser harness has six cases: Figure 1 with all annotations, an open-ended series network, a tee with a terminated branch, a coupled section, its mirror and a resistor ring. Automated checks additionally exercise a rectangular tee/line loop, raw three-way wire junctions, declaration-order invariance, safe captions, terminal-targeted arrows and invalid inputs. More crowded compositions, ambiguous annotation targets and longer repeated networks need broader authoring fixtures. Those should exercise the general solver and routing operations, not introduce circuit-specific helpers. The separate nPort regression suite remains applicable to the unchanged input route.

The multi-network collection signature remains a separate API decision. The pure `schematicSvg()` and `schematicGraph()` helpers accept drawing input as well as nPort input, including in the restricted plugin bundle. The mounted `schematic()` call and Save SVG control still require a browser; DOM-free generation belongs in those pure helpers.
