<!-- Modified: 2026-12-18 -->
# Component groups in nodal networks

`examples/groupedNetworks.html` demonstrates the grouped-row workflow. Put a group name around its component connection rows in `nodal()`, then pass the completed network to `schematic()`. The network rows include route sentences that place shared nodes at group boundaries. The schematic calls supply display settings.

Routes describe wires. Names organize the source. The examples show series–ladder–series, two repeated series groups using one resistor object four times, and parallel series/ladder paths between Wilkinson power-divider and power-combiner groups. Every example runs one nodal analysis. A group is metadata on component occurrences and does not create an intermediate nPort or a network block.

`nodalConnections.js` flattens the rows once before Gamma and W are constructed. The grouped and ordinary flat forms have the same matrices, S-parameters, noise and signal behavior. Each `_schematic.groups` record stores its declared group name and zero-based component occurrence indices. Reusing a component object does not merge its occurrences or group memberships.

Automatic and routed drawings use the same flattened rows regardless of group names.

The grouped syntax supports repeated names by using separate objects. Group values contain component rows, with one final ordinary `['out', ...]` row. Signal options remain an optional final argument after that row. Direct junctions and one-port terminations may be ordinary rows outside groups; all two-port occurrences must be covered by the groups for composed rendering. Section-level crossovers and automatic grouping of an entirely unannotated network remain future work.

## Dot comparison

The third drawing uses the defaults: `dots: {ports: true, nodes: true, terminals: false}`. The fourth reuses that same network with `dots: {terminals: true}`. It does not repeat the electrical analysis. External-port dots and dots on wires identifying numbered nodes remain visible in both drawings; the latter drawing adds dots at component lead-to-wire connections. Circled node-number labels remain visible independently of these options. Actual wire-junction dots and dots inside canonical artwork remain visible. All geometry and topology are identical between the views.
