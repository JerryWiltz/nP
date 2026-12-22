<!-- Modified: 2026-12-18 -->
# Parallel and nested routes

Open `examples/parallelComposition.html` after rebuilding `dist/nP.js`. Each example has one `nodal()` network. The resistor and ladder examples use shared nodes and explicit routes. The nested splitter and crossover fixture use explicit Tee stages. Component values illustrate layout rather than RF matching.

The page shows:

1. Two resistor paths on shared nodes.
2. A series path above a ladder path.
3. A nested splitter feeding two amplifiers, beside a ladder track, with all three paths joining a `Tee4()`.
4. Nested splitting into three independent external outputs.
5. A deliberate cross request between wires 30 and 40, which do not intersect.
6. A successful drawing after that error.

Click **Demonstrate crossover error** to run the last two calls. A cross row identifies an existing intersection. It cannot move the wires to create one. The final drawing checks that the error leaves subsequent calls usable.
