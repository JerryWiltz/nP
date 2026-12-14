<!-- Modified: 2026-12-14 -->
# Development pages

Open the [example gallery](../examples/index.html) to search the runnable HTML files.
Run `npm run dev:gallery` after adding a page or changing its title or request.
The gallery also groups individual schematics by circuit type and drawing method.

`examples/schottky.html` shows SMS7630 per-junction DC curves, fixed-bias RF and the
Schottky symbol using `D({model: 'SMS7630'})`.

`examples/hemtCommonSource.html` shows the ATF35143 SC-70 pHEMT adaptation with
automatic DC bias, RF response and the shared commonSource schematic.
`examples/hemtDieCommonSource.html` retains the die-only version.

`examples/mesfetNe760.html` shows the Intusoft-published commercial-family NE760
model with automatic DC bias, RF response and the shared commonSource schematic.

The HTML files in this directory are executable browser harnesses. Top-level
pages load `../dist/nP.js`; individual shape pages under `shapes/` load
`../../dist/nP.js`. Library behavior is defined under `src/`; the Markdown
files explain the analysis and record worked examples. Rebuild the bundle
after source changes, then keep a changed harness and its companion note
aligned.

| Harness | Focus | Companion note |
| --- | --- | --- |
| `examples/canonicalSymbols.html` | All 84 canonical SVG symbols, including semiconductor and source artwork | — |
| `examples/chartDefaults.html` | Built-in line chart, line table, and Smith chart defaults | — |
| `examples/pin.html` | PIN charge-storage external DC bias, dynamic RF/noise and own symbol | `pin.md` |
| `examples/noiseDiode.html` | Dedicated avalanche source, plot-derived reference and ENR/mismatch through a pad | `noiseDiode.md` |
| `examples/diode.html` | D(): 1N4148 DC curves, fixed-Q RF, noise and weak nonlinear estimates | `diode.md` |
| `examples/diodeBias.html` | External diode network DC bias before RF analysis | `diodeBias.md` |
| `examples/edgeCoupledFilter.html` | Coupled-line filter with amplifier cascade | — |
| `examples/intermodAnalysis.html` | Two-tone amplifier then attenuator sweep: IP3 from nodal and cascade | `intermodAnalysis.md` |
| `examples/manchester.html` | Manchester PSK transmit, cascade, and demodulation example | — |
| `examples/matrix.html` | Real and complex matrix operations | `matrix.md` |
| `examples/microstrip.html` | Microstrip line, coupled line, tee, divider, and thin-film resistor | `microstrip.md` |
| `examples/nodal.html` | Series and parallel nodal connections | `nodal.md` |
| `examples/noiseAnalysis.html` | Three amplifier constructor forms compared through nodal and cascade NF and output noise floor | `noiseAnalysis.md` |
| `examples/npn.html` | 2N3904/BFR93A curve tracer, fixed-Q RF, noise, stability and weak nonlinear estimates | `npn.md` |
| `examples/npnBias.html` | External divider bias solved automatically before NPN RF; DC operating-point table and all four S-parameters | `npnBias.md` |
| `examples/pnp.html` | 2N3906 signed PNP curves, fixed-Q RF, noise, stability and weak nonlinear estimates | `pnp.md` |
| `examples/resistorDC.html` | Two identical RF responses: with supply branch and DC solve, then without supply branch and RF only | `resistorDC.md` |
| `examples/schematic.html` | Guided and network-only schematics for 32 direct and stress circuits | `schematic.md` |
| `examples/schematicAuthoring.html` | Drawing descriptions: source/DUT figure, open paths, tee branch, coupled sections, mirror and ring | `schematicAuthoring.md` |
| `examples/seriesTee.html` | Series tee regression harness | — |
| `examples/timeDomain.html` | ASCII BER comparison and clocked PN7 through an attenuator and `demod()` | `timeDomain.md` |
| `examples/trf5Port.html` | nP hybrid power divider built from `trf()`, `trfAuto()`, Tees, and a 100 Ω isolation resistor | `trf5Port.md` |
| `examples/visualization.html` | Line chart, line table, and Smith chart smoke harness | `visualization.md` |
| `examples/watkinsJohnsonAmplifierExamples.html` | Cascaded amplifier gain and noise examples from application data | — |

