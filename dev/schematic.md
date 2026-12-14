<!-- Modified: 2026-12-14 -->

# Schematic development harness

Open [schematic.html](../examples/schematic.html) with a local server. It shows 32
drawing-only examples. Open **Paths** under each drawing to see its input
array. Each component row gives its reference designator, symbol, and nodes in
terminal order. The final `['out', ...]` row sets external port order. Each
`corner` gives one turn.

All 32 cases use from-to routes. In
[Three distinct parallel lanes](../examples/schematic.html#three-lanes), L1's row describes
two wires, including the straight connection from L1.2 to X2.3.

In **Ring with a cross bridge**, the 75 Ω resistor joins the two four-port
junctions across the interior of the ring. Nodes 16 and 17 are the two
resistor connections. That branch crosses the interior of the ring without
intersecting another wire, so it needs no `cross` row.

The separate circuit builders in [schematicCases.js](schematicCases.js) and
[schematicStressCases.js](schematicStressCases.js) exercise automatic layout
in the Node tests. The showcase uses explicit drawing paths.
