<!-- Modified: 2026-12-18 -->
# Series schematic guidance

Open [series.html](../../examples/series.html) to compare series routes. The reference is the user's
`seriesOf2Ports.jpg` sketch: a straight path with two resistor symbols and no branches.
The earlier JSON definition has been retired. The sketch and printable SVG remain visual references.

The first network routes two resistors explicitly. The second leaves both rows unrouted for automatic placement.

The third drawing includes an
`mbend()` and shows that the unbranched route may turn. The fourth builds five
resistors through nested nodal results. The immediate upstream result appears as a nodal block. The browser bundle must be rebuilt after changes to `schematic.js`.
