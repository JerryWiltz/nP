<!-- Modified: 2026-12-06 -->
# Junctions, transformers, and couplers

This page covers physical microstrip discontinuities, ideal transformers, and the ideal 180° hybrid. For ideal tees and terminations, see [Basic components](./basic-components.md). For uniform and coupled transmission lines, see [Transmission lines and coupled lines](./transmission-lines.md).

## Microstrip discontinuities

All four constructors accept one options object. The common properties are `fList`, `height`, `thickness`, `relativePermittivity`, `resistivity`, `lossTangent`, and `roughnessRms`, with the [microstrip line units and defaults](./transmission-lines.md#physical-microstrip-lines). They also accept the corresponding legacy aliases from that section. Only `mtee()` takes the `temperature` option, which defaults to `nP.global.Temp` and controls its passive thermal noise. Widths must be finite and positive. Enter every width and length in meters.

| Constructor | Geometry options and defaults | Terminal order |
| --- | --- | --- |
| `nP.mtee(options = {})` | `commonWidth`, `branch1Width`, and `branch2Width` each default to 23 mil. | 1 common arm, 2 first branch, 3 second branch |
| `nP.mstep(options = {})` | `inputWidth = 46 mil` and `outputWidth = 23 mil`. Legacy aliases are `width1` and `width2`. | 1 input-width side, 2 output-width side |
| `nP.mbend(options = {})` | `width = 23 mil` with legacy alias `Width`. `miterLength` defaults to zero effective length. `turn = 'right'` selects the drawing. It also accepts `'left'`. | 1 entering arm, 2 exiting arm |
| `nP.mcross(options = {})` | `leftWidth`, `topWidth`, `rightWidth`, and `bottomWidth` each default to 23 mil. | 1 left, 2 top, 3 right, 4 bottom |

`mtee()` models a junction with arm-dependent reference-plane shifts, transformer ratios, and shunt susceptance. `mstep()`, `mbend()`, and `mcross()` use reactive discontinuity models. `mbend()` uses the unmitered bend equations. A supplied `miterLength` must be finite and nonnegative and is recorded in the geometry metadata. Changing the turn changes the symbol and leaves the RF response the same.

At DC each part joins all of its terminals in the model, with conductor and contact resistance omitted. In particular, `mcross()` models four arms of a shared junction. Use [schematic routing](./schematics.md) to draw an insulated wire crossing.

## Ideal transformers

Each constructor returns a reciprocal, lossless nPort with a frequency-independent S-matrix. The optional `options.fList` is in Hz and defaults to `nP.global.fList`. The ratio `N` is dimensionless and finite. Signed ratios and the zero-ratio limit are accepted.

| Constructor | Terminals | Ideal ratio |
| --- | --- | --- |
| `nP.trf(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`N = 0.5,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Port 1 is the primary, port 2 the secondary. Both are referenced to ground. | The primary-to-secondary voltage ratio is `N`. |
| `nP.trf4Port(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`N = 0.5,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Primary winding at ports 1 and 3, secondary at ports 2 and 4. | The ratio of `V1 − V3` to `V2 − V4` is `N`. |
| `nP.trfAuto(options = {})` | Port 1 is the center tap. Ports 2 and 3 are the winding ends. | Fixed 2:1 full-winding to half-winding ratio. |

The ideal S-matrices describe AC transformation. A DC operating-point analysis requires a winding model that specifies resistance and return paths. For `trf()` between two transmission lines, see the [chained and short-terminated cascade example](./networks.md#chain-two-ports-and-terminate-a-cascade). For `trfAuto()`, see the [center-tapped divider example](../lumped-components.md#center-tapped-autotransformer).

## Ideal 180° hybrid

`nP.Coupler180(options = {})` returns a matched, reciprocal, lossless four-port. Its options are `couplingDb`, which defaults to `10 * Math.log10(2)` or about 3.01 dB, and `fList` in Hz, which defaults to `nP.global.fList`.

The ports follow the [clockwise coupled-line order](./transmission-lines.md#terminal-order). From port 1, port 2 is through, port 4 is coupled, and port 3 is isolated. `couplingDb` is a finite, nonnegative coupling loss. For voltage-wave coupling magnitude $k = 10^{-\mathrm{couplingDb}/20}$, the through magnitude is $t = \sqrt{1 - k^2}$.

| Port pairs, in either direction | Transmission coefficient |
| --- | --- |
| 1–2 | $+t$ |
| 3–4 | $-t$ |
| 1–4 and 2–3 | $+k$ |
| 1–3 and 2–4 | 0 |

The same S-matrix applies at every requested frequency, including 0 Hz. A DC operating-point analysis requires the physical galvanic connections. See the [ideal directional coupler example](../ideal-components.md#an-ideal-directional-coupler) for its use with sampled signals.
