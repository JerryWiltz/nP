<!-- Modified: 2026-12-04 -->
# Development pages

Open the [schematic gallery](schematicGallery.html) to browse drawings by
circuit type and drawing method across `dev/` and `engineeringTest/`.

After adding an HTML file that calls `nP.schematic()` under
`engineeringTest/`, run `npm run dev:gallery` from the repo root. The command
adds unlisted pages to **Additional engineering tests**. To place a page
under a circuit type or link directly to several drawings, add those links
to the appropriate gallery section and rerun the command.

`schottky.html` shows SMS7630 per-junction DC curves, fixed-bias RF and the
Schottky symbol using `D({model: 'SMS7630'})`.

`shapes/hemtCommonSource.html` shows the ATF35143 SC-70 pHEMT adaptation with
automatic DC bias, RF response and the shared commonSource schematic.
`shapes/hemtDieCommonSource.html` retains the die-only version.

`shapes/mesfetNe760.html` shows the Intusoft-published commercial-family NE760
model with automatic DC bias, RF response and the shared commonSource schematic.

The HTML files in this directory are executable browser harnesses. Top-level
pages load `../dist/nP.js`; individual shape pages under `shapes/` load
`../../dist/nP.js`. Library behavior is defined under `src/`; the Markdown
files explain the analysis and record worked examples. Rebuild the bundle
after source changes, then keep a changed harness and its companion note
aligned.

| Harness | Focus | Companion note |
| --- | --- | --- |
| `canonicalSymbols.html` | All 84 canonical SVG symbols, including semiconductor and source artwork | — |
| `chartDefaults.html` | Built-in line chart, line table, and Smith chart defaults | — |
| `pin.html` | PIN charge-storage external DC bias, dynamic RF/noise and own symbol | `pin.md` |
| `noiseDiode.html` | Dedicated avalanche source, plot-derived reference and ENR/mismatch through a pad | `noiseDiode.md` |
| `diode.html` | D(): 1N4148 DC curves, fixed-Q RF, noise and weak nonlinear estimates | `diode.md` |
| `diodeBias.html` | External diode network DC bias before RF analysis | `diodeBias.md` |
| `edgeCoupledFilter.html` | Coupled-line filter with amplifier cascade | — |
| `intermodAnalysis.html` | Two-tone amplifier then attenuator sweep: IP3 from nodal and cascade | `intermodAnalysis.md` |
| `manchester.html` | Manchester PSK transmit, cascade, and demodulation example | — |
| `matrix.html` | Real and complex matrix operations | `matrix.md` |
| `microstrip.html` | Microstrip line, coupled line, tee, divider, and thin-film resistor | `microstrip.md` |
| `nodal.html` | Series and parallel nodal connections | `nodal.md` |
| `noiseAnalysis.html` | Three amplifier constructor forms compared through nodal and cascade NF and output noise floor | `noiseAnalysis.md` |
| `npn.html` | 2N3904/BFR93A curve tracer, fixed-Q RF, noise, stability and weak nonlinear estimates | `npn.md` |
| `npnBias.html` | External divider bias solved automatically before NPN RF; DC operating-point table and all four S-parameters | `npnBias.md` |
| `pnp.html` | 2N3906 signed PNP curves, fixed-Q RF, noise, stability and weak nonlinear estimates | `pnp.md` |
| `resistorDC.html` | Two identical RF responses: with supply branch and DC solve, then without supply branch and RF only | `resistorDC.md` |
| `schematic.html` | Guided and network-only schematics for 32 direct and stress circuits | `schematic.md` |
| `schematicAuthoring.html` | Drawing descriptions: source/DUT figure, open paths, tee branch, coupled sections, mirror and ring | `schematicAuthoring.md` |
| `seriesTee.html` | Series tee regression harness | — |
| `timeDomain.html` | ASCII BER comparison and clocked PN7 through an attenuator and `demod()` | `timeDomain.md` |
| `trf5Port.html` | nP hybrid power divider built from `trf()`, `trfAuto()`, Tees, and a 100 Ω isolation resistor | `trf5Port.md` |
| `visualization.html` | Line chart, line table, and Smith chart smoke harness | `visualization.md` |
| `watkinsJohnsonAmplifierExamples.html` | Cascaded amplifier gain and noise examples from application data | — |

