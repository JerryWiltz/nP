<!-- Modified: 2026-12-19 -->
# Butterworth low-pass, band-pass, and high-pass filter synthesis

What if we want a flat passband without the ripple we saw in the [Chebyshev filter](./tech-notes-chebyshev-filters.md)? Keep the same ladder and change the component values. The Butterworth approximation gives us a maximally flat response at DC. For the same order and passband edge loss, the price we pay is a more gradual transition into the stopband.

![Two 1 pF shunt capacitors and a series 5 nH inductor](./figures/fig2-11.svg)

*Figure 2-11. A series inductor between two shunt capacitors. Both capacitors return to ground.*

## Where is the cutoff?

At low frequencies the capacitors look nearly open and the inductor looks nearly shorted. At high frequencies the capacitors shunt the signal to ground and the series inductor impedes it. But what makes this particular set of values a Butterworth filter?

For a third-order Butterworth response the normalized shunt, series and shunt coefficients are $1,2,1$. Scale those numbers to a resistance $R_0$ and angular cutoff frequency $\omega_c$.

$$
C_1=C_3=\frac{1}{R_0\omega_c},\qquad L_2=\frac{2R_0}{\omega_c}.
$$

Set $R_0=50$ ohms and $C_1=1$ pF. We get $\omega_c=20\times10^9$ radians per second. Divide by $2\pi$ and the cutoff is **3.1831 GHz**. The inductor works out to 5 nH, just as shown in Figure 2-11.

## Check one frequency with the impedance matrix

Let’s use the same three clockwise loop currents we used for the [attenuator](./tech-notes-three-resistor-attenuator.md). The two capacitors have equal impedance. Each one is shared by adjacent loops, so its impedance enters the diagonal twice and the adjoining terms with a minus sign.

Start with a 1 volt generator. The last loop current flows through the load. Multiply by 50 ohms to get the load voltage and divide by the incident voltage of 0.5 volt to get $S_{21}$.

```js
var omega = 2 * Math.PI * 2e9;
var r = nP.complex(50, 0);
var c = nP.complex(0, -1 / (omega * 1e-12));
var l = nP.complex(0, omega * 5e-9);
var zero = nP.complex(0, 0);
var one = nP.complex(1, 0);
var z = nP.matrix([
    [r.add(c), c.neg(), zero],
    [c.neg(), c.add(l).add(c), c.neg()],
    [zero, c.neg(), r.add(c)]
]);
var voltage = nP.matrix([[one], [zero], [zero]]);
var currents = z.invertCplx().mulCplx(voltage);
var vLoad = currents.m[2][0].mul(r);
var s21 = vLoad.add(vLoad);
nP.log(s21.mag());
```

At 2 GHz the magnitude is **0.9706**, or about **−0.259 dB**. Now let nPort make the connections and repeat the calculation over the whole band.

## Sweep the filter

```js
nP.global.Ro = 50;
nP.global.fList = nP.global.fGen(0.1e9, 10e9, 100);
var c1 = nP.C(1e-12);
var l2 = nP.L(5e-9);
var c3 = nP.C(1e-12);
var ground = nP.Ground();
var filter = nP.nodal(
    ['C1', c1, 1, 3],
    ['L2', l2, 1, 2],
    ['C3', c3, 2, 4],
    ['G1', ground, 3],
    ['G2', ground, 4],
    ['out', 1, 2]
);
var response = filter.out('s11dB', 's21dB');
nP.lineChart({ inputTable: [response], title: 'Butterworth low-pass filter', metricPrefix: 'giga', xAxisTitle: 'Frequency (GHz)' });
```

The power transmission is $1/[1+(f/f_c)^6]$. At cutoff, half the power reaches the load and half returns to the generator. Both traces cross at −3.0103 dB. Double the cutoff frequency and only 1 part in 65 gets through.

## Change the passband

The same prototype also gives us a high-pass or band-pass filter. For a high-pass cutoff $\omega_c$, replace each shunt capacitor with an inductor $R_0/(g\omega_c)$ and the series inductor with a capacitor $1/(gR_0\omega_c)$. Use the coefficient $g$ at that position in the ladder.

For a band-pass filter choose the lower and upper angular frequencies $\omega_1$ and $\omega_2$. Let $B=\omega_2-\omega_1$ and $\omega_0=\sqrt{\omega_1\omega_2}$. Each shunt arm becomes a parallel resonator and each series arm a series resonator.

| Arm | Inductance | Capacitance |
|---|---|---|
| Shunt | $R_0 B/(g\omega_0^2)$ | $g/(R_0 B)$ |
| Series | $g R_0/B$ | $B/(g R_0\omega_0^2)$ |

At the center frequency the parallel arms look open and the series arm looks shorted.
