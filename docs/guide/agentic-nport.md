<!-- Modified: 2026-12-29 -->
<script setup>
import { onUnmounted } from 'vue'
import { withBase } from 'vitepress'

let observer
function fitDemo(event) {
    const frame = event.target
    const body = frame.contentDocument.body
    if (!body) return
    body.querySelector('button[aria-label="Fit drawing"]')?.click()
    observer?.disconnect()
    observer = new ResizeObserver(() => {
        frame.height = Math.ceil(body.getBoundingClientRect().height) + 16
    })
    observer.observe(body)
}
onUnmounted(() => observer?.disconnect())
</script>

# Agentic nPort

**Describe your circuit. Let your agent write the nP code.** Give Codex, Claude or another coding assistant your requirements, existing code, or a scanned or hand-drawn schematic. The nP agent supplies the library knowledge and writes explicit code with named components, connections and results.

You can work in an ordinary folder outside this repository. Use npm or download the instructions and library separately.

## From a prompt to a Chebyshev filter in 47 seconds

I started a fresh Codex session with the HTML agent and the npm package. I gave it one request.

> I need a Chebyshev low-pass filter with 0.123 dB of passband ripple, a passband edge at 1.23 GHz, and at least 78.9 dB of rejection at 2.46 GHz. If the number of sections is even, add one more. Design the filter and analyze its response at 201 frequency points.

About 47 seconds later I had an HTML file. I supplied the specifications. Codex chose the nP functions and wrote the code.

The passband looked flat on a plot that covered more than 100 dB. As I recall, my next request was

> Show me a plot of the passband ripple.

For this demonstration, I added a third request.

> Replace the filter generator with individual inductors and capacitors. Use nodal analysis and include routing sentences for the schematic.

The live example uses ideal components and 50 Ω terminations. The minimum order is **nine**, already odd. Follow the four series inductors from left to right. Each `junction` sentence takes a branch down through a capacitor to ground.

The first plot shows **81.51 dB of rejection** at 2.46 GHz. The second shows the same filter from DC to 1.23 GHz, where S21 swings between 0 and −0.123 dB.

<iframe :src="withBase('/chebyshev-demo.html')" title="Nine-section Chebyshev ladder, S21 response and passband ripple" width="100%" height="1000" style="display:block;border:0;background:white" @load="fitDemo"></iframe>

### Complete HTML file

<<< ../public/chebyshev-demo.html

::: details Show the JavaScript for the nP REPL
Copy the entire block into the [REPL](./repl.md) and select **Run**.

<<< ../public/chebyshev-demo.html#filter-and-ripple{js}
:::

Save this code as `chebyshev-demo.html` beside `nP.js` and open it in a browser.

The code combines `fullSweep` and `passbandSweep` before calling `nP.nodal()` once. The first 201 results go to the full response plot and the next 201 go to the ripple plot. If new specifications require a different order, ask the agent to update the component rows and routes too.

[Open the live HTML](./chebyshev-demo.html) · <a :href="withBase('/chebyshev-demo.html')" download>Download HTML</a> · <a :href="withBase('/nP.js')" download>Download nP.js</a>

Save both files in the same folder to run the example offline. The first sweep uses 201 points from DC to 3.075 GHz so it includes both specified frequencies. The second uses all 201 points in the passband to show the closely spaced peaks near cutoff.

| Frequency | Required attenuation | Calculated attenuation |
| --- | ---: | ---: |
| 1.23 GHz | 0.123 dB passband edge | 0.123 dB |
| 2.46 GHz | At least 78.9 dB | 81.51 dB |

### How the routing sentences draw the ladder

I would draw this filter on paper by running the inductors across the top and then dropping a capacitor to ground at each junction. That's the order the agent used in `nP.nodal()`. The node numbers tell nP what connects. The routing sentences tell it which way to draw each wire.

Start with the two sentences on the first inductor's row.

```js
['L1', l1, 1, 2, 'L1.1 left port 1', 'L1.2 right L2.1'],
```

Read each sentence from its starting point. `L1.1` means terminal 1 of L1. From there, go **left** to port 1. That's why the first direction is `left` even though the filter runs from left to right. Now start at terminal 2 of L1 and go **right** to terminal 1 of L2. The next three inductor rows continue to the right, ending at port 2.

Now look at the dot between L1 and L2. That's node 2. Here's how C2 taps that wire.

```js
['C2', c2, 2, 7, 'junction 2 down C2.1', 'C2.2 down G2.1'],
```

- `junction 2 down C2.1` starts at the dot on node 2 and draws a wire **down** to the top of C2.
- `C2.2 down G2.1` starts at the bottom of C2 and draws a second wire **down** to ground. That's node 7.

