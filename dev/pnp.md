<!-- Modified: 2026-12-14 -->
# PNP curve tracer and RF harness

Open [pnp.html](../examples/pnp.html) after rebuilding. It uses `PNP({model: '2N3906'})`, the shared BJT engine and the canonical inward-arrow PNP symbol. It shows CE/CB/CC curve families, fixed-Q S-parameters, K, model noise figure and direct Taylor IP estimates.

IB, IC, VBE, VCE and VCB use their physical signed values. With the library's outward IE convention, PNP IE is also negative. The default Q point is `ib: -20e-6, vce: -5`; sweep endpoints run from 0 toward negative bias. No terminal is silently grounded by the constructor. The RF example grounds the emitter explicitly through `Short()`.

See [transistorModels.md](../developmentDocs/semiconductors/transistorModels.md) for model provenance, polarity conversion, ngspice checks and approximation limits. [npn.html](../examples/npn.html) is the corresponding NPN harness.

Curve tables now use `.out('icmA')` or `.out('iemA')` for display in mA,
retaining every stepped bias label. The original I–V arrays remain in V/A.
