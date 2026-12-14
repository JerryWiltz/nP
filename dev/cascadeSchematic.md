<!-- Modified: 2026-12-14 -->

# Cascade schematic

Open [cascadeSchematic.html](../examples/cascadeSchematic.html) to compare two drawings of
the same cascade. The detail view shows each two-port `nodal()` stage with its
from-to routes. The microstrip bend turns the second stage as a unit, including
the corner in the wire from R1.2 to C2.1. The block view shows the two stages as
blocks with the bend between them.

Write the internal wire routes in each `nodal()` stage. The order of arguments
to `cascade()` sets the interstage connections.
