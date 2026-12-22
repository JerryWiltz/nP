<!-- Modified: 2026-12-19 -->
# Basic components

These constructors take SI values and return an nPort. Create each component before connecting it with [`nodal()` or `cascade()`](./networks.md). For numbered terminals on the drawings, see the [Symbol library](../canonical-symbols.md).

## Frequency and reference impedance

Each constructor on this page accepts an optional `options` object with `fList`, an array of frequencies in Hz. By default it takes a copy of `nP.global.fList` at construction. Use matching frequency lists and reference impedances for the parts in one network. The initial global settings are `fList: [2e9]`, `Ro: 50` Ω, and `Temp: 293` K.

An S-parameter row at 0 Hz tells you the incremental response at that frequency. Request [DC analysis](./networks.md#request-an-analysis) to calculate actual bias voltages and currents.

## Resistors, inductors, and capacitors

Every constructor in this table has two ports. A series part sits between ports 1 and 2. A shunt part connects ports 1 and 2 through a shared node and places the element from that node to ground.

| Constructor | Value and placement | DC equivalent |
| --- | --- | --- |
| `R(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`resistance = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`temperature = nP.global.Temp,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series resistance in Ω | Resistance between the ports |
| `seR(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`resistance = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`temperature = nP.global.Temp,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series resistance in Ω | Resistance between the ports |
| `paR(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`resistance = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`temperature = nP.global.Temp,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Shunt resistance in Ω | Through connection with resistance to ground |
| `L(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`inductance = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series inductance in H | Short between the ports |
| `seL(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`inductance = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series inductance in H | Short between the ports |
| `paL(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`inductance = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Shunt inductance in H | Through node shorted to ground |
| `C(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`capacitance = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series capacitance in F | Open between the ports |
| `seC(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`capacitance = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Series capacitance in F | Open between the ports |
| `paC(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`capacitance = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Shunt capacitance in F | Through connection with an open shunt branch |

Values must be finite, nonnegative numbers. Examples of SI values are `75` for 75 Ω, `5e-9` for 5 nH, and `1e-12` for 1 pF. Zero resistance or inductance gives a ground, and zero capacitance gives an open.

At RF, the element impedances are $R$, $j\omega L$, and $1/(j\omega C)$, where $\omega = 2\pi f$. The resistor temperature is in kelvin and sets its thermal noise. Ideal inductors and capacitors are lossless.

`R()` takes resistance as a positional number. `seR()` and `paR()` also accept a single object with `resistance`, `temperature`, and `fList`. Omitted fields use the defaults in the table.

## Combined lumped branches

The lowercase prefix describes where the whole branch goes. `se` places the branch between conductors at ports 1 and 2. `pa` places it from their shared through node to ground. The next two letters describe the connection inside the branch. `Se` means the elements are in series, and `Pa` means they are in parallel.

| Element values in argument order | Series placement | Shunt placement |
| --- | --- | --- |
| `(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`R = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`L = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | `seSeRL`, `sePaRL` | `paSeRL`, `paPaRL` |
| `(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`R = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`C = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | `seSeRC`, `sePaRC` | `paSeRC`, `paPaRC` |
| `(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`L = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`C = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | `seSeLC`, `sePaLC` | `paSeLC`, `paPaLC` |
| `(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`R = 75,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`L = 5e-9,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`C = 1e-12,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | `seSeRLC`, `sePaRLC` | `paSeRLC`, `paPaRLC` |

For example, `paSeRC(75, 1e-12)` connects a 75 Ω resistor and 1 pF capacitor in series from the through node to ground. The units and value limits are the same as for individual elements. Resistive branches inherit `nP.global.Temp`.

| Elements | Branch DC equivalent with internal `Se` | Branch DC equivalent with internal `Pa` |
| --- | --- | --- |
| RL | Resistance `R` | Short |
| RC | Open | Resistance `R` |
| LC | Open | Short |
| RLC | Open | Short |

Apply the branch equivalent at its series or shunt placement. An open shunt branch leaves the through path intact. An open series branch interrupts it.

## DC voltage sources

Both constructors take a finite voltage in volts, including zero or a negative value. The default is 1 V. Either also accepts a single object with `voltage` and `fList`. The source frequency list must be nonempty and nonnegative. Both sources are ideal and noiseless.

| Constructor | Terminal order and DC constraint | At 0 Hz | Above 0 Hz |
| --- | --- | --- | --- |
| `V(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`voltage = 1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Floating source between terminals 1 and 2. Terminal 1 is `voltage` volts above terminal 2. | Ideal through | Both ports reflect as opens and transmission is zero. |
| `paV(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`voltage = 1,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`options = {}`<br>`)` | Shunt source. Ports 1 and 2 share the node held at `voltage` relative to ground. | Both ports reflect as shorts and transmission is zero. | Ideal through |

Use `V()` to place a supply between two explicit nodes. Use `paV()` to bias a through path relative to ground.

## Junctions and through connections

| Constructor | Port order and use | RF behavior | DC equivalent |
| --- | --- | --- | --- |
| `Thru(options = {})` | Two ports numbered 1 and 2 | Matched in both directions with unity transmission | Joins ports 1 and 2 |
| `Shift90(options = {})` | Two ports numbered 1 and 2 | Matched with unity transmission magnitude and +90° phase in both directions | Requires a real DC equivalent |
| `Tee(options = {})` | Branch port 1, through ports 2 and 3 | Ideal three-way junction | Joins all three ports |
| `Tee4(options = {})` | Four electrically equivalent ports numbered 1 to 4 | Ideal four-way junction | Joins all four ports |
| `Tee5(options = {})` | Five electrically equivalent ports numbered 1 to 5 | Ideal five-way junction | Joins all five ports |
| `seriesTee(options = {})` | Through ports 1 and 2, floating one-port branch at 3 | Three-port series junction with signed transmission | Enforces `V1 - V2 + V3 = 0` and `I1 = I3 = -I2` for currents entering the ports |

For `Tee()`, `Tee4()`, and `Tee5()` with $N$ ports, each reflection coefficient is $2/N - 1$, and each transmission coefficient is $2/N$. For `seriesTee()`, reflection is $1/3$ at each port. Transmission between ports 1 and 3 is $-2/3$ in either direction, and the other transmission terms are $+2/3$.

## Terminations

Each termination has one port. In `nodal()`, connect that terminal to the node being terminated. In `cascade()`, put the termination last to make a one-port from the preceding stages.

| Constructor | RF reflection `s11` | DC path from port 1 to ground |
| --- | --- | --- |
| `Open(options = {})` | +1 | Open circuit |
| `Ground(options = {})` | −1 | Common reference at 0 V |
| `Short(options = {})` | −1 | Short circuit |
| `Load(options = {})` | 0 | Resistance equal to `nP.global.Ro` at construction |

Use `Ground()` for a common reference and `Short()` for a deliberate short-circuit termination. Both are ideal, noiseless one-ports. Ground uses three tapered bars. Short uses a square. The number 0 by itself is just a node label.

In `nodal()` and terminated cascades, a direct connection from `Ground()` to either terminal of `paR()`, `paL()`, `paC()`, `paV()`, any `paSe...` or `paPa...` component, or `trf()` throws an error. Each already has a reference connection. For a discrete shunt, connect a series part such as `R()` between the signal node and `Ground()`. The three-terminal `trfAuto()` and four-terminal `trf4Port()` expose winding terminals that can be grounded.

`Load()` is the matched termination for the construction reference impedance. Its argument is the options object with `fList`.

## Measure a resistor, inductor, and shunt capacitor at 1 GHz

“Put 50 Ω and 5 nH in series, then add 1 pF to ground. Show input reflection magnitude and forward transmission in dB at 1 GHz.”

The expected values are `s11mag ≈ 0.332` and `s21dB ≈ −3.73 dB`.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Series RL with shunt capacitance</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var r1 = nP.R(50);
        var l1 = nP.L(5e-9);
        var c1 = nP.paC(1e-12);
        var network = nP.cascade(r1, l1, c1);

        var table = network.out('s11mag', 's21dB', {units: {frequency: 'GHz'}});
        nP.schematic(network);
        nP.lineTable({inputTable: [table], metricPrefix: 'none'});
    </script>
</body>
</html>
```

## Measure current from a 12 V supply

“Connect a 12 V supply to a 120 Ω resistor with a grounded return. Show the voltages at the resistor and its current.”

Terminal 1 of the resistor is at 12 V, terminal 2 is at 0 V, and 100 mA enters terminal 1. The trailing `Ground()` connects the return to ground.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>DC current through a resistor</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = [1e9];

        var v1 = nP.paV(12);
        var r1 = nP.R(120);
        var ground = nP.Ground();
        var network = nP.cascade(v1, r1, ground, {analysis: {dc: true}});

        var table = network.out('v1', 'v2', 'i1mA', {component: r1});
        nP.schematic(network);
        nP.lineTable({inputTable: [table], metricPrefix: 'none'});
    </script>
</body>
</html>
```
