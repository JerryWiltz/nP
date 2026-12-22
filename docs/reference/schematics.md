<!-- Modified: 2026-12-21 -->

<script setup>
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

const boxMount = ref(null)
const bundleUrl = withBase('/nP.js')

function drawBoxes() {
  if (!boxMount.value) return
  const drawing = {
    paths: [
      'R1, R(15 Ω) 1 2, R1.2 right corner down R2.1',
      'R2, R(15 Ω) 2 3, R2.2 down port 2',
      ['out', 1, 3]
    ]
  }
  window.nP.schematic(drawing, { showBox: true, mount: boxMount.value })
}

onMounted(() => {
  if (window.nP) {
    drawBoxes()
    return
  }
  const script = document.createElement('script')
  script.src = bundleUrl
  script.onload = drawBoxes
  script.onerror = () => {
    if (boxMount.value) boxMount.value.textContent = 'Unable to load the schematic preview.'
  }
  document.head.appendChild(script)
})
</script>

# Schematics

**Signature**

```js
nP.schematic(
    input,
    options
)
```

This function draws an SVG in the browser and returns the drawing and its geometry. The second argument is one optional settings object.

| Input | How the drawing is laid out |
| --- | --- |
| No arguments | `nP.schematic()` draws the built-in example. |
| A drawing object with `paths` | Draws the symbols and routes you describe. A drawing object needs no frequency grid or electrical analysis. |
| An nPort from `nodal()` with route sentences or approach hints | Uses the network's electrical connections and your drawing directions. |
| An nPort from `nodal()` with ordinary or grouped rows | Uses the same starting layout as `paths`. Group names organize rows without selecting a layout. |
| An nPort from `cascade()` or chained `.cas()` | Draws stages in order. Detail and block views control how completed stages appear. |
| A single drawable nPort | Draws the component and its exposed ports. |
| `{transmitter, circuit, receiver}` | Draws a signal path around a two-port cascade. The transmitter is a `mod()` result, and the optional receiver is a `demod()` result. |

## The box

A box is a space reserved for one piece of the schematic. It can hold a component symbol, a straight wire, a corner, a junction, or an external port. The box itself is invisible unless you set `showBox: true`.

Straight wire boxes run horizontally or vertically. A corner joins two perpendicular segments. A single electrical node can run through several wire and corner boxes and still have just one numbered marker. A tee's junction dot comes from its symbol and terminal connections.

<figure>
  <div ref="boxMount"></div>
  <figcaption>With <code>showBox: true</code>, the blue outlines show the boxes around the two resistors, the straight wires, and the corner.</figcaption>
</figure>

## Drawing object