Individual schematic-shape harnesses live in `shapes/`:

| Harness | Focus | Companion note |
| --- | --- | --- |
| `shapes/branchline.html` | One-cell, multi-cell, and microstrip `branchline` layouts | `shapes/branchline.md` |
| `shapes/bridgedT.html` | Upper bridges, downward shunts, variable component counts, Tee4 junctions and microstrip parts | `shapes/bridgedT.md` |
| `shapes/commonEmitter.html` | Divider-biased NPN, automatic DC-before-RF and common-emitter layout with supply/emitter bypass capacitors | `shapes/commonEmitter.md` |
| `shapes/edgeCoupledFilter.html` | Ideal/microstrip staircases, vertical flip, variable section counts and actual terminations | `shapes/edgeCoupledFilter.md` |
| `shapes/parallelComposition.html` | Sequential, parallel and nested shape sections; direct tees, separate outputs and deferred-crossover errors | `shapes/parallelComposition.md` |
| `shapes/groupedNetworks.html` | Shape groups in nodal: inferred boundaries, series–ladder–series, component reuse, divider/combiner paths and terminal-dot comparison | `shapes/groupedNetworks.md` |
| `shapes/series.html` | `series` guidance and blind detection for two-port chains, bends, and nested networks | `shapes/series.md` |
| `shapes/ladder.html` | Blind `ladder` detection for ideal and microstrip line networks | `shapes/ladder.md` |
| `shapes/powerDivider.html` | Wilkinson variants and a divider/combiner/ladder in one nodal network with three guided shapes | `shapes/powerDivider.md` |
| `shapes/powerCombiner.html` | Explicit reflected views, independent divider detection, microstrip symbols and variable arm lengths | `shapes/powerCombiner.md` |

The diode, matrix, nodal, and visualization notes mirror their harness scripts. The time-domain note contains the PN7 signal setup; its harness adds logging and plots. The microstrip note keeps equivalent standalone examples with different chart mount IDs. The noise and intermodulation notes are worked derivations with different example settings from their harnesses; they share the [Gupta connection-scattering derivation](../developmentDocs/analysis/guptaConnectionScattering.md).

Run the browser smoke check with:

```text
npm run dev:smoke
```

The check opens every top-level `dev/*.html` page and every `dev/shapes/*.html`
page, reports page and console errors, and checks SVG output on its configured
chart pages. `intermodAnalysis.html` uses
`nP.global.twoTone` before component construction and passes `.out()` tables
directly to charts and tables. `noiseAnalysis.html` displays `noiseFloor` in dBm/Hz.

Raw papers, downloaded references, and equation notes belong under `dev/raw/`.
Repository-wide release and packaging plans belong under `developmentDocs/`.

Name harnesses and notes with lower camelCase basenames. Companion `.html`
and `.md` files share a basename. Individual shape pages belong under
`dev/shapes/`; the combined showcase stays at `dev/schematic.html`. The
conventional `README.md` and `AGENTS.md` names and the separate `dev/raw/`
rules are exceptions. `npm run dev:new -- pageName [divId ...]` uses the page
name exactly as given.

- [shapes/commonSource.html](shapes/commonSource.html): self-biased JFET DC-before-RF analysis and relational common-source drawing; [notes](shapes/commonSource.md).

- [shapes/mosfetCommonSource.html](shapes/mosfetCommonSource.html): sourced MOSFET divider bias, DC-before-RF and shared amplifier layout; [notes](shapes/mosfetCommonSource.md).
- [shapes/mesfetCommonSource.html](shapes/mesfetCommonSource.html): MES1 reference-profile self-bias, DC-before-RF and shared common-source drawing; [notes](shapes/mesfetCommonSource.md).

- [varactor.html](varactor.html) — SMV1231-079LF C–V, externally solved reverse bias, RF and schematic; [notes](varactor.md).

- [zener.html](zener.html): archived BZX384-B4V7, external reverse bias, I–V and S-parameters.
