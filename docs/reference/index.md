<!-- Modified: 2026-12-23 -->
# nPort API Reference

Use this reference to look up signatures, options, units, and returned data. For a first circuit, see [Hello, nPort!](../hello-nport.md) and the [Tutorial](../tutorial.md).

Signatures put each argument on its own line. Option and return tables list one field or method per line.

| To look up | Go to |
| --- | --- |
| How to connect a circuit and request RF, DC, noise, intermodulation, or detection | [Networks and analyses](./networks.md) |
| Stored S-parameter, noise, signal, and analysis records and their accessors | [nPort result objects](./nport-results.md) |
| Which results to request and what the returned table contains | [Network output](./network-output.md) |
| Supported output units, conversion rules, and selecting columns from I–V and C–V curves | [Output units and device curves](./output-units-and-curves.md) |
| Signature, units, and DC and RF behavior of lumped parts, sources, junctions, and terminations | [Basic components](./basic-components.md) |
| Ideal and microstrip line models, coupled-line ports, and physical options | [Transmission lines and coupled lines](./transmission-lines.md) |
| Microstrip discontinuities, ideal transformer ratios, and hybrid coupling | [Junctions, transformers, and couplers](./passive-rf-components.md) |
| Gain and attenuation, thin-film resistors, vias, and low-pass synthesis | [RF building blocks and filter synthesis](./rf-building-blocks.md) |
| Built-in and custom semiconductor models, diode terminals and bias, I–V and C–V curves, and RF power detection | [Diodes](./diodes.md) |
| NPN and PNP constructor options, Gummel–Poon parameters, I–V curves, and amplifier bias | [Bipolar transistors](./bipolar-transistors.md) |
| JFET, MOSFET, MESFET, and HEMT options, model parameters, and bias | [Field-effect transistors](./fets.md) |
| Sampling grids, modulation, network signal propagation, reception, and VNA modes | [Time-domain and digital signals](./signals.md) |
| Complex numbers, matrices, and solving real or complex linear systems | [Engineering math](./engineering-math.md) |
| Display measurement data in a line chart, Smith chart, table, or log | [Charts, tables, and logs](./charts-and-tables.md) |
| How to write a drawing, control routes, or look up a display option | [Schematics](./schematics.md) |
| Editor, Run button, and page helpers used by older HTML files | [Legacy browser API](./legacy-browser-api.md) |

## Run an example

- **Run the HTML file locally.** Save the complete example in a folder with `nP.js` and open the HTML file in a browser. Both files work offline. [Download nP.js](../nP.js)
- **Run the code in the REPL.** Copy the JavaScript between the `<script>` and `</script>` tags, paste it into the editor, and click **Run**. For a JavaScript-only example, copy the whole code block. The REPL loads `nP.js` for you. [Open the REPL](../repl.md)

For Node.js, import `@jerrywiltz/np` in an ES module or use `require('@jerrywiltz/np')` in CommonJS. Circuit construction and numerical results work in Node.js. Drawings, charts, and HTML tables use a browser DOM.

This reference covers nP 0.50.1, which adds [agent setup](../agentic-nport.md#start-with-npm) to the [0.50.0 release](../whats-new-0-50-0.md). Check `nP.version` when using an installed package or the Obsidian plugin, which can ship a different build.
