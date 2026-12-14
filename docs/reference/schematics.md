<!-- Modified: 2026-12-13 -->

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
| A drawing object with `paths` and optional `annotations` | Draws the symbols and routes you describe. A drawing object needs no frequency grid or electrical analysis. |
| An nPort from `nodal()` with route sentences or approach hints | Uses the network's electrical connections and your drawing directions. |
| An nPort from `nodal()` with ordinary component rows or shape groups | Uses explicit shapes, named groups or generic layout, in that order. |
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

A drawing object accepts two keys.

| Key | Value |
| --- | --- |
| `paths` | Required nonempty array containing component path lines and any port, crossover, or alignment rows. At least one component is required. |
| `annotations` | Optional array of annotation objects. See [Annotations](#annotations). |

A **path line** declares a designator, a symbol, and the nodes in terminal order. It can contain zero or more **route sentences**. In `nodal()`, a named **component row** uses the same terminal order and places each route sentence in its own trailing string.

| Part of the drawing | Path line or component row |
| --- | --- |
| Drawing object | `'R1, R(15 Ω) 1 2, R1.2 right corner down R2.1'` |
| `nodal()` | `['R1', r1, 1, 2, 'R1.2 right corner down R2.1']` |
| Declaration with an inferred continuation | `'R2, R(15 Ω) 2 3'` or `['R2', r2, 2, 3]` |

Designators must be unique and start with a letter or underscore. Digits, underscores, and hyphens can follow. Symbol names are case-sensitive. A path line uses signed, safe integer node labels. Named `nodal()` component rows also accept string labels, as described in [Networks and analyses](./networks.md#np-nodal). The text in `R(15 Ω)` supplies a caption. A `nodal()` row gets its component value from the constructor object.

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
| `alignX`, `alignY` | Align component centers or numbered terminals using a separate alignment row. |
| `cross` | Choose which wire passes under another at an existing crossing. |

### Endpoints and ports

| Endpoint or row | Meaning |
| --- | --- |
| `R1.2` | Terminal 2 of component R1. |
| `junction 2` | A tap on a rail on node 2. It can start or end a branch sentence. |
| `port 2` | The external port numbered 2, for example `R5.2 up corner right port 2`. The named terminal must be on that port's node. |
| `open` | A free wire end in a drawing object, for example `R5.2 down open`. Use an `Open()` part when your analysis needs a physical one-port termination. |
| `['out', 1, 6]` | Expose port 1 at node 1 and port 2 at node 6. Port numbers come from the row order. Straight leads are inferred. Write a route sentence to turn a port lead. |
| `['out']` | Close the external interface of an analyzed `nodal()` network. In a drawing object with no ports, omit the `out` row. |

Use one `out` row with distinct node labels. In a drawing object, use port annotations instead of that row when you need to set port numbers, label sides, or reference conductors. Node `0` is a node label in the drawing.

### Junctions on a straight rail

Write a straight from-to sentence from a component terminal to another terminal or an external port on the shared node. Then put each tap sentence on the row of the component at the other end of its branch. `junction 2 down R2.1` leaves node 2's rail at a right angle. `R3.2 down corner left junction 4` joins node 4's rail at a right angle. Both endpoints of each branch must share a node label. Use a node label with no spaces in a junction endpoint.

Taps on each rail are placed in component-row and sentence order, following the rail's direction. Each tap gets a junction box, and the straight wire boxes meet its edges. Enable `showBox` to see them. A rail can be drawn before its branch sentences are filled in. Use an explicit Tee when you need to route branches from a named multiport symbol.

A rail can also have two corners. In `TA1.2 up corner right corner down TA2.2`, the taps go on the middle, rightward leg. Each branch leaves that leg at a right angle. An external port can also be the rail's endpoint.

### Branches at one junction

To join three or four wires at one dot, use the same `junction` and a different direction at the dot for each wire. The routes may turn before reaching the dot. For example, `R1.2 right junction 7`, `R2.1 up junction 7`, and `R3.1 right corner down junction 7` meet on node 7. Put each sentence on its component’s row or path line.

A junction can also route directly to an external port. Put `junction 10 left port 1` and `junction 10 right port 2` on a component row that uses node 10. In a drawing object, give both port annotations node 10 to draw two separately numbered ports on the same wire.

### Alignments and crossovers

Place crossover rows after `out` and alignment rows after the crossovers. For `nodal()`, both come before the final network options object.

| Row | Meaning |
| --- | --- |
| `['R1', 'T1', 'alignY']` | Give R1 and T1 the same vertical coordinate. They line up horizontally. A bare designator uses the symbol center. |
| `['T1.2', 'T2.2', 'alignX']` | Give the two terminals the same horizontal coordinate. They line up vertically. |
| `[36, 21, 'cross']` | Draw node 36 under node 21. The two distinct wires must already cross once on perpendicular segments. |

An alignment row accepts two or more references. A crossover changes the visible gap on the drawing. The wires retain their routes and electrical node identities.

### Inferred and provisional routing

Write each turn you want to control. The renderer can carry an established direction through compatible terminals and draw the following wires straight. In a drawing object with only declarations and ports, the first port can start a straight run. Port leads also follow established terminal directions when their routes are omitted.

If a wire still needs a route, the renderer shows the available drawing and identifies the next unresolved wire by node and terminal names. If a sentence names terminals on the same node but its directions cannot be drawn as written, a dashed provisional wire tries to follow the recognized directions in order. For example, `down corner up` can show a downward leg, a sideways jog, and an upward leg. The renderer can use a safe provisional route when the requested legs cannot fit. A sentence pairing terminals on different nodes reports an error.

The other supported routing forms are **approach hints**, such as `T1.2 right mirror`, and **route-first path lines**, such as `'1 right R1=R(15 Ω) 2'`. An approach names the terminal you are entering. Route-first multiport lines use explicit terminal assignments, such as `'1 right T1=Tee[2,1,3] 1 10 3'`. Use one routing grammar per drawing. In drawing objects, the older alignment string `'alignY T1.2 T2.2'` accepts terminal references.

## Drawing symbols

These names select artwork in `paths`. A multiport symbol's node list follows its numbered terminals. The [Symbol library](../canonical-symbols.md) shows the artwork and terminal conventions.

| Family | Accepted drawing names |
| --- | --- |
| Resistors, capacitors, and inductors | `R`, `seR`, `paR`, `C`, `seC`, `paC`, `L`, `seL`, `paL` |
| Transformers | `trf`, `trfAuto`, `trf4Port` |
| Combined RLC | `seSeRL`, `paSeRL`, `seSeRC`, `paSeRC`, `seSeLC`, `paSeLC`, `seSeRLC`, `paSeRLC`, `paPaRL`, `sePaRL`, `paPaRC`, `sePaRC`, `paPaLC`, `sePaLC`, `paPaRLC`, `sePaRLC` |
| Connections and terminations | `Thru`, `Tee`, `Tee4`, `Tee5`, `seriesTee`, `Open`, `Short`, `Load` |
| Ideal RF parts | `Attn`, `Amp`, `Shift90`, `Tlin`, `Tclin`, `Coupler180` |
| Microstrip | `mlin`, `mclin`, `mtee`, `mcross`, `mstep`, `mbend`, `mtfr`, `mvgnd`, `mvia` |
| Sources | `V`, `paV`, `I`, `VCVS`, `VCCS`, `CCVS`, `CCCS` |
| Diodes | `D`, `diode1N4148`, `Schottky`, `Zener`, `Varactor`, `NoiseDiode`, `PIN` |
| Transistors | `NPN`, `PNP`, `NJF`, `PJF`, `NMOS`, `PMOS`, `NMOS4`, `PMOS4`, `NMOSD`, `PMOSD`, `NMOSD4`, `PMOSD4`, `MESFET`, `HEMT` |
| Blocks and signal path | `cascade`, `nodal`, `mod`, `demod` |

## Annotations

Pass the same array to `nP.schematic(drawing, { annotations })` or `nP.schematic(network, { annotations })` for a network built with `nodal()`. The renderer also accepts annotations inside a drawing object and combines them with the options array.

A port annotation can set the side and reference of an existing port on its assigned node. A new number marks a measurement port on an internal wire. For example, on a closed network with `['out']`, `{type: 'port', number: 1, node: 2, reference: 4}` marks the voltage between nodes 2 and 4. The electrical port count and analysis stay the same.

| Type | Required fields after `type` | Optional fields |
| --- | --- | --- |
| `label` | `node`, `label` text | `position: 'above'`, `'below'`, `'left'`, or `'right'`. Default is automatic. |
| `arrow` | `node`, `toward` as a component or terminal on that node, and `label` text | The same `position` choices. The arrow follows the wire toward the selected terminal. Repeated arrows on the same side of a node can occupy separate rows. |
| `rectangle` | `around` as a component designator or an array of designators to enclose together | `style: 'solid'`, `'dotted'`, or `'dashed'`. Default is solid. `padding` defaults to 20 drawing units and accepts positive multiples of 10. `extendTo: {node: 4, segment: 'bottom'}` extends the lower edge to the bottom horizontal wire of that node. |
| `port` | `number` as a unique positive integer and `node` | `reference` as a different known node. `side: 'left'`, `'right'`, `'top'`, or `'bottom'` sets the label side. Default is based on the wire geometry. |

## Options

| Option | Default | Purpose |
| --- | --- | --- |
| `showBox` | `false` | Shows blue outlines around symbols, wire runs, and corners. |
| `showNodeNumbers` | `true` | Shows the circled node numbers. |
| `showLabels` | `true` | Shows component designators and values. Port labels and explicit annotations remain visible. |
| `dots.ports` | `true` | Shows port dots. |
| `dots.nodes` | `true` | Shows numbered wire-node dots on nodes without junctions. |
| `dots.terminals` | `false` | Shows dots where wires meet component terminals. |
| `dots.junctions` | `true` | Shows dots where three or more leads on the same node meet. |
| `significantDigits` | `3` | Formats numeric component captions. Use an integer from 1 through 15. |
| `wireClearance` | `0` | Sets a minimum gap in drawing units between parallel runs of an explicitly routed open series chain. Use a finite nonnegative number. `0` uses ordinary spacing. |
| `boxClearance` | `0` | Sets a minimum gap in drawing units between symbol bodies in drawing objects and routed nodal drawings. Use a finite nonnegative number. `0` uses ordinary spacing. |
| `shapes` | Named groups or generic layout | Chooses a whole-network shape or a list of shape sections for an unrouted network. |
| `junctions` | Automatic | Sets port 1 direction using entries such as `{component: tee, port1: 'south'}`. The component must identify one multiport occurrence. Accepts `north`, `east`, `south`, and `west`. |
| `axes` | Automatic | Sets a straight two-terminal part's axis using entries such as `{component: r1, axis: 'vertical'}`. The original component object must identify one occurrence. Accepts `horizontal` and `vertical`. |
| `flipVertical` | `false` | Reflects a board-based layout vertically. |
| `view` | `'detail'` | Use `'blocks'` to draw completed cascade stages as blocks. |
| `mount` | `document.body` | Selects the drawing container using a DOM element or CSS selector. |
| `containerId` | Unset | Assigns an HTML ID to the drawing's outer container. |

Use route sentences and alignments to control drawing objects and explicitly routed `nodal()` networks. The options `shapes`, `junctions`, `axes`, `flipVertical: true`, and `view: 'blocks'` apply to their respective board or cascade inputs.

Node dots, junction dots, number labels, and component labels have independent switches. One junction anchors the node number for a shared node. Port labels appear even when their dots are hidden. Marks built into canonical symbol artwork remain part of the symbol. Labels are placed after the authored wiring. `wireClearance` spaces the wires before label placement, so changing label visibility does not change that spacing.

## Shapes and cascade views

Pass a single name such as `{shapes: ['ladder']}`. For composed layouts, use an array of `{name, from, to}` objects. Each boundary is a real node label or ordered node list. Adjacent sections share a boundary. A one-input detector section can use `to: []`. A requested shape must match the network topology.

| Shape names | Circuit layout |
| --- | --- |
| `series`, `ladder` | A series run or a main run with shunt branches. |
| `bridgedT`, `branchline`, `edgeCoupledFilter` | A bridged path, a branchline network, or an edge-coupled line arrangement. |
| `powerDivider`, `powerCombiner` | Choose the split or combine view of the same connections. |
| `commonEmitter`, `commonSource` | Supported transistor amplifier layouts. |
| `diodeDetector`, `differentialDetector` | Supported loaded diode and detector/reference pair layouts. |
| `mesh`, `generic` | Loop-oriented mesh or generic automatic layout. |

In cascade **detail** view, complete nodal stages can retain their internal routes and rotate to join adjacent stages by straight wires. A name reused in a later stage can get a prefix such as `stage2.R1`. A final one-port terminates the chain. Use **blocks** view when a stage's port is on an internal wire or the exposed leads cannot be joined by clear straight wires.

## Return value

**Returns** a drawing object with these fields.

| Field | Value |
| --- | --- |
| `svg` | The mounted SVG element. |
| `svgText` | Self-contained SVG markup suitable for saving or editing. |
| `graph` | Layout, placements, wires, external ports, labels, viewport, and board boxes where available. A partial route can appear in `graph.unresolvedRoutes` as `{node, terminals}`. A dashed wire is marked `provisional: true` in `graph.wires`. |
| `topology` | The component and connection summary for the selected input. |
| `detected` | Always `null`. Retained for compatibility. |
| `error` | `null` for a complete drawing or a usable partial preview. A rendering failure returns an `Error` and null `svg`, `svgText`, `graph`, and `topology`. The page displays an inline message. |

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

To see how a provisional wire looks, change R1's sentence to `R1.2 right corner left R2.1`. Both terminals still share node 2. The preview draws that wire dashed and tries a leftward leg.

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
        var ground = nP.Short();
        var network = nP.nodal(
            ['R1', r1, 1, 2, 'R1.2 right port 2'],
            ['C1', c1, 2, 5, 'junction 2 down C1.1', 'C1.2 down S1.1'],
            ['S1', ground, 5],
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
