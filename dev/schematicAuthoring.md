<!-- Modified: 2026-12-18 -->
# Schematic authoring harness

Open `examples/schematicAuthoring.html` for six drawing-input examples with from-to routes. The series network uses an `out` row. The terminated shunt uses port annotations to put both ports on one node, with separate routes from the wire junction to each port. The source/DUT/load figure uses port annotations with reference nodes. The coupled section with exchanged terminal assignments uses `open` for two unlabeled wire ends. The examples load `dist/nP.js` and require only drawing descriptions.

Source code is deliberately linear: define a drawing with `paths`, then pass its markings separately in `nP.schematic(drawing, { annotations })`. Each drawing returns its SVG element, `svgText`, graph, topology, and error state. Copy PNG, Fit drawing, and Save SVG use the shared toolbar. See [Schematic authoring language](../developmentDocs/schematics/schematicLanguage.md) for the input rules and current implementation scope.