A drawing object has one property, `paths`. Write at least one component path line, then exactly one `out` row. Follow it with any crossovers, then alignments, then group operations. The parser checks this order in both paths and nodal. Pass [annotations](#annotations) in the second argument to `nP.schematic()`.

A **path line** declares a designator, a symbol, and the nodes in terminal order. It can contain zero or more **route sentences**. In `nodal()`, a named **component row** uses the same terminal order and places each route sentence in its own trailing string.

| Part of the drawing | Path line or component row |
| --- | --- |
| Drawing object | `'R1, R(15 Ω) 1 2, R1.2 right corner down R2.1'` |
| `nodal()` | `['R1', r1, 1, 2, 'R1.2 right corner down R2.1']` |
| Declaration with an inferred continuation | `'R2, R(15 Ω) 2 3'` or `['R2', r2, 2, 3]` |

Designators must be unique and start with a letter or underscore. Digits, underscores, and hyphens can follow. Symbol names are case-sensitive. Paths accept signed safe integers and nonempty string names. Names are case-sensitive. In a path line, write simple names directly and put double quotes around names containing spaces, commas or numbers alone. In JavaScript arrays and annotations, use ordinary JavaScript strings. As in [nodal networks](./networks.md#np-nodal), the number `2` and the string `'2'` identify different nodes.

For example, `'R1, R(75 ohm) input "RF out"'` pairs with `['out', 'input', 'RF out']`. Use `"2"` in a path line to match a string label `'2'` in the output row.

The text in `R(15 Ω)` supplies a caption. A `nodal()` row gets its component value from the constructor object.

## Component groups

Give related parts a name in either input. Grouping preserves the wiring, placement and electrical results. A route can connect terminals in different groups.

```js
var drawing = {
    paths: [
        {inputPair: [
            'R1, R(75 ohm) 1 2, R1.2 right R2.1',
            'R2, R(75 ohm) 2 3'
        ]},
        'R3, R(50 ohm) 3 4',
        ['out', 1, 4]
    ]
};
var result = nP.schematic(drawing);
```

In `nodal()`, the same group is `{inputPair: [['R1', r1, 1, 2, 'R1.2 right R2.1'], ['R2', r2, 2, 3]]}`. Use a nonempty name and a nonempty list of component lines or rows. Keep `out`, crossovers and alignments outside groups. A group can contain individual components and other groups.

For grouped drawings, `result.graph.groups` lists each group in declaration order. Repeated names remain separate entries. Ungrouped drawings omit this property.

| Field | Meaning |
| --- | --- |
| `name` | The group name, here `inputPair`. |
| `parent` | For a nested group, the zero-based index of its immediate parent in `result.graph.groups`. Top-level groups omit this field. |
| `components` | Drawing IDs, including descendants, here `R1` and `R2`. A distributed ground includes each rendered copy. |
| `internalNodes` | Nodes connected entirely inside the group, here node 2. |
| `internalWires` | Zero-based indices into `result.graph.wires` for those nodes, including both sides of a corner. |
| `externalTerminals` | Terminals at a port or on a node shared outside the group, here `R1.1` and `R2.2`. |
| `localLayout` | Independent geometry for this group in local coordinates. |

### Nested groups

Here the pair turns upward by 45 degrees. The parent then reflects the entire section about its horizontal centerline. R3 is part of the section, while R4 connects from outside.

```js
var drawing = {
    paths: [
        {section: [
            {pair: ['R1, R(75 ohm) 1 2', 'R2, R(75 ohm) 2 3']},
            'R3, R(75 ohm) 3 4'
        ]},
        'R4, R(75 ohm) 4 5',
        ['out', 1, 5],
        ['pair', 'R1.1', 'R2.2', 45, 'rotate'],
        ['section', 'horizontal', 'mirror']
    ]
};
var result = nP.schematic(drawing);
```

The first group is `section`. The second is `pair` with `parent: 0`. Both list R1 and R2, and the drawing contains a single copy of each. The pair ends at R2.2. Its connection to R3 is internal to the section.

Give every group you reference a unique name across the drawing. Keep one `out` row and all alignment, crossover and group operation rows outside the groups. nP applies child operations before parent operations, regardless of their row order. Rotations and mirrors on the same group follow their written order. An unreferenced wrapper leaves the surrounding layout unchanged.

### Local coordinates

Each group has an independent drawing in `localLayout`. For the input pair above, examine `result.graph.groups[0].localLayout.terminals` to find the two ends of the pair. The wires to the input port and R3 belong to the surrounding schematic. A straight outgoing rail with all its branches in the group keeps its taps together through the last branch.

| Local field | Meaning |
| --- | --- |
| `bounds` | Left, top, right and bottom coordinates in SVG units, excluding captions. |
| `components` | Member positions, orientation, numbered ports and node labels. |
| `wires` | Internal wire segments with their electrical node and endpoints. |
| `terminals` | Exposed terminal references with the original node, local position `at` and outward unit vector `direction`. |

The first exposed terminal in natural designator and terminal order is at `[0, 0]`. A closed group uses terminal 1 of its first component. Positive Y points down. A group with incomplete routing can report `unresolvedNodes`. If its constraints cannot be solved in isolation, check `localLayout.error`.

Use `result.graph.components` and `result.graph.wires` for positions on the finished page. The full drawing still solves across group boundaries, so local positions can differ from displayed positions.

### Move a group

Add `[groupName, dx, dy, 'move']` as a separate drawing row in either `paths` or `nodal()`. Place moves after `out`, crossovers and alignments, before any final network options.

| Argument | Meaning |
| --- | --- |
| `groupName` | Name of exactly one group in this drawing. |
| `dx` | Horizontal offset in SVG units. Positive moves right. |
| `dy` | Vertical offset in SVG units. Positive moves down. |
| `'move'` | Translate the group without rotating it. |

Both offsets must be multiples of 10. Offsets for the same group add together. `result.graph.groups` reports the combined offset as `move: [dx, dy]` on each moved group.

```js
var drawing = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right R2.1',
        {outputPair: [
            'R2, R(75 ohm) 2 3, R2.2 right R3.1',
            'R3, R(75 ohm) 3 4'
        ]},
        ['out', 1, 4],
        ['outputPair', 100, 0, 'move']
    ]
};
var result = nP.schematic(drawing);
```

The starting position is the group's placement in the full drawing without moves. R2 and R3 shift together. The wire from R1 lengthens by 100 units. Inside the group, terminal spacing, corners and symbol orientations stay fixed. The independent `localLayout` remains unchanged.

Surrounding parts can follow a move to keep wires straight, maintain clearance and preserve alignments. A move cannot add a bend. If two explicit offsets conflict, adjust one offset or change the route. Moving an entire drawing may look unchanged because the SVG frame follows its contents.

### Align, mirror and rotate groups

Use the same rows in `paths` and `nodal()`. Use component declarations with optional from-to sentences. Give each group a unique name distinct from component names. Write `out`, then any crossovers, alignments, and group operations. Network options come last.

| Drawing row | Effect |
| --- | --- |
| `['filter', 'R1', 'alignX']` | Place the center of the filter and the center of R1 on one vertical line. |
| `['filter', 'divider', 'alignY']` | Place both group centers on one horizontal line. |
| `['filter', 'horizontal', 'mirror']` | Reflect about the horizontal centerline. A downward staircase climbs upward. |
| `['filter', 'vertical', 'mirror']` | Reflect about the vertical centerline. Left and right trade places. |
| `['divider', 'TL1.1', 'TL1.2', 45, 'rotate']` | Aim TL1.2 up and right at 45° from TL1.1. The whole divider turns together. |
| `['filter', 'CL1.1', 'CL3.3', 0, 'rotate']` | Calculate the angle that puts CL3.3 directly to the right of CL1.1, using CL1.1 as the pivot. |

A center is halfway between the outer limits of the group geometry, excluding captions. Use a terminal reference to align a particular lead. Both rotation references must belong to the group and occupy distinct positions. Use `[group, pivot, target, angle, 'rotate']` in both paths and nodal. The angle sets the final direction from pivot to target. Measure counterclockwise from the right. 0° points right, 90° up, 180° left and 270° down. Signed multiples of 5° are required. −45° and 315° are equivalent. Other values such as 47° raise an error. The engine computes the actual turn at full precision, even for a staircase that starts at an angle.

Complete the internal routes first. Mirrors and rotations apply in written order to the local drawing. Symbols, terminations, junctions, crossings and internal wires turn together. The surrounding layout connects the exposed leads, applies any combined move and places upright labels. Electrical terminal numbers and analysis stay unchanged.

For two horizontal filter branches, use `['divider', 'combiner', 'alignY']` to put the adjoining groups on the same horizontal centerline. With straight connections, their arms spread to fit the measured filters automatically. Add `['upper', 'lower', 'alignX']` only when you want the filter centers in the same column. Declare a shared ground once outside the groups. Each return symbol follows the component it serves.

Spacing accounts for the rotated filter outlines and projecting port leads. A group with flexible arms can widen before a reflection or a quarter turn. At other angles the group keeps its internal spacing. An explicit corner controls its own route. If the chosen angles and alignments prevent straight connections, check the drawing for dashed wires.

A rotated terminal can lie between grid lines. For a horizontal connection its lead extends to the next horizontal line on the 10-unit grid. For a vertical connection it extends to the next vertical line. Each lead has its own extension. The bend can have one fractional coordinate. Each extension follows its terminal lead for up to 40 SVG units. If reaching the grid would take more, only the extension changes angle to reach that same line within 40 units. A parallel off-grid lead connects to the nearest parallel grid line. The group keeps its requested orientation.

For a rotated multiport group, you can omit the outside connections of tapped output rails when each rail has one remaining terminal inside and one outside. Keep the junction sentences. The layout prefers left-to-right flow where the leads permit it. If the rotated group blocks a horizontal exit or the runs crowd together, the solver can use the rotated lead directions. An explicit route fixes the direction and can leave a dashed drawing if the connections cannot fit.

## Route sentences

Read `R1.2 right corner down R2.1` in order. Leave terminal 2 of R1 to the right, turn down, and enter terminal 1 of R2. Both terminals must share the same node. Put the sentence on the path line or component row for the terminal where it starts. A reversed sentence can describe the same wire.

| Word | Action |
| --- | --- |
| `right` | Travel east. |
| `left` | Travel west. |
| `up` | Travel north. |
| `down` | Travel south. |
| `corner` | Join perpendicular directions on one wire. For example, `right corner down` makes one turn. |
| `mirror` | Reflect a symbol across the lead of a selected terminal. Add a separate field such as `CL2.1 mirror` to that component's line or row. |
| `mirror` on a group | Reflect the group about its horizontal or vertical centerline. |
| `move` | Translate a group by the specified horizontal and vertical distances. |
| `rotate` | Aim a group’s target terminal from its pivot in multiples of 5°. See [Aim a coupled filter](../schematic-sentences.md#aim-a-coupled-filter). |
| `alignX`, `alignY` | Align group centers, component centers or numbered terminals using a separate alignment row. |
| `cross` | Choose which wire passes under another at an existing crossing. |

### Endpoints and ports

| Endpoint or row | Meaning |
| --- | --- |
| `R1.2` | Terminal 2 of component R1. |
| `junction 2` | A tap on a rail on node 2. It can start or end a branch sentence. |
| `port 2` | The external port numbered 2, for example `R5.2 up corner right port 2`. The named terminal must be on that port's node. |
| `open` | A free wire end in a drawing object, for example `R5.2 down open`. Use an `Open()` part when your analysis needs a physical one-port termination. |
| `['out', 1, 6]` | Expose port 1 at node 1 and port 2 at node 6. Port numbers come from the row order. Straight leads are inferred. Write a route sentence to turn a port lead. |
| `['out', 'input', 'output']` | Expose port 1 at `input` and port 2 at `output`. |
| `['out']` | Declare no external ports in either form. |

Both `paths` and `nodal()` require exactly one `out` row with distinct node labels. Put it after the components and before crossovers, alignments and group operations. For an illustration with no external ports, write `['out']`. Port annotations can add measurement labels or specify sides and references. They do not replace the required row. Node `0` is a node label in the drawing.

### Junctions on a straight rail

Write a straight from-to sentence from a component terminal to another terminal or an external port on the shared node. Then put each tap sentence on the row of the component at the other end of its branch. `junction 2 down R2.1` leaves node 2's rail at a right angle. `R3.2 down corner left junction 4` joins node 4's rail at a right angle. Both endpoints of each branch must share a node label. For a named rail, write `junction bias` or `junction "bias rail"` using the same name as the terminal.

Taps on each rail are placed in component-row and sentence order, following the rail's direction. Each tap gets a junction box, and the straight wire boxes meet its edges. Enable `showBox` to see them. A rail can be drawn before its branch sentences are filled in. Use an explicit Tee when you need to route branches from a named multiport symbol.

A rail can also have two corners. In `TA1.2 up corner right corner down TA2.2`, the taps go on the middle, rightward leg. Each branch leaves that leg at a right angle. An external port can also be the rail's endpoint.

### Branches at one junction

To join three or four wires at one dot, use the same `junction` and a different direction at the dot for each wire. The routes may turn before reaching the dot. For example, `R1.2 right junction 7`, `R2.1 up junction 7`, and `R3.1 right corner down junction 7` meet on node 7. Put each sentence on its component’s row or path line.

A junction can also route directly to an external port. Put `junction 10 left port 1` and `junction 10 right port 2` on a component row that uses node 10. In a drawing object or closed nodal network, use `['out']` and give both port annotations node 10 to draw two separately numbered ports on the same wire.

### Common ground

Use `'G1, Ground 4'` in a drawing or `['G1', ground, 4]` with a previously constructed `ground = nP.Ground()` in a network. Several components can end at node 4. The renderer draws a local ground symbol at each return while the network keeps one junction. Leave the return routes implicit or direct each branch to `G1.1`. Explicit junction routes preserve a wired return rail. The ground symbol identifies the reference without a caption or circled ground number.

### Alignments and crossovers

Place crossover rows after `out`, then alignments and any [group operations](#align-mirror-and-rotate-groups). In `nodal()`, the network options object comes last.

| Row | Meaning |
| --- | --- |
| `['R1', 'T1', 'alignY']` | Give R1 and T1 the same vertical coordinate. They line up horizontally. A bare designator uses the symbol center. |
| `['T1.2', 'T2.2', 'alignX']` | Give the two terminals the same horizontal coordinate. They line up vertically. |
| `[36, 21, 'cross']` | Draw node 36 under node 21. The two distinct wires must already cross once on perpendicular segments. |

An alignment row accepts two or more references. A crossover changes the visible gap on the drawing. The wires retain their routes and electrical node identities.

### Inferred and dashed routing {#inferred-and-provisional-routing}

In both path lines and nodal rows, a from-to sentence can omit the destination when exactly one other endpoint shares its node. Count external ports as endpoints. For example, `R1.2 right corner down` can finish the wire. A trailing `corner` or partially typed destination such as `R2.` leaves a dashed wire. On a shared node, specify the rail endpoints and junction branches explicitly. If every row uses only an approach hint, directions retain their older meaning of travel toward the terminal.

Write each turn you want to control. The renderer can carry an established direction through compatible terminals and draw the following wires straight. In a drawing object with only declarations and ports, the first port can start a straight run. Port leads also follow established terminal directions when their routes are omitted.

If a wire still needs a route, the renderer shows the available drawing and identifies the next unresolved wire by node and terminal names. If a sentence names terminals on the same node but its directions cannot be drawn as written, a dashed wire tries to follow the recognized directions in order. For example, `down corner up` can show a downward leg, a sideways jog, and an upward leg. The renderer can use a safe dashed route when the requested legs cannot fit. A sentence pairing terminals on different nodes reports an error.

The other supported routing forms are **approach hints**, such as `T1.2 right mirror`, and **route-first path lines**, such as `'1 right R1=R(15 Ω) 2'`. An approach names the terminal you are entering. Route-first multiport lines use explicit terminal assignments, such as `'1 right T1=Tee[2,1,3] 1 10 3'`. Use one routing grammar per drawing. In drawing objects, the older alignment string `'alignY T1.2 T2.2'` accepts terminal references.

## Drawing symbols

These names select artwork in `paths`. A multiport symbol's node list follows its numbered terminals. The [Symbol library](../canonical-symbols.md) shows the artwork and terminal conventions.

| Family | Accepted drawing names |
| --- | --- |
| Resistors, capacitors, and inductors | `R`, `seR`, `paR`, `C`, `seC`, `paC`, `L`, `seL`, `paL` |
| Transformers | `trf`, `trfAuto`, `trf4Port` |
| Combined RLC | `seSeRL`, `paSeRL`, `seSeRC`, `paSeRC`, `seSeLC`, `paSeLC`, `seSeRLC`, `paSeRLC`, `paPaRL`, `sePaRL`, `paPaRC`, `sePaRC`, `paPaLC`, `sePaLC`, `paPaRLC`, `sePaRLC` |
| Connections and terminations | `Thru`, `Tee`, `Tee4`, `Tee5`, `seriesTee`, `Open`, `Short`, `Ground`, `Load` |
| Ideal RF parts | `Attn`, `Amp`, `Shift90`, `Tlin`, `Tclin`, `Coupler180` |
| Microstrip | `mlin`, `mclin`, `mtee`, `mcross`, `mstep`, `mbend`, `mtfr`, `mvgnd`, `mvia` |
| Sources | `V`, `paV`, `I`, `VCVS`, `VCCS`, `CCVS`, `CCCS` |
| Diodes | `D`, `diode1N4148`, `Schottky`, `Zener`, `Varactor`, `NoiseDiode`, `PIN` |
| Transistors | `NPN`, `PNP`, `NJF`, `PJF`, `NMOS`, `PMOS`, `NMOS4`, `PMOS4`, `NMOSD`, `PMOSD`, `NMOSD4`, `PMOSD4`, `MESFET`, `HEMT` |
| Blocks and signal path | `cascade`, `nodal`, `mod`, `demod` |

## Annotations

Pass the same array to `nP.schematic(drawing, { annotations })` or `nP.schematic(network, { annotations })` for a network built with `nodal()` or `cascade()`. To update an older drawing, move its `annotations` array into the options object alongside settings such as `showBox` and `mount`.

A port annotation can set the side and reference of an existing port on its assigned node. A new number marks a measurement port on an internal wire. For example, on a closed network with `['out']`, `{type: 'port', number: 1, node: 2, reference: 4}` marks the voltage between nodes 2 and 4. The electrical port count and analysis stay the same. In a closed drawing or nodal network you can also route to that measurement port. For example, if terminal 1 of R1 is on node 2, use `R1.1 left port 1` and supply the port annotation in the schematic options.

| Type | Required fields after `type` | Optional fields |
| --- | --- | --- |
| `label` | `node`, `label` text | `position: 'above'`, `'below'`, `'left'`, or `'right'`. Default is automatic. |
| `arrow` | `node`, `toward` as a component or terminal on that node, and `label` text | The same `position` choices. The arrow follows the wire toward the selected terminal. Repeated arrows on the same side of a node can occupy separate rows. |
| `rectangle` | `around` as a component designator or an array of designators to enclose together | `style: 'solid'`, `'dotted'`, or `'dashed'`. Default is solid. `padding` defaults to 20 drawing units and accepts positive multiples of 10. `extendTo: {node: 4, segment: 'bottom'}` extends the lower edge to the bottom horizontal wire of that node. |
| `port` | `number` as a unique positive integer and `node` | `reference` as a different known node. `side: 'left'`, `'right'`, `'top'`, or `'bottom'` sets the label side. Default is based on the wire geometry. |

## Options

Pass one options object as the second argument to either `nP.schematic(drawing, options)` or `nP.schematic(network, options)`. Both use the same display defaults. Unknown option names produce an error. For example, use `boxClearance`, not `boxClearence`. Use JavaScript booleans such as `false` for switches. A quoted value like `'false'` produces an error. Save SVG includes the boxes, dots, captions and annotations visible in the drawing.

| Option | Default | Purpose |
| --- | --- | --- |
| `annotations` | `[]` | Adds [labels, arrows, rectangles and ports](#annotations). |
| `showBox` | `false` | Shows blue outlines around symbols, wire runs, and corners. |
| `showNodeNumbers` | `true` | Shows the circled node numbers. |
| `showLabels` | `true` | Shows component designators and values. Port labels and explicit annotations remain visible. |
| `dots.ports` | `true` | Shows port dots. |
| `dots.nodes` | `true` | Shows numbered wire-node dots on nodes without junctions. |
| `dots.terminals` | `false` | Shows dots where wires meet component terminals. |
| `dots.junctions` | `true` | Shows dots where three or more leads on the same node meet. |
| `significantDigits` | `3` | Formats numeric constructor values. Recognized numeric resistor, inductor and capacitor captions in paths use the same formatting. Free-form text stays as written. Use an integer from 1 through 15. |
| `wireClearance` | `0` | Sets a minimum gap in drawing units between parallel runs of an open series chain, including turns through physical bends in a cascade. Use a finite nonnegative number. `0` uses ordinary spacing. |
| `boxClearance` | `0` | Sets a minimum gap in drawing units between symbol bodies in drawing objects, nodal drawings and cascades. Use a finite nonnegative number. `0` uses ordinary spacing. |
| `view` | `'blocks'` for cascades, `'detail'` otherwise | Choose `'detail'` to expand nested cascades. |
| `mount` | `document.body` | Selects the drawing container using a DOM element or CSS selector. |
| `containerId` | Unset | Assigns an HTML ID to the drawing's outer container. |

Use route sentences and alignments to control drawing objects and explicitly routed `nodal()` networks. Cascades show one symbol per supplied stage by default.

Node dots, junction dots, number labels, and component labels have independent switches. One junction anchors the node number for a shared node. Port labels appear even when their dots are hidden. Marks built into canonical symbol artwork remain part of the symbol. Labels are placed after the authored wiring. `wireClearance` spaces the wires before label placement, so changing label visibility does not change that spacing.

## Automatic layout and cascade views {#shapes-and-cascade-views}

The former `flipVertical` option has been retired. To turn a downward edge-coupled filter upward, group the sections and their terminations under `filter`. Add `['filter', 'horizontal', 'mirror']` after the `out` row. Keep the node list and terminal numbers unchanged.

The top-level `axes` and `junctions` options have been retired. Use `R1.2 right corner down V1.1` to draw R1 horizontally and V1 vertically. Specify terminal direction in a route such as `T1.1 down R1.1`. The `junction` endpoint and `dots.junctions` remain available.

The former `shapes` option reports a migration error. Omit it for automatic placement or add route sentences to the component rows. A group name never selects a preset.

Cascade uses the shared layout engine. The input wire is node 1. Each successive stage adds a wire numbered 2, 3 and so on, except for a final one-port termination. Use the node numbers and designators shown in the selected view for annotations.

In a chain of two or more stages, both views draw each nodal stage as one block with its external terminals. A single-stage call such as `nP.cascade(network, options)` preserves the original network drawing. Draw the original stage separately to inspect its internal nodes and routes. **Blocks** keeps each supplied subcascade together by default. **Detail** expands nested cascades into their individual stages. A chain such as `r1.cas(r2).cas(r3)` shows all three resistors. Use `nP.cascade(stage1, stage2)` to make the grouping explicit. A final one-port terminates the chain.

## Return value

**Returns** a drawing object with these fields.

| Field | Value |
| --- | --- |
| `svg` | The mounted SVG element. |
| `svgText` | Self-contained SVG markup suitable for saving or editing. |
| `graph` | Layout, placements, wires, external ports, labels, viewport, and board boxes where available. A partial route can appear in `graph.unresolvedRoutes` as `{node, terminals}`. A dashed wire is marked `provisional: true` in `graph.wires`. |
| `error` | `null` for a complete drawing or a usable partial preview. A rendering failure returns an `Error` and null `svg`, `svgText`, and `graph`. The page displays an inline message. |

Paths, nodal and cascade share these drawing records. Coordinates are in SVG units. Each drawing includes a 40-unit margin around its measured contents, rounded outward to the grid.

| Graph field | Contents |
| --- | --- |
| `kind` | Input type. |
| `layout` | Layout used for the drawing. |
| `cells` | Layout cell count. |
| `viewBox` | Left, top, width and height. |
| `components` | Designators, symbols, terminal positions, `portCount`, `value` and bounds. Path values are captions. |
| `nodes` | Each node’s `id`, dot position `at` and circled number position `numberAt`. |
| `nodeNumbers` | Number positions and bounds. |
| `wires` | Node, `points`, and endpoint coordinates `from` and `to`. These describe drawing order, independent of current direction. |
| `externalPorts` | Visible ports and their node assignments. |
| `junctions` | Connected wire junctions. |
| `crossings` | Wire crossings without electrical contact. |
| `labels` | Caption text, positions and bounds. |
| `annotations` | Additional labels, arrows and rectangles. |
| `board` | Grid and layout boxes. |

Grouped drawings also expose `graph.groups`. Cascades retain `graph.connections` for stage links and `graph.construction` for the stage hierarchy.

**Fit drawing** scales the display to the available width. **Actual size** restores natural scale. **Copy as png** uses the browser clipboard when available. **Save SVG** exports `svgText`. A drawing or its export does not change the network's computed electrical results.

## Runnable examples

### Draw five resistors with one route sentence

**Engineering request:** “Draw five 15 Ω resistors end to end. Draw R1 horizontally, turn down once, and put Port 2 below R5.”

Save as `five-resistor-drawing.html` alongside `nP.js`. Expect five symbols, one corner, two ports, and a straight vertical run through R2–R5.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Five-resistor drawing</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        var drawing = {
            paths: [
                'R1, R(15 Ω) 1 2, R1.2 right corner down R2.1',
                'R2, R(15 Ω) 2 3',
                'R3, R(15 Ω) 3 4',
                'R4, R(15 Ω) 4 5',
                'R5, R(15 Ω) 5 6',
                ['out', 1, 6]
            ]
        };
        nP.schematic(drawing, {showBox: true});
    </script>
</body>
</html>
```

To see how a dashed wire looks, change R1's sentence to `R1.2 right corner left R2.1`. Both terminals still share node 2. The preview draws that wire dashed and tries a leftward leg.

### Draw and analyze a shunt branch

**Engineering request:** “Draw a series 50 Ω resistor feeding a 1 pF capacitor to ground. Show the shunt leg below the main line and calculate S21 at 1 GHz.”

Save as `shunt-branch.html` alongside `nP.js`. Expect the capacitor below the junction on node 2 and **S21 ≈ −3.708 dB** at 1 GHz. C1's row routes both its connection to the tap and its connection to ground.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Shunt branch</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var r1 = nP.R(50);
        var c1 = nP.C(1e-12);
        var ground = nP.Ground();
        var network = nP.nodal(
            ['R1', r1, 1, 2, 'R1.2 right port 2'],
            ['C1', c1, 2, 5, 'junction 2 down C1.1', 'C1.2 down G1.1'],
            ['G1', ground, 5],
            ['out', 1, 2]
        );

        var response = network.out('s21dB');
        nP.schematic(network);
        nP.lineTable({inputTable: [response]});
    </script>
</body>
</html>
```

The REPL has runnable examples for [drawing annotations](../repl.md#example-schematic-authoring), [choosing a layout](../repl.md#example-schematic-shape-detection), and [grouped layouts with dot options](../repl.md#example-schematic-groups-and-dots).
