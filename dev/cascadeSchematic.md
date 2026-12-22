<!-- Modified: 2026-12-19 -->

# Cascade schematic

Open [cascadeSchematic.html](../examples/cascadeSchematic.html) to compare two views of the same network.

- By default, the first nodal stage and bend appear together as one cascade block. The second nodal stage gets its own block.
- With `view: 'detail'`, the first nodal block, microstrip bend and second nodal block appear separately.

The last two drawings call `nP.schematic()` on each nodal network separately so you can see its components, node numbers and wire routes.
