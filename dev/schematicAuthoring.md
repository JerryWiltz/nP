<!-- Modified: 2026-12-03 -->
# Schematic authoring harness

Open `schematicAuthoring.html` for six drawing-input examples with from-to routes. The series network and terminated tee branch use an `out` row. The source/DUT/load figure uses explicit port annotations with reference nodes. The coupled section with exchanged terminal assignments uses `open` for two unlabeled wire ends. The examples load `dist/nP.js` and require only drawing descriptions.

Source code is deliberately linear: define a `paths`/`annotations` object, then pass it to `nP.schematic()`. Each drawing returns its SVG element, `svgText`, graph, topology, and error state. Copy PNG, Fit drawing, and Save SVG use the shared toolbar. See [Schematic authoring language](../developmentDocs/schematics/schematicLanguage.md) for the input rules and current implementation scope.