Individual schematic-shape harnesses live in `shapes/`:

| Harness | Focus | Companion note |
| --- | --- | --- |
| `examples/branchline.html` | One-cell, multi-cell, and microstrip `branchline` layouts | `shapes/branchline.md` |
| `examples/bridgedT.html` | Upper bridges, downward shunts, variable component counts, Tee4 junctions and microstrip parts | `shapes/bridgedT.md` |
| `examples/commonEmitter.html` | Divider-biased NPN, automatic DC-before-RF and common-emitter layout with supply/emitter bypass capacitors | `shapes/commonEmitter.md` |
| `examples/edgeCoupledFilterShape.html` | Ideal/microstrip staircases, vertical flip, variable section counts and actual terminations | `shapes/edgeCoupledFilter.md` |
| `examples/parallelComposition.html` | Sequential, parallel and nested shape sections; direct tees, separate outputs and deferred-crossover errors | `shapes/parallelComposition.md` |
| `examples/groupedNetworks.html` | Shape groups in nodal: inferred boundaries, series–ladder–series, component reuse, divider/combiner paths and terminal-dot comparison | `shapes/groupedNetworks.md` |
| `examples/series.html` | `series` and generic layouts for two-port chains, bends, and nested networks | `shapes/series.md` |
| `examples/ladder.html` | Explicit `ladder` layout for ideal and microstrip line networks | `shapes/ladder.md` |
| `examples/powerDivider.html` | Wilkinson variants and a divider/combiner/ladder in one nodal network with three guided shapes | `shapes/powerDivider.md` |
| `examples/powerCombiner.html` | Explicit reflected views, microstrip symbols and variable arm lengths | `shapes/powerCombiner.md` |

The diode, matrix, nodal, and visualization notes mirror their harness scripts. The time-domain note contains the PN7 signal setup; its harness adds logging and plots. The microstrip note keeps equivalent standalone examples with different chart mount IDs. The noise and intermodulation notes are worked derivations with different example settings from their harnesses; they share the [Gupta connection-scattering derivation](../developmentDocs/analysis/guptaConnectionScattering.md).

Run the browser smoke check with:

```text
npm run dev:smoke
```

Use `npm run dev:smoke -- --firefox` for Firefox. The check opens every
`examples/*.html` page, reports page and console errors, and checks SVG output on its configured
chart pages. `examples/intermodAnalysis.html` uses
`nP.global.twoTone` before component construction and passes `.out()` tables
directly to charts and tables. `examples/noiseAnalysis.html` displays `noiseFloor` in dBm/Hz.

Raw papers, downloaded references, and equation notes belong under `dev/raw/`.
Repository-wide release and packaging plans belong under `developmentDocs/`.

Keep runnable HTML in `examples/`. Companion notes live in `dev/` or `dev/shapes/`.
Use `npm run dev:new -- pageName [divId ...]` to create a page and update the index.

- [commonSource.html](../examples/commonSource.html): self-biased JFET DC-before-RF analysis and relational common-source drawing; [notes](shapes/commonSource.md).

- [mosfetCommonSource.html](../examples/mosfetCommonSource.html): sourced MOSFET divider bias, DC-before-RF and shared amplifier layout; [notes](shapes/mosfetCommonSource.md).
- [mesfetCommonSource.html](../examples/mesfetCommonSource.html): MES1 reference-profile self-bias, DC-before-RF and shared common-source drawing; [notes](shapes/mesfetCommonSource.md).

- [varactor.html](../examples/varactor.html) — SMV1231-079LF C–V, externally solved reverse bias, RF and schematic; [notes](varactor.md).

- [zener.html](../examples/zener.html): archived BZX384-B4V7, external reverse bias, I–V and S-parameters.
