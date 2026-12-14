<!-- Modified: 2026-12-14 -->
# Chebyshev low-pass, band-pass, and high-pass filter synthesis

Remember the 16.42 pF capacitor and the 45.65 nH inductor we tried separately at 2 GHz? Put a second capacitor just like the first one on the other end of the inductor. What have we built?

![A 45.65 nH series inductor between two 16.42 pF shunt capacitors](./figures/fig2-10.svg)

*Figure 2-10. The same ladder as Figure 2-9 with the rounded component values from Listings 2.4 and 2.5.*

## Allow a little ripple

Let’s design a 50 ohm low-pass filter with a passband edge of 200 MHz. We’ll allow 0.1 dB of ripple in the passband. The third-order Chebyshev prototype gives us $g_1=g_3\approx1.0316$ and $g_2\approx1.1474$.

Scale the shunt capacitors as $C=g/(R_0\omega_p)$ and the series inductor as $L=gR_0/\omega_p$, where $\omega_p=2\pi f_p$. The values come out to **16.418 pF, 45.654 nH and 16.418 pF**. Rounded to four significant digits, those are the parts we just put together.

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

For a high-pass or band-pass design, use these Chebyshev coefficients in the [frequency transformations in section 2.8](./tech-notes-butterworth-filters.md#change-the-passband). The ripple specification still applies at the passband edges.
