<!-- Modified: 2026-12-06 -->
# Transmission lines and coupled lines

Use `Tlin()` and `Tclin()` for lossless lines specified by their impedances and length. Use `mlin()` and `mclin()` when trace dimensions, substrate, conductor loss, and dispersion are part of the model. Each constructor returns an nPort.

## Ideal lines

| Constructor | Arguments and defaults | DC connection |
| --- | --- | --- |
| `nP.Tlin(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`Z = 60,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`length = 0.0127,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Characteristic impedance `Z` in Ω. Length in meters, default 0.5 in. | Joins ports 1 and 2. |
| `nP.Tclin(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`Zoe = 100,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`Zoo = 30,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`length = 0.037338,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Even-mode impedance `Zoe` and odd-mode impedance `Zoo` in Ω. Length in meters, default 1.47 in. | Joins ports 1 and 2 along one conductor, and ports 4 and 3 along the other. The conductors stay electrically separate at DC. |

Impedances must be finite and positive. Length must be finite and nonnegative. Both models use the speed of light in vacuum. With a characteristic impedance equal to `nP.global.Ro`, `Tlin()` has unity transmission magnitude and a phase delay of $2\pi f\ell/c$. `Tclin()` uses the same propagation speed for its even and odd modes and combines their responses into a four-port. Both models are reciprocal and lossless.

The trailing options object can contain `fList` in Hz. Omit it to use the global frequency list at construction. The line and the rest of the network must use matching grids and reference impedances.

## Physical microstrip lines

The call forms are `nP.mlin(options = {})` and `nP.mclin(options = {})`. Call either with a single object and set only the properties you need to change. `mclin()` models two equal-width traces.

| Geometry option | `mlin()` default | `mclin()` default | Units and meaning |
| --- | --- | --- | --- |
| `width` | 23 mil | 19.1155 mil | Trace width in meters |
| `length` | 0.5 in | 719.794 mil | Trace length in meters |
| `spacing` | — | 5.82185 mil | Edge-to-edge gap in meters |

Use `25.4e-6` meters per mil and `0.0254` meters per inch.

| Common option | Default | Units and meaning |
| --- | --- | --- |
| `height` | 25 mil | Substrate height in meters |
| `thickness` | 0.0000125 in | Conductor thickness in meters |
| `relativePermittivity` | 10 | Substrate relative permittivity, dimensionless |
| `resistivity` | `1.72e-8` | Absolute conductor resistivity in Ω·m |
| `lossTangent` | 0.001 | Dielectric loss tangent, dimensionless |
| `roughnessRms` | 0 | RMS conductor surface roughness in meters |
| `temperature` | `nP.global.Temp` | Temperature in kelvin for passive thermal noise |
| `fList` | `nP.global.fList` | Frequency array in Hz, copied at construction |

Width, gap when applicable, height, and relative permittivity must be finite and positive. The other scalar properties must be finite and nonnegative. Unknown properties produce an error. The legacy spellings `Width`, `Length`, `Space`, `Height`, `Thickness`, `er`, and `tand` are accepted for their corresponding keys. Supply one spelling per property. The legacy `rho` is a multiplier of copper resistivity. Use either `rho` or `resistivity`.

At RF, `mlin()` computes frequency-dependent characteristic impedance and effective permittivity. `mclin()` computes these separately for even and odd modes. Both include conductor and dielectric loss and passive thermal noise. Read `line.physicalModel.geometry` and `line.physicalModel.material` for resolved inputs. The `line.physicalModel.analysis` array contains per-frequency impedance, effective permittivity, and loss data.

For DC analysis, zero length or zero resistivity gives an ideal connection along each conductor. A positive-length line with finite, positive resistivity requires a DC conductor-resistance model. The RF loss equations omit static conductor resistance.

## Terminal order

The two-port line symbols have port 1 on the left and port 2 on the right in their default orientation. The coupled-line symbols number ports clockwise from the upper left.

```text
1 ───────── 2
4 ───────── 3
```

| With port 1 driven | Output port | Selector in dB |
| --- | --- | --- |
| Through along the driven conductor | 2 | `s21dB` |
| Coupled at the near end of the other conductor | 4 | `s41dB` |
| Isolated at the far end of the other conductor | 3 | `s31dB` |

In `sij`, `j` is the driven port and `i` is the measured port. Other ports are matched to the reference impedance for that measurement. The isolated-port response can be finite and vary with geometry, modal impedances, and frequency.

## Measure a coupled microstrip line at 2 GHz

“Draw the default coupled microstrip line and show through, coupled, and isolated transmission at 2 GHz in a 50 Ω system.”

The `['out', 1, 2, 3, 4]` row makes the network port numbers match the line terminals. Expect about −0.60 dB through at port 2, −9.72 dB coupled at port 4, and −20.16 dB at the isolated port 3.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Four-port coupled microstrip line</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.Ro = 50;
        nP.global.fList = [2e9];

        var cl1 = nP.mclin();
        var network = nP.nodal(
            ['CL1', cl1, 1, 2, 3, 4],
            ['out', 1, 2, 3, 4]
        );

        var table = network.out('s21dB', 's41dB', 's31dB', {units: {frequency: 'GHz'}});
        nP.schematic(network);
        nP.lineTable({inputTable: [table], metricPrefix: 'none'});
    </script>
</body>
</html>
```