L1, L2 and C2 already share node 2, so there's no need to insert a `Tee()`. The other four capacitors follow the same pattern. See [Junction routes](./schematic-sentences.md#junction-routes) for more examples.

## Start with npm

In the folder where you want to write circuits, run these commands with nP 0.50.1 or later.

```sh
npm install @jerrywiltz/np
npx np-init html
codex
```

The second command creates `AGENTS.md` in the current folder. Choose one environment.

| Command | What the assistant writes |
| --- | --- |
| `npx np-init html` | Standalone HTML pages |
| `npx np-init nodejs` | Node.js scripts |
| `npx np-init websites` | Code for an existing website |

Start Codex or your preferred coding assistant in that folder and describe your circuit. The assistant must be installed separately. For HTML, the guide uses a neighboring `nP.js` when present. Otherwise a page in the project root loads `./node_modules/@jerrywiltz/np/dist/nP.js`.

Running the same command again leaves a matching guide alone. If your instructions differ, `np-init` stops without replacing them. Use a separate folder or ask your assistant to read the installed guide directly, for example `node_modules/@jerrywiltz/np/nP-agents/html/AGENTS.md`.

## Choose your environment

Save the chosen instruction file as `AGENTS.md` in your working folder. If that folder already has agent instructions, preserve them and ask your coding assistant to read the nP instructions from a separate location.

| Environment | Agent instructions | What it uses |
| --- | --- | --- |
| Standalone HTML | [HTML agent](https://raw.githubusercontent.com/JerryWiltz/nP/master/nP-agents/html/AGENTS.md) | A local [nP.js browser bundle](./nP.js). |
| Node.js | [Node.js agent](https://raw.githubusercontent.com/JerryWiltz/nP/master/nP-agents/nodejs/AGENTS.md) | A local [nP.cjs bundle](https://raw.githubusercontent.com/JerryWiltz/nP/master/dist/nP.cjs) or an installed `@jerrywiltz/np` package. |
| Existing website | [Website agent](https://raw.githubusercontent.com/JerryWiltz/nP/master/nP-agents/websites/AGENTS.md) | The site's nP bundle or installed package and existing page structure. |
| Obsidian | [Obsidian agent](https://raw.githubusercontent.com/JerryWiltz/nP/master/nP-agents/obsidian/AGENTS.md) | The nP library supplied by the nPort RF Analysis plugin. |

Each instruction file stands alone. Locally supplied nP bundles support offline analysis; your coding assistant has its own connection requirements. The instructions describe the intended APIs and check the capabilities of the supplied library when needed. A matching version number alone does not establish that every build has the same features.

## Create a standalone HTML

Put the HTML agent and browser bundle in a fresh folder:

```text
my-circuit/
├── AGENTS.md
└── nP.js
```

Start a coding-assistant session in that folder and ask it to read `AGENTS.md`. Then describe the circuit and result you want. For example:

> Create an HTML file for a matched 50-ohm transmission line 25 mm long. Show its schematic and plot S21 phase from 1 to 3 GHz with 51 points.

The agent writes the HTML. Open the resulting file in a browser. For a drawing input, include readable component values and indicate which wire crossings connect. The agent can ask about ambiguous values or connections.

## Work in Node.js

For the standalone CommonJS setup, use:

```text
my-calculation/
├── AGENTS.md
└── nP.cjs
```

Use the Node.js agent in this folder. For example:

> Write and run a Node.js script that reports S11 and S21 for a 5 nH series inductor at 2 GHz, with 50-ohm reference impedances.

The agent writes a `.cjs` script using the adjacent bundle. A project with the npm package can instead use an ES-module script. Node calculations use terminal tables or requested data files; browser chart helpers need a browser environment.

## Use an existing website or Obsidian vault

For a website, provide its existing project and the website agent. Describe where the result belongs. It uses the site's loading and lifecycle conventions and mounts nP output in the intended page section.

For Obsidian, start your coding-assistant session at the vault root and explicitly ask it to read the Obsidian agent file. Development builds of nPort RF Analysis include that file in the plugin folder; published plugin releases may not yet include it. If absent, use the downloaded instructions. The plugin supplies its own pinned nP library, so do not copy a browser bundle into the vault.

Ask for a note containing the requested circuit and results. The agent writes an `npjs` block. Open the note in Reading view and select **Run**. See [Using the REPL](./using-the-repl.md) for the separate browser playground.

## Keep the request simple

State the circuit or desired behavior, known values, frequency or time range, and requested outputs. You do not need to choose nP constructors or type the JavaScript. Existing code and viewable sketches are valid starting points.

By default the agent writes code. Ask it to run or verify the result when you want that work too. It keeps the circuit steps visible and uses nP's built-in displays. Further explanation is available when you ask for it.

For the manual first example, continue to [Hello nPort](./hello-nport.md). The [Introduction](./introduction.md) explains the main nP workflows.
