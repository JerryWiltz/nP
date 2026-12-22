<!-- Modified: 2026-12-15 -->
# Chebyshev low-pass, band-pass, and high-pass filter synthesis

## Approximation theory

Suppose I want a low-pass filter that passes everything up to 1 Hz and stops everything above 1 Hz. How many inductors and capacitors will it take?

No finite number will give us that abrupt change. So let’s turn the question around. If I give you two capacitors and one inductor, how close can you come? That’s where approximation theory comes in. We have to decide what we mean by **close**.

If we want the response as flat as possible near DC, we can use the Butterworth approximation. If we’re willing to let the response go up and down a little in the passband, we can get a sharper cutoff. Let’s try the Chebyshev approximation and allow 0.1 dB of ripple.

## A 1 ohm, 1 Hz low-pass prototype

Start with a 1 ohm generator and a 1 ohm load. Put a capacitor across each port and an inductor between the ports. We’ll call 1 Hz our corner frequency. At that frequency the transmission is down 0.1 dB, the limit we set for the passband.

![Third-order Chebyshev prototype with two 164.2 mF shunt capacitors and a 182.6 mH series inductor](./figures/fig2-9.svg)

*Figure 2-9. A 1 Hz Chebyshev low-pass prototype. Both ports have a reference resistance of 1 Ω.*

Where did those rather large capacitors and that inductor come from? The third-order Chebyshev coefficients for 0.1 dB ripple are $g_1=g_3\approx1.0316$ and $g_2\approx1.1474$. These numbers correspond to **1 radian per second**. Our corner is **1 cycle per second**, so we need $\omega_p=2\pi f_p=2\pi$ radians per second.

$$
\begin{aligned}
C_1=C_3 &= \frac{g_1}{R_0\omega_p}
=\frac{1.0316}{1\times 2\pi}\approx 0.1642\ \text{F} \\
L_2 &= \frac{g_2 R_0}{\omega_p}
=\frac{1.1474\times 1}{2\pi}\approx 0.1826\ \text{H}
\end{aligned}
$$

Copy this into the [nP REPL](/repl.md). Look at the transmission at 0.5 Hz, 1 Hz and 2 Hz.

```js
nP.global.Ro = 1;
nP.global.fList = nP.global.fGen(0.01, 2, 200);
var prototype = nP.chebyLPgk(3, 0.1);
var values = nP.chebyLPLCs(prototype, 1, 1);
var filter = nP.lpfGen(values);
var response = filter.out('s21dB');
nP.log(values);
nP.lineChart({ inputTable: [response], title: '1 ohm Chebyshev prototype', metricPrefix: 'none', xAxisTitle: 'Frequency (Hz)' });
```

## Look at the passband ripple

At 2 Hz we’re down 12.24 dB. On that scale it’s hard to see a tenth of a dB. Let’s plot just the first hertz and expand the vertical scale.

![Chebyshev prototype transmission from DC to 1 Hz with equal dips of 0.1 dB at 0.5 Hz and 1 Hz](./figures/fig-passband.svg)

At 0.5 Hz we’re down 0.1 dB. The response comes back up to 0 dB near 0.866 Hz and drops to −0.1 dB again at 1 Hz. Those two equal dips are what we mean by **equal ripple**.

::: details Copy the passband plot into the nP REPL
<<< ./figures/passband.js
:::

## Scale the prototype to 50 ohms and 200 MHz

Why start at 1 ohm and 1 Hz? Now we can scale the filter without working out the approximation all over again. To raise the corner frequency from 1 Hz to 200 MHz, divide every capacitance and inductance by 200 million. To raise the impedance from 1 ohm to 50 ohms, divide each capacitance by 50 and multiply the inductance by 50.

Using the unrounded prototype values, we get **16.418 pF, 45.654 nH and 16.418 pF**. Remember the capacitor and inductor we tried separately at 2 GHz? Here they are together.

![A 45.65 nH series inductor between two 16.42 pF shunt capacitors](./figures/fig2-10.svg)

*Figure 2-10. The same Chebyshev ladder scaled to 50 Ω and 200 MHz.*

```js
nP.global.Ro = 50;
nP.global.fList = nP.global.fGen(1e6, 400e6, 400);
var prototype = nP.chebyLPgk(3, 0.1);
var values = nP.chebyLPLCs(prototype, 200e6, 50);
var filter = nP.lpfGen(values);
var response = filter.out('s21dB');
nP.log(values);
nP.lineChart({ inputTable: [response], title: 'Chebyshev low-pass filter', metricPrefix: 'mega', xAxisTitle: 'Frequency (MHz)' });
```

The first and last values in the log are the source and load resistances. The three values between them are the capacitors in farads and the inductor in henries, in circuit order.

## Find the edge on the plot

At 200 MHz the response is **−0.1 dB**. The passband edge here is defined by the ripple specification. Looking for the −3 dB point would put the edge too high. At 400 MHz the transmission is about −12.24 dB.

To see the ripple, change the frequency list to `nP.global.fGen(1e6, 200e6, 200)` and run the whole example again. Compare 100 MHz with about 173 MHz. The first is a dip and the second is close to a peak.

For a high-pass or band-pass design, use these Chebyshev coefficients in the [frequency transformations in section 2.9](./tech-notes-butterworth-filters.md#change-the-passband). The ripple specification still applies at the passband edges.
