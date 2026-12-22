<!-- Modified: 2026-12-18 -->
# Branchline schematic guidance

`examples/branchline.html` shows four connected networks: an ideal one-cell ring with series components in two arms, a two-cell ideal network, a one-cell microstrip network, and a microstrip network with four series resistors added to one arm. Each calls `nP.nodal()` and passes the network to `nP.schematic()`. The ideal networks use shared nodes and route sentences. The microstrip networks retain the physical `mtee()` components.

Four external ports anchor the corners in top-left, top-right, bottom-right, bottom-left order. Junctions form the corners and shared cell boundaries; each arm may contain one or more two-port components. The four-resistor example checks that a longer mixed-symbol arm determines the cell size while the renderer preserves component order and actual port connections.

Set `g.fList` before creating the RF components. The examples use 2 GHz; the layout itself does not depend on a frequency sweep.

The microstrip examples mirror the lower junctions to preserve their terminal order while routing the lower arm from left to right.

## Routing

The example specifies wire routes directly on the component rows. Follow the numbered terminals and shared nodes across rows. The group names and the filename do not select a layout.
