<!-- Modified: 2026-12-14 -->
# Power-divider schematic guidance

Open `examples/powerDivider.html` to compare three single-stage, two-way Wilkinson arrangements:

- An ideal divider with 70.71 Ω quarter-wave lines and a 100 Ω isolation resistor at 2 GHz.
- The same connections using `mtee()` and `mlin()` symbols. Its illustrative dimensions are not a tuned physical design.
- Two arms containing different numbers and types of two-port components. This tests layout coverage and spacing rather than matching or isolation performance.

The ideal examples use route sentences on the nodal rows. The splitter tee feeds the two line arms. At the outputs, the 100 Ω resistor connects to shared wire nodes at ports 2 and 3. The microstrip example keeps the physical junctions.

## How the board supplies the layout

The definition in `src/np-chart/src/schematicShapeBoards.js` supplies three named junction cells, two turning arm lanes, a vertical resistor lane, and the external port sides. The arm lanes accept one or more two-port components; the isolation lane accepts resistor components. All component occurrences must be accounted for.

ORI uses its shared connection contraction and slot assignment to bind actual junctions and paths to these cells. Its shared `byAxis` spacing measures symbol terminal spans and required wire boxes, then grows horizontal and vertical pitches independently. The longer arm determines the horizontal pitch; the resistor lane determines output separation. The symmetric cell positions preserve the input centerline even when arm contents differ. Shorter arms receive real end wires rather than invented components or nodes.

A turning lane walks the repeated component/wire tiles on its final straight segment and connects its entry with the shared corner-wire operation. The corner has no dot and is separated from symbols by straight wire boxes. Rotation, reflection, annotations, SVG output, and PNG copying use the existing common code. There is no Wilkinson-specific JavaScript matcher or placement callback.

This first variant covers a single two-way divider with three junctions. Multistage Wilkinson networks and resistive dividers require further board descriptions; this definition does not silently flatten them into the single-stage drawing.

## Divider followed by a combiner and ladder

The fourth example uses one `nodal()` call for twelve parts. Nodes 40 and 41 connect the upper and lower tracks between the divider and combiner and carry both isolation resistors. Node 50 connects the combiner to two series 5 nH inductors. The junction between the inductors connects a 1 pF shunt capacitor terminated in `Short()`. The route sentences set the wire directions.

## Layout selection

The unrouted examples request `{shapes: ['powerDivider']}`. Route sentences specify their own layout.

## Junction-only networks

The final three drawings use `Tee()` with two `Tlin()` arms, `mtee()` with two `mlin()` arms, and `Tee4()` with three `Tlin()` arms. They use the same family name and need no isolation resistor. These are not matched or isolated divider designs. The divider page requests the divider view; the combiner page requests the reflected view.

ORI reads common/branch roles from symbol metadata, traces all arms, measures their bounds and places balanced output tracks. The same operation supports `Tee5()` and future line-junction families declaring these roles. Arm chains may contain straight two-port components or upstream two-port network blocks; multiple-junction trees remain outside this variant. Each wire/corner box retains its electrical node, and the complete connection receives one numbered marker.
