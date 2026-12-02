<!-- Modified: 2026-12-02 -->
# Schematic authoring harness

Open `schematicAuthoring.html` for six drawing-input examples. The series network and terminated tee branch use comma-form component lines and an `out` row. The source/DUT/load figure uses explicit port annotations with reference nodes. The page also shows a coupled section in two terminal assignments and a rectangular resistor network. The examples load `dist/nP.js` and require only drawing descriptions.

Source code is deliberately linear: define a `paths`/`annotations` object, then pass it to `nP.schematic()`. Each drawing returns its SVG element, `svgText`, graph, topology, and error state. Copy PNG, Fit drawing, and Save SVG use the shared toolbar. See [Schematic authoring language](../developmentDocs/schematics/schematicLanguage.md) for the input rules and current implementation scope.
