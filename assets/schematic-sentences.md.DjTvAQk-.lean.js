import{g as c,v as g,o as y,c as m,a0 as a,j as n,k as u,a as p}from"./chunks/framework.B93D6muR.js";import{t as F}from"./chunks/transformer-auto.fz2ozDYL.js";const w=`---
outline: [2, 3]
---

<!-- Modified: 2026-12-21 -->

<script setup>
import { onMounted } from 'vue'
import { withBase } from 'vitepress'
import trfAutoSymbol from '../../schematics/symbols/transformer-auto.svg?url&no-inline'
import tutorialSource from './schematic-sentences.md?raw'

const previews = new Map()
const bundleUrl = withBase('/nP.js')
const examples = new Map(tutorialSource.split(/^#{2,3} /m).slice(1).map(section => [
    section.split('\\n', 1)[0],
    section.match(/^\`\`\`js\\n([\\s\\S]*?)^\`\`\`$/m)?.[1]
]))

function setPreview(verb, mount) {
    if (mount) previews.set(verb, mount)
    else previews.delete(verb)
}

function drawPreviews() {
    for (const [verb, mount] of previews) {
        const code = examples.get(verb)
        if (!code) {
            mount.textContent = 'Schematic example is missing.'
            continue
        }
        const api = {
            ...window.nP,
            schematic(input, options) {
                return window.nP.schematic(input, { ...options, mount })
            }
        }
        try {
            new Function('nP', code)(api)
        } catch (error) {
            mount.textContent = \`Unable to draw the schematic preview. \${error.message}\`
        }
    }
}

onMounted(() => {
    if (window.nP) {
        drawPreviews()
        return
    }
    const script = document.createElement('script')
    script.src = bundleUrl
    script.onload = drawPreviews
    script.onerror = () => {
        for (const mount of previews.values()) mount.textContent = 'Unable to load the schematic preview.'
    }
    document.head.appendChild(script)
})
<\/script>

# Schematic sentences

Copy one JavaScript block at a time into the REPL and press **Run**. [Open the REPL](./repl.md)

## Your schematic

Start by sketching the circuit by hand the way you want it to appear. Name the components, mark and number the external ports, and give each electrical node a label. Use the same label wherever wires join the same node, including at branches and around corners.

For a simulation, use the sketch to enter the component values, terminal connections, and port order. For an article, report, or other illustration, use the same sketch to describe the symbols and wire routes. You can render that schematic without running a simulation.

## Nouns

Nouns name the things in the drawing and the places a wire can reach.

### Symbol

A symbol is the artwork in a component box. Here \`R\` selects the resistor zigzag, \`R1\` names this resistor, and \`75 ohm\` is its value on the drawing.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2',
        ['out', 1, 2]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="symbol" :ref="element => setPreview('Symbol', element)"></div>

### Terminal

A terminal is where a wire meets a symbol. R1’s terminals are \`R1.1\` and \`R1.2\`. In the component declaration, \`1 2\` puts terminal 1 on node 1 and terminal 2 on node 2. \`dots.terminals\` shows the two contacts at the ends of the resistor leads.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2',
        ['out', 1, 2]
    ]
};

var mySchematic = nP.schematic(myNetwork, { dots: { terminals: true } });
\`\`\`

<div data-schematic-preview="terminal" :ref="element => setPreview('Terminal', element)"></div>

### Port

A port is where the circuit connects to the outside. Every \`paths\` array requires exactly one \`out\` row, even for a drawing without ports. The order in \`out\` gives Port 1 to node 11 and Port 2 to node 22. In a route sentence, write \`port 2\` to name that second port.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 11 22',
        ['out', 11, 22]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="port" :ref="element => setPreview('Port', element)"></div>

### Named nodes

You can name the wires on your sketch. Here \`middle\` connects R1 to R2. The order of the names on the last line sets the port numbers.

\`\`\`js
var drawing = {
  paths: [
    'R1, R(75 ohm) input middle, R1.2 right R2.1',
    'R2, R(50 ohm) middle output',
    ['out', 'input', 'output']
  ]
};
nP.schematic(drawing);
\`\`\`

<div data-schematic-preview="named-nodes" :ref="element => setPreview('Named nodes', element)"></div>

### Closed circuit

For a closed circuit, write \`['out']\` to show that there are no external ports. The source and resistor share both nodes. The first route draws the top wire on node \`supply\`. The second draws the return wire on node \`0\`.

\`\`\`js
var loop = {
  paths: [
    'V1, V(75 V) supply 0, V1.1 up corner right corner down R1.1',
    'R1, R(75 ohm) supply 0, R1.2 down corner left corner up V1.2',
    ['out']
  ]
};
nP.schematic(loop);
\`\`\`

<div data-schematic-preview="closed-circuit" :ref="element => setPreview('Closed circuit', element)"></div>

### Open end

Use \`open\` to end a drawn wire in free space. Here the wire leaves R1’s right terminal and stops without a port label.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right open',
        ['out', 1]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="open-end" :ref="element => setPreview('Open end', element)"></div>

### Junction

A junction is a tap on a wire. The branch to R3 leaves the straight wire between R1 and R2 at the blue junction box. The wire and the tap share node 2. [Build a circuit one junction at a time](#junction-routes)

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right R2.1',
        'R2, R(75 ohm) 2 3',
        'R3, R(75 ohm) 2 4, junction 2 down R3.1',
        ['out', 1, 3, 4]
    ]
};

var mySchematic = nP.schematic(myNetwork, { showBox: true });
\`\`\`

<div data-schematic-preview="junction" :ref="element => setPreview('Junction', element)"></div>

## One route sentence

A route sentence describes one wire. Read \`R1.2 right R2.1\` from left to right:

1. **Start** at \`R1.2\`, terminal 2 of R1. The dot separates the component name from its terminal number.
2. **Follow the verbs** in order. Here \`right\` gives the direction of a straight wire. Use a space between each word in the sentence.
3. **End** at \`R2.1\`, terminal 1 of R2. You can also end at an external port, written \`port 2\` for example. Both endpoints must belong to the same node.

In \`paths\`, put a comma after the node list on the starting component’s line, then write the route sentence.

**To save typing, declare every component and write only the routes you need.** In a straight series chain, nP can carry an established direction (\`right\`, \`left\`, \`up\`, or \`down\`) through the following components. It also draws straight port leads from the \`out\` row. Start with the component lines and the \`out\` row, then add a sentence where you want to choose a direction, make a turn, or resolve a wire that nP leaves open.

## Verbs

The direction verbs \`right\`, \`left\`, \`up\`, and \`down\` tell the wire where to go. Put \`corner\` between perpendicular directions to make a turn, as in \`right corner down\`. The other verbs control how the drawing is arranged. \`mirror\` reflects a symbol and goes in a separate field on its component line. \`alignX\` and \`alignY\` line up symbols or terminals, and \`cross\` selects which wire passes underneath at a crossing. Each of those three verbs goes on its own row.

### right

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="right" :ref="element => setPreview('right', element)"></div>

In \`R1, R(75 ohm) 1 2\`, the numbers put terminal 1 on node 1 and terminal 2 on node 2. R2’s terminal 1 is also on node 2, so the two terminals can be joined. The \`out\` row puts port 1 on node 1 and port 2 on node 3. Both port leads are inferred. You can remove \`, R1.2 right R2.1\` in this example and let nP draw the default straight run.

### left

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 left R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="left" :ref="element => setPreview('left', element)"></div>

Now the wire runs left from R1 to R2. The terminal and node numbers stay the same.

### up

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 up R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="up" :ref="element => setPreview('up', element)"></div>

The wire rises from R1 into R2. R2 is above R1.

### down

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 down R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="down" :ref="element => setPreview('down', element)"></div>

The wire drops from R1 into R2. R2 is below R1.

### corner

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right corner down R2.1',
        'R2, R(75 ohm) 2 3',
        'R3, R(75 ohm) 3 4',
        ['out', 1, 4]
    ]
};

var mySchematic = nP.schematic(myNetwork, { showBox: true });
\`\`\`

<div data-schematic-preview="corner" :ref="element => setPreview('corner', element)"></div>

This is the first sentence with more than one verb. String the verbs together between the two terminals in the order you would trace the wire. In \`R1.2 right corner down R2.1\`, \`right\` starts the wire at R1.2, \`corner\` makes the turn, and \`down\` takes the wire into R2.1. The blue outlines show both straight wire boxes and the corner box. The whole sentence routes one wire on node 2.

\`corner\` needs a direction immediately before it and a perpendicular direction immediately after it. For example, \`right corner down\` makes one turn. A wire that goes right, down, then left uses \`right corner down corner left\` in a single sentence.

The last direction in the sentence is \`down\`, so nP carries that direction from R2 to R3. Both component lines still list their nodes. Leave their routes unstated as long as the chain continues straight. To turn the wire after R2, add \`, R2.2 down corner right R3.1\` inside the quotes on R2’s line and run again.

### mirror

<img :src="trfAutoSymbol" width="280" height="280" alt="trfAuto symbol with terminal 1 at the center tap on the right, terminal 2 at the top, and terminal 3 at the bottom.">

The standard \`trfAuto\` symbol has its center tap (terminal 1) on the right, terminal 2 at the top, and terminal 3 at the bottom. A half-turn would point the center tap left and move terminal 2 to the bottom.

In this drawing, nP places the center tap on the left. \`TA1.1 mirror\` reflects the symbol across the center-tap lead, putting terminal 2 back at the top and terminal 3 at the bottom.

\`\`\`js
var myNetwork = {
    paths: [
        'TA1, trfAuto 1 2 3, TA1.1 mirror',
        ['out', 1, 2, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="mirror" :ref="element => setPreview('mirror', element)"></div>

Remove \`, TA1.1 mirror\` and run again. Port 1 stays on the left, and ports 2 and 3 trade places.

### alignX

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right corner down corner left R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3],
        ['R1', 'R2', 'alignX']
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="alignX" :ref="element => setPreview('alignX', element)"></div>

\`alignX\` gives both resistor centers the same horizontal coordinate. They sit in one column. The row goes after \`out\`. To align terminals instead of centers, use terminal names such as \`R1.1\`.

### alignY

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 down corner right corner up R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3],
        ['R1', 'R2', 'alignY']
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="alignY" :ref="element => setPreview('alignY', element)"></div>

\`alignY\` gives both resistor centers the same height. They sit in one row, with the wire between them dipping below.

### cross

\`\`\`js
var myNetwork = {
    paths: [
        'X1, Tee4 1 2 3 4, X1.2 up corner right R1.1',
        'R1, R(75 ohm) 2 5, R1.2 right corner down corner right R2.1',
        'R2, R(75 ohm) 5 4, R2.2 right corner down corner left corner up X1.4',
        'R3, R(75 ohm) 3 6',
        ['out', 1, 6],
        [5, 3, 'cross'],
        ['R2.1', 'R3.1', 'alignX'],
        ['X1.4', 'R2.1', 'alignY']
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="cross" :ref="element => setPreview('cross', element)"></div>

The wire from R1 down to R2 (node 5) crosses the straight wire to R3 (node 3). The alignment rows place R2 below R3 and line up their left terminals. \`[5, 3, 'cross']\` puts a gap in node 5 so it reads as passing under node 3. Swap the two numbers to move the gap to node 3. The wires must already cross once at right angles, and they remain electrically separate.

### move

Name the components you want to move together. Here R2 and R3 form the output pair. Put the \`move\` row after \`out\` and any crossover or alignment rows. The first number moves the group right or left. The second moves it down or up. Use multiples of 10 SVG units.

\`\`\`js
var myNetwork = {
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

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="move" :ref="element => setPreview('move', element)"></div>

Change 100 to 0 in the REPL. Watch the gap between R1 and R2 close while the output pair stays together. The same [move row](./reference/schematics.md#move-a-group) works in \`nodal()\`.

### rotate

Draw the two resistors as a straight pair. Use R1 terminal 1 as the pivot. Aim R2 terminal 2 at 40° above horizontal. The whole pair turns together. Use multiples of 5° measured counterclockwise from the right. R3 stays horizontal. Follow the short extension at R2 to see where its lead meets the next horizontal grid line.

\`\`\`js
var myNetwork = {
    paths: [
        {pair: [
            'R1, R(75 ohm) 1 2, R1.2 right R2.1',
            'R2, R(75 ohm) 2 3, R2.2 right R3.1'
        ]},
        'R3, R(75 ohm) 3 4',
        ['out', 1, 4],
        ['pair', 'R1.1', 'R2.2', 40, 'rotate']
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="rotate" :ref="element => setPreview('rotate', element)"></div>

Try adding \`['pair', 'horizontal', 'mirror']\` after the rotation. The output now slopes down. To line up whole groups, use their names in an \`alignX\` or \`alignY\` row before the rotation. See [group operations](./reference/schematics.md#align-mirror-and-rotate-groups).

### Aim a coupled filter

The angle gives the **final direction** from the pivot to the target. In the first drawing, follow the staircase from CL1 terminal 1 to CL3 terminal 3. In the second, \`0\` puts the output directly to the right of the input. The engine calculates how far to turn the group, including its grounds. The captions stay upright.

\`\`\`js
var sections = {
    filter: [
        'CL1, Tclin 1 0 2 0, CL1.3 right CL2.1, CL1.2 right corner up G1.1, CL1.4 left corner down G1.1',
        'CL2, Tclin 2 0 3 0, CL2.3 right CL3.1, CL2.2 right corner up G1.1, CL2.4 left corner down G1.1',
        'CL3, Tclin 3 0 4 0, CL3.2 right corner up G1.1, CL3.4 left corner down G1.1',
        'G1, Ground 0'
    ]
};

var staircase = { paths: [sections, ['out', 1, 4]] };
var horizontal = {
    paths: [
        sections,
        ['out', 1, 4],
        ['filter', 'CL1.1', 'CL3.3', 0, 'rotate']
    ]
};

nP.schematic(staircase);
nP.schematic(horizontal);
\`\`\`

<div data-schematic-preview="aim-filter" :ref="element => setPreview('Aim a coupled filter', element)"></div>

Change \`0\` to \`45\` to aim the output up and to the right. Use \`-45\` to aim it down and to the right.

## Spacing options

Pass spacing options as the second argument to \`nP.schematic()\`. The values are in drawing units. In each pair below, the first drawing uses default spacing and the second uses the named option. Both use the same component lines and route sentences, with \`showBox: true\` to reveal the blue layout outlines.

### boxClearance

\`boxClearance\` sets the minimum gap between symbol bodies. Here it lengthens the straight wire between R1 and R2.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right R2.1',
        'R2, R(75 ohm) 2 3',
        ['out', 1, 3]
    ]
};

var before = nP.schematic(myNetwork, { showBox: true });
var after = nP.schematic(myNetwork, { showBox: true, boxClearance: 180 });
\`\`\`

<div data-schematic-preview="box-clearance" :ref="element => setPreview('boxClearance', element)"></div>

### wireClearance

\`wireClearance\` sets the minimum gap between parallel runs of a routed series chain. Here the chain folds back to the left. The option lengthens the downward run so the upper and lower runs sit farther apart.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right corner down R2.1',
        'R2, R(75 ohm) 2 3, R2.2 down corner left R3.1',
        'R3, R(75 ohm) 3 4',
        ['out', 1, 4]
    ]
};

var before = nP.schematic(myNetwork, { showBox: true });
var after = nP.schematic(myNetwork, { showBox: true, wireClearance: 260 });
\`\`\`

<div data-schematic-preview="wire-clearance" :ref="element => setPreview('wireClearance', element)"></div>

## Multiple route sentences

After the component’s node list, write the first route sentence. Add a comma and write the next complete sentence, with its own start, verbs, and end. A terminal-to-terminal route goes on the starting component’s line. A junction route goes on the line for the component at the end of its branch. **Spaces join verbs along one wire. A comma starts the next route sentence.** [Junction endpoints](./reference/schematics.md#junctions-on-a-straight-rail)

Choose a sentence by tracing one wire on your sketch. Start at the component whose line you’re writing. Match its terminal to the destination terminal using their shared node number. Then write the directions you want that wire to take.

### Two routes from a tee

Place R1 above T1 and R2 below it. T1’s terminal 2 and R1’s terminal 1 share node 2, so write \`T1.2 up R1.1\`. T1’s terminal 3 and R2’s terminal 1 share node 3, so write \`T1.3 down R2.1\`. Both routes start at T1, so both go on T1’s line.

\`\`\`js
var myNetwork = {
    paths: [
        'T1, Tee 1 2 3, T1.2 up R1.1, T1.3 down R2.1',
        'R1, R(75 ohm) 2 4',
        'R2, R(75 ohm) 3 5',
        ['out', 1, 4, 5]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="two-routes" :ref="element => setPreview('Two routes from a tee', element)"></div>

The comma after \`Tee 1 2 3\` introduces \`T1.2 up R1.1\`, which routes node 2. The comma after \`R1.1\` introduces \`T1.3 down R2.1\`, which routes node 3. The entire component line stays inside one pair of quotes.

### Three routes from a four-way junction

\`\`\`js
var myNetwork = {
    paths: [
        'X1, Tee4 1 2 3 4, X1.2 up corner right R1.1, X1.3 right R2.1, X1.4 down corner right R3.1',
        'R1, R(75 ohm) 2 5',
        'R2, R(75 ohm) 3 6',
        'R3, R(75 ohm) 4 7',
        ['out', 1, 5, 6, 7]
    ]
};

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="three-routes" :ref="element => setPreview('Three routes from a four-way junction', element)"></div>

Here all three resistors belong to the right of X1. The top wire must first go up to reach the upper row, then turn right toward R1. The bottom wire goes down before turning right toward R3. The middle wire can go straight right to R2. You can omit \`, X1.3 right R2.1\` and let nP infer that straight wire from the shared node and the established terminal directions.

## Junction routes

To place taps along a wire, draw the main rail first. Then start or end a branch at a tap by writing \`junction\` followed by the rail’s node number. Use the same node number on the branch terminal. Put the sentence on that component’s line.

For three or four wires that meet at one dot, give them the same junction node and approach the dot from a different direction in each sentence. A route can turn before it reaches the dot.

Two measurement ports can share a wire in a drawing object or a closed nodal network. Write \`['out']\`, set both port annotations to the same node and give each port its own sentence, such as \`junction 10 left port 1\` and \`junction 10 right port 2\`, on a path line that uses node 10.

The main rail can run straight to an output port. For example, \`R1.2 right port 2\` gives a branch a rail to tap when R1’s second terminal, the branch terminal, and port 2 all share the same node.

A rail can turn twice. In \`TA1.2 up corner right corner down TA2.2\`, place the taps on the middle leg. On their own rows, \`junction 40 down R1.1\` and \`junction 40 down R2.1\` tap node 40 in that order.

### Four-resistor example

All four resistors are 75 ohms. R1 and R4 form the main path between the two ports. R2 and R3 branch from that path and share one ground on node 4.

1. Draw the main rail on node 2 with \`R1.2 right R4.1\`.
2. Tap it with \`junction 2 down R2.1\`, then \`junction 2 down R3.1\`. nP places the taps in that order along the rail.
3. Declare \`G1, Ground 4\` once. The renderer continues both branches downward to separate ground symbols.

\`\`\`js
var myNetwork = {
    paths: [
        'R1, R(75 ohm) 1 2, R1.2 right R4.1',
        'R2, R(75 ohm) 2 4, junction 2 down R2.1',
        'R3, R(75 ohm) 2 4, junction 2 down R3.1',
        'R4, R(75 ohm) 2 3',
        'G1, Ground 4',
        ['out', 1, 3]
    ]
};

var mySchematic = nP.schematic(myNetwork, { showBox: true });
\`\`\`

<div data-schematic-preview="junction-routes" :ref="element => setPreview('Four-resistor example', element)"></div>

The blue boxes show the two taps on node 2. The two ground symbols represent the same node 4. This drawing needs no electrical analysis.

## Adding sentences progressively

Enter the complete \`nP.nodal()\` network first, including its components, node numbers, and \`out\` row. Start at the first component row and add one route sentence. Run the REPL to see what that sentence does, then move down the rows and add the next sentence where the drawing needs it.

Copy this network into the REPL and press **Run**. R1 runs to the right, then its wire turns down to R2. The remaining resistors follow R2 downward until you place the next turn.

\`\`\`js
nP.global.fList = [1e9];
var r1 = nP.R(15);
var r2 = nP.R(15);
var r3 = nP.R(15);
var r4 = nP.R(15);
var r5 = nP.R(15);

var myNetwork = nP.nodal(
    ['R1', r1, 1, 2, 'R1.2 right corner down R2.1'],
    ['R2', r2, 2, 3],
    ['R3', r3, 3, 4],
    ['R4', r4, 4, 5],
    ['R5', r5, 5, 6],
    ['out', 1, 6]
);

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="progressive-sentences" :ref="element => setPreview('Adding sentences progressively', element)"></div>

1. On the R2 row, add \`'R2.2 down corner left R3.1'\` after node 3. Press **Run**. R3 turns left, and the remaining resistors follow.
2. On the R3 row, add \`'R3.2 left corner up R4.1'\` after node 4. Press **Run**. R4 turns up, and R5 follows.
3. On the R4 row, add \`'R4.2 up corner right R5.1'\` after node 5. Press **Run**. R5 turns right into the middle of the clockwise spiral.

Try typing just part of the first sentence and pressing **Run** after each change. This works in both a path line and a nodal row.

| What you type | What you see |
| --- | --- |
| \`R1.2\` | A dashed wire while you choose a direction. |
| \`R1.2 right\` | A straight wire to R2.1, the only other terminal on node 2. |
| \`R1.2 right corner\` | A dashed wire while you choose the turn. |
| \`R1.2 right corner down\` | A solid wire that turns down to R2.1. You can stop here. |
| \`R1.2 right corner down R2.\` | The same turn, dashed while you type the terminal number. |
| \`R1.2 right corner down R2.1\` | The completed wire. |

At a junction, name the destination so nP knows which way the main rail runs. If every row contains only an older approach hint, nP still reads those directions as approaching the terminal. Include a destination on at least one row to make the from-to meaning clear.

Keep the routes that already look right, including inferred straight wires and port leads. Use the preview to choose the next wire to describe. If a sentence names endpoints on different nodes, check the terminal and node numbers against your sketch.

### Completed clockwise spiral

\`\`\`js
nP.global.fList = [1e9];
var r1 = nP.R(15);
var r2 = nP.R(15);
var r3 = nP.R(15);
var r4 = nP.R(15);
var r5 = nP.R(15);

var myNetwork = nP.nodal(
    ['R1', r1, 1, 2, 'R1.2 right corner down R2.1'],
    ['R2', r2, 2, 3, 'R2.2 down corner left R3.1'],
    ['R3', r3, 3, 4, 'R3.2 left corner up R4.1'],
    ['R4', r4, 4, 5, 'R4.2 up corner right R5.1'],
    ['R5', r5, 5, 6],
    ['out', 1, 6]
);

var mySchematic = nP.schematic(myNetwork);
\`\`\`

<div data-schematic-preview="completed-spiral" :ref="element => setPreview('Completed clockwise spiral', element)"></div>

The [Schematics Reference](./reference/schematics.md) covers the complete syntax and drawing options.
`,R=["src"],T=JSON.parse('{"title":"Schematic sentences","description":"","frontmatter":{"outline":[2,3]},"headers":[],"relativePath":"schematic-sentences.md","filePath":"guide/schematic-sentences.md"}'),v={name:"schematic-sentences.md"},B=Object.assign(v,{setup(C){const h=new Map,o=c("/nP.js"),k=new Map(w.split(/^#{2,3} /m).slice(1).map(t=>{var s;return[t.split(`
`,1)[0],(s=t.match(/^```js\n([\s\S]*?)^```$/m))==null?void 0:s[1]]}));function e(t,s){s?h.set(t,s):h.delete(t)}function l(){for(const[t,s]of h){const i=k.get(t);if(!i){s.textContent="Schematic example is missing.";continue}const d={...window.nP,schematic(r,E){return window.nP.schematic(r,{...E,mount:s})}};try{new Function("nP",i)(d)}catch(r){s.textContent=`Unable to draw the schematic preview. ${r.message}`}}}return g(()=>{if(window.nP){l();return}const t=document.createElement("script");t.src=o,t.onload=l,t.onerror=()=>{for(const s of h.values())s.textContent="Unable to load the schematic preview."},document.head.appendChild(t)}),(t,s)=>(y(),m("div",null,[s[0]||(s[0]=a("",10)),n("div",{"data-schematic-preview":"symbol",ref:i=>e("Symbol",i)},null,512),s[1]||(s[1]=a("",3)),n("div",{"data-schematic-preview":"terminal",ref:i=>e("Terminal",i)},null,512),s[2]||(s[2]=a("",3)),n("div",{"data-schematic-preview":"port",ref:i=>e("Port",i)},null,512),s[3]||(s[3]=a("",3)),n("div",{"data-schematic-preview":"named-nodes",ref:i=>e("Named nodes",i)},null,512),s[4]||(s[4]=a("",3)),n("div",{"data-schematic-preview":"closed-circuit",ref:i=>e("Closed circuit",i)},null,512),s[5]||(s[5]=a("",3)),n("div",{"data-schematic-preview":"open-end",ref:i=>e("Open end",i)},null,512),s[6]||(s[6]=a("",3)),n("div",{"data-schematic-preview":"junction",ref:i=>e("Junction",i)},null,512),s[7]||(s[7]=a("",9)),n("div",{"data-schematic-preview":"right",ref:i=>e("right",i)},null,512),s[8]||(s[8]=a("",3)),n("div",{"data-schematic-preview":"left",ref:i=>e("left",i)},null,512),s[9]||(s[9]=a("",3)),n("div",{"data-schematic-preview":"up",ref:i=>e("up",i)},null,512),s[10]||(s[10]=a("",3)),n("div",{"data-schematic-preview":"down",ref:i=>e("down",i)},null,512),s[11]||(s[11]=a("",3)),n("div",{"data-schematic-preview":"corner",ref:i=>e("corner",i)},null,512),s[12]||(s[12]=a("",4)),n("img",{src:u(F),width:"280",height:"280",alt:"trfAuto symbol with terminal 1 at the center tap on the right, terminal 2 at the top, and terminal 3 at the bottom."},null,8,R),s[13]||(s[13]=a("",3)),n("div",{"data-schematic-preview":"mirror",ref:i=>e("mirror",i)},null,512),s[14]||(s[14]=a("",3)),n("div",{"data-schematic-preview":"alignX",ref:i=>e("alignX",i)},null,512),s[15]||(s[15]=a("",3)),n("div",{"data-schematic-preview":"alignY",ref:i=>e("alignY",i)},null,512),s[16]||(s[16]=a("",3)),n("div",{"data-schematic-preview":"cross",ref:i=>e("cross",i)},null,512),s[17]||(s[17]=a("",4)),n("div",{"data-schematic-preview":"move",ref:i=>e("move",i)},null,512),s[18]||(s[18]=a("",4)),n("div",{"data-schematic-preview":"rotate",ref:i=>e("rotate",i)},null,512),s[19]||(s[19]=a("",4)),n("div",{"data-schematic-preview":"aim-filter",ref:i=>e("Aim a coupled filter",i)},null,512),s[20]||(s[20]=a("",6)),n("div",{"data-schematic-preview":"box-clearance",ref:i=>e("boxClearance",i)},null,512),s[21]||(s[21]=a("",3)),n("div",{"data-schematic-preview":"wire-clearance",ref:i=>e("wireClearance",i)},null,512),s[22]||(s[22]=a("",6)),n("div",{"data-schematic-preview":"two-routes",ref:i=>e("Two routes from a tee",i)},null,512),s[23]||(s[23]=a("",3)),n("div",{"data-schematic-preview":"three-routes",ref:i=>e("Three routes from a four-way junction",i)},null,512),s[24]||(s[24]=a("",11)),n("div",{"data-schematic-preview":"junction-routes",ref:i=>e("Four-resistor example",i)},null,512),s[25]||(s[25]=a("",5)),n("div",{"data-schematic-preview":"progressive-sentences",ref:i=>e("Adding sentences progressively",i)},null,512),s[26]||(s[26]=a("",7)),n("div",{"data-schematic-preview":"completed-spiral",ref:i=>e("Completed clockwise spiral",i)},null,512),s[27]||(s[27]=n("p",null,[p("The "),n("a",{href:"./reference/schematics.html"},"Schematics Reference"),p(" covers the complete syntax and drawing options.")],-1))]))}});export{T as __pageData,B as default};
