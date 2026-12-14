<!-- Modified: 2026-12-14 -->
# Impedance, admittance and reactance

Take the shunt resistor out of Figure 2-2 and put a 16.42 pF capacitor in its place. What number do we put into the parallel combination now?

## Choose the quantity that adds

For a sinusoid at frequency $f$, let $\omega=2\pi f$. Impedance $Z=V/I=R+jX$ is measured in ohms. The signed quantity $X$ is the reactance. Admittance $Y=I/V=1/Z=G+jB$ is measured in siemens. The imaginary part $B$ is the susceptance.

| Element | Impedance | Admittance |
|---|---|---|
| Resistor | $R$ | $1/R$ |
| Inductor | $j\omega L$ | $-j/(\omega L)$ |
| Capacitor | $-j/(\omega C)$ | $j\omega C$ |

Series elements carry the same current, so add their impedances. Parallel elements have the same voltage, so add their admittances.

## Try the book’s two components at 2 GHz

Use the capacitor from Listing 2.4 and the 45.65 nH inductor from Listing 2.5. Try doubling the frequency after the first run.

```js
var frequency = 2e9;
var omega = 2 * Math.PI * frequency;
var zc = nP.complex(0, -1 / (omega * 16.42e-12));
var zl = nP.complex(0, omega * 45.65e-9);
var load = nP.complex(50, 0);
var parallel = zc.inv().add(load.inv()).inv();
var series = zl.add(load);
nP.log([zc.y, zl.y]);
nP.log([parallel.x, parallel.y]);
nP.log([series.x, series.y]);
```

At 2 GHz the capacitor contributes $-j4.846$ ohms and the inductor contributes $+j573.655$ ohms. Double the frequency and the magnitude of the capacitive reactance halves while the inductive reactance doubles.

A capacitor in parallel with 50 ohms gives about $0.465-j4.801$ ohms. Notice how small the real part became. The load resistor is still 50 ohms. We are looking into the combination from port 1.
