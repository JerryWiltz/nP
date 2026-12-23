<!-- Modified: 2026-12-23 -->
# nP

JavaScript tools for RF and microwave network analysis. Build n-port circuits, draw schematics, calculate S-parameters, model sampled signals, and display results as line charts, tables, or Smith charts. nP runs in browsers and is distributed as ESM, CommonJS, and UMD bundles.

The current version is `0.50.1`. APIs may evolve before a stable release.

## What's new in nP 0.50.0

Connect components at a shared node, solve a transistor's DC bias and plot its RF response from the same network. Draw the network with route sentences or create a standalone schematic for an article. Group, rotate and mirror circuit sections and save the drawing as SVG.

See [What's new in nP 0.50.0](https://jerrywiltz.github.io/nP/whats-new-0-50-0.html), the [release notes](https://github.com/JerryWiltz/nP/blob/master/CHANGELOG.md#0500--2026-12-21) and the [Schematic gallery](https://jerrywiltz.github.io/nP/schematic-gallery.html).

## Install

```sh
npm install @jerrywiltz/np
```

To have a coding assistant write your circuits, choose one guide with nP 0.50.1 or later. For standalone HTML, run the following in your project folder.

```sh
npx np-init html
codex
```

Use `npx np-init nodejs` for Node.js or `npx np-init websites` for an existing site. The command creates `AGENTS.md` and preserves existing files. Start your preferred assistant in the same folder. See [Agentic nPort](https://jerrywiltz.github.io/nP/agentic-nport.html).

An HTML page in the project root can load the installed bundle with `<script src="./node_modules/@jerrywiltz/np/dist/nP.js"></script>`.

For a plain HTML page, download the [browser bundle](https://raw.githubusercontent.com/JerryWiltz/nP/master/dist/nP.js) as `nP.js` and load it with a script tag. The bundle exposes the global `nP` object.

## Quick start

This example builds a series resistor and inductor, extracts their S-parameters, and plots them:

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>nP RF analysis</title>
</head>
<body>
    <div id="chart"></div>
    <script src="./nP.js"></script>
    <script>
        nP.global.fList = nP.global.fGen(0.1e9, 6e9, 101);

        var r1 = nP.R(25);
        var l1 = nP.L(2e-9);
        var circuit = nP.nodal(
            [r1, 1, 2],
            [l1, 2, 3],
            ['out', 1, 3]
        );

        var response = circuit.out('s11dB', 's21dB');
        nP.lineChart({
            inputTable: [response],
            mount: '#chart',
            title: 'Series R-L response',
            metricPrefix: 'giga'
        });
    </script>
</body>
</html>
```

The normal flow is to set analysis frequencies, create components, connect them with `nP.nodal()` or a two-port cascade, call `.out(...)`, and display the resulting table. See [Hello, nPort!](docs/guide/hello-nport.md), [Connecting nPorts](docs/guide/connecting-nports.md), and the [circuit examples](docs/guide/circuit-examples.md) for more circuits.

## Schematics

Put shape names beside connection rows in `nodal()`, then draw the completed network. Using the R–L components from the quick start:

```js
// Shape guidance stays beside the circuit connections
var drawnCircuit = nP.nodal(
    {series: [
        [r1, 1, 2],
        [l1, 2, 3]
    ]},
    ['out', 1, 3]
);
nP.schematic(drawnCircuit);
```

Several groups can describe arrangements such as series–ladder–series, using separate objects for repeated shape names. The renderer derives section boundaries from the ordinary electrical connections. Groups preserve component reuse and produce one nodal network. Existing flat `nodal()` syntax remains supported; without groups, `schematic()` tries whole-network detection and then the generic layout. Its returned `detected` object reports independent recognition.

The drawing includes **Copy as png** and **Fit drawing** buttons. See [Schematics](docs/guide/schematics.md) for the grouped workflow and the [shape vocabulary](developmentDocs/schematics/schematicShapeVocabulary.md) for supported arrangements and limits.

## Module usage

```js
// ES module
import * as nP from '@jerrywiltz/np';
```

```js
// CommonJS
const nP = require('@jerrywiltz/np');
```

The local build outputs are `dist/nP.esm.js`, `dist/nP.cjs`, and the browser bundle `dist/nP.js`. The package uses the `@jerrywiltz` scope to distinguish it from the unrelated unscoped `np` package.

## Sampled signals

Use `nP.global.tList` to define uniform sample times before calling `waveform()` or `FFT()`. The FFT returns complex frequency bins and chart-ready output tables:

```js
var g = nP.global;
// 256 samples at 256 kHz cover one 1 ms period, excluding the repeated endpoint.
// tGen includes both endpoints, so the last time is 255 / 256000 seconds.
g.tList = g.tGen(0, 255e-3 / 256, 256);
g.fList = [];

var square = nP.waveform({shape: 'square', period: 1e-3});
var samples = square.out('samples');
// FFT populates g.fList with the frequencies of the output bins.
var spectrum = nP.FFT(samples);

var timeTable = square.out('waveform');
var frequencyTable = spectrum.out('dBV');
nP.lineChart({inputTable: [timeTable], title: 'Square wave'});
nP.lineChart({inputTable: [frequencyTable], title: 'Square-wave spectrum', metricPrefix: 'kilo'});
```

`mod()` and `demod()` send sampled digital signals or VNA tones through n-port circuits. Start with [Digital signals](docs/guide/digital-signals.md), then see the [waveform](docs/tech-notes/5-signals-and-frequency-domain-analysis/5.2-waveform/index.md), [FFT](docs/tech-notes/5-signals-and-frequency-domain-analysis/5.3-fft/index.md), [mod](docs/tech-notes/5-signals-and-frequency-domain-analysis/5.4-modulation/index.md), and [VNA](docs/tech-notes/6-rf-measurements-and-instrumentation/6.2-vna-time-domain/index.md) notes for the engineering details.

## Capabilities

| Area | Main API | Detailed guide |
| --- | --- | --- |
| Analysis settings | `global`, `global.fGen()`, `global.tGen()` | [Global settings](docs/guide/global-settings.md) |
| Lumped and ideal RF parts | `R()`, `L()`, `C()`, `Tee()`, `Tlin()`, `Tclin()`, `Coupler180()` | [RF constructors](docs/guide/rf-constructors.md) |
| Network assembly | `nodal()`, `cascade()`, `nPort.cas()` | [Connecting nPorts](docs/guide/connecting-nports.md) |
| S-parameters and output tables | `nPort.out()` | [nPort object](docs/guide/nport-object.md) |
| Noise and intermodulation | `NF21dB`, `noiseFloor`, IM and OIP selectors | [Noise](docs/guide/noise.md), [Intermodulation](docs/guide/intermodulation.md) |
| Physical microstrip | `mlin()`, `mclin()`, `mtee()`, and related models | [Microstrip](docs/guide/microstrip.md) |
| Diodes | `D()` with signal/Schottky records; legacy `diode1N4148()` | [Diodes and active components](docs/guide/diodes-and-active-components.md) |
| Digital signals | `waveform()`, `PN()`, `mod()`, `demod()`, `bitErrorRate()` | [Digital signals](docs/guide/digital-signals.md) |
| Math | `complex()`, `matrix()`, `FFT()`, `invFFT()` | [Math](docs/guide/math.md), [FFT in nPort](docs/tech-notes/5-signals-and-frequency-domain-analysis/5.3-fft/index.md) |
| Visualization | `lineChart()`, `lineTable()`, `smithChart()`, `log()` | [Charts, tables, and logs](docs/guide/charts-tables-and-logs.md) |
| Schematics | `schematic()` | [Schematics](docs/guide/schematics.md), [Shape vocabulary](developmentDocs/schematics/schematicShapeVocabulary.md) |

The older combined RLC constructors remain available for compatibility. New circuit examples favor named individual parts and explicit `nP.nodal()` connections.

## Documentation

Read the [published nP documentation](https://jerrywiltz.github.io/nP/) or try the [online REPL](https://jerrywiltz.github.io/nP/repl.html). The source pages are in [`docs/`](docs/). Engineering notes and model provenance are in [`developmentDocs/`](developmentDocs/); browse the [searchable example gallery](examples/index.html) locally.

The related **nPort RF Analysis** Obsidian plugin executes nP examples inside Markdown notes. It is maintained in a separate repository and uses its own pinned nP bundle.

## Development

Use Node.js 22 and npm to match CI. For a cloned repository, `npm ci` installs the dependency versions recorded in the lockfile.

```sh
git clone https://github.com/JerryWiltz/nP.git
cd nP
npm ci
npm run lint
npm test
npm run build
```

`npm run lint` checks hand-maintained JavaScript in `src/`, `scripts/`, `test/`, and root build configurations for likely bugs, unused variables and overwritten assignments. It runs in CI before tests and builds; it does not rewrite files or enforce formatting. Generated bundles and symbol maps are excluded. Destructuring that intentionally excludes a field from the remaining object is allowed.

`npm run check:equations` runs the separate math.js algebra, derivative and SI-dimension audit. The Taylor polynomial issue is fixed; it still reports the legacy diode's exponential-clamp derivatives and exits with failure. See its [coverage and findings](developmentDocs/analysis/equationAudit.md). It is not yet a CI gate.

`src/index.js` is the public source entry point. `npm run docs:dev` starts the local documentation site; `npm run docs:build` verifies it. `npm run build:plugin` creates `dist/nP.plugin.esm.js` for an intentional update of the separately maintained Obsidian plugin; that bundle is not included in the npm package.

## Help and maintainer

For questions and bug reports, use [GitHub Issues](https://github.com/JerryWiltz/nP/issues). nP is maintained by [Jerry Wiltz](https://github.com/JerryWiltz).

## License

[MIT](LICENSE) © Jerry Wiltz
