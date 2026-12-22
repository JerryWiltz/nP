<!-- Modified: 2026-12-18 -->
# Power-divider schematic guidance

Open `examples/powerDivider.html` to compare three single-stage, two-way Wilkinson arrangements:

- An ideal divider with 70.71 Ω quarter-wave lines and a 100 Ω isolation resistor at 2 GHz.
- The same connections using `mtee()` and `mlin()` symbols. Its illustrative dimensions are not a tuned physical design.
- Two arms containing different numbers and types of two-port components. This tests layout coverage and spacing rather than matching or isolation performance.

The ideal examples use route sentences on the nodal rows. The splitter tee feeds the two line arms. At the outputs, the 100 Ω resistor connects to shared wire nodes at ports 2 and 3. The microstrip example keeps the physical junctions.

## Routing

The example specifies wire routes directly on the component rows. Follow the numbered terminals and shared nodes across rows. The group names and the filename do not select a layout.
