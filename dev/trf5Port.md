<!-- Modified: 2026-12-14 -->
# Transformer hybrid power divider

`examples/trf5Port.html` builds the DigiKey hybrid divider with nP components. T1 is
`trf(Math.sqrt(2))`, matching the 25 Ω seen at T2's center tap to the 50 Ω
input. T2 is `trfAuto()`, an ideal center-tapped autotransformer. Wire junctions connect
the 100 Ω isolation resistor across the output ports.

At 2 GHz with 50 Ω port references, the ideal network produces −3.01 dB at
each output, with near-zero input/output reflections and output-to-output
coupling. Route sentences place the input on the left, the outputs on the
right, and the isolation resistor between the output branches.

The tables display reflection and isolation as linear magnitudes so ideal zeros
remain finite. Transmission remains in dB, showing the −3.01 dB output split.

## Splitter followed by a combiner

The second case builds one two-port `nodal()` network containing six individual
components: both transformer arrangements and both isolation resistors. It reuses
the first example's individual component objects, without inserting its completed
`hybridDivider` as a block. Nodes 40 and 41 connect the splitter's two paths to
the combiner. The combiner's center tap feeds `t3`, whose port 1 is the final
external output at node 2. This uses the reciprocal transformer arrangement in
the combining direction.

For an ideal matched pair with direct, equal-phase connections, the result has
unit transmission magnitude (0 dB) and zero reflection magnitude. The table shows
the four two-port S-parameters, with reflection in linear magnitude and transmission
in dB. This avoids passing negative infinity from `20 * log10(0)` to `lineTable()`.

From-to route sentences on the second network's named component rows draw
nodes 40 and 41 as parallel runs from splitter to combiner. Each 100 Ω
isolation resistor taps the middle leg of both two-corner rails. Both taps
on each rail share one electrical node.
The drawing requests `boxClearance: 80` to leave room between symbol bodies.
