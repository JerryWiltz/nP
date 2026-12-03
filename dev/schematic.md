<!-- Modified: 2026-12-02 -->

# Schematic development harness

Open [schematic.html](schematic.html) with a local server. It shows 32
drawing-only examples. Open **Paths** under each drawing to see its input
array. Each component row gives its reference designator, symbol, nodes in
terminal order, and approach to a named terminal. The final `['out', ...]`
row sets external port order. Each `corner` gives one turn.

In **Ring with a cross bridge**, the 75 Ω resistor joins the two four-port
junctions across the interior of the ring. Nodes 16 and 17 are the two
resistor connections. That branch crosses the interior of the ring without
intersecting another wire, so it needs no `cross` row.

The separate circuit builders in [schematicCases.js](schematicCases.js) and
[schematicStressCases.js](schematicStressCases.js) exercise automatic layout
in the Node tests. The showcase uses explicit drawing paths.
