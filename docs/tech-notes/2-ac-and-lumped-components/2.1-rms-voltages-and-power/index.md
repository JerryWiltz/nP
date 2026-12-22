<!-- Modified: 2026-12-15 -->
# From DC to AC — RMS voltages and power

How much DC voltage would it take to heat a resistor just as much as a sine wave with a peak voltage of 170 volts? That’s what I want to know when I ask for the rms voltage.

## Square it, average it, take the square root

The current changes direction every half cycle. The resistor heats up on **both** halves. Its instantaneous power is $v^2(t)/R$, so averaging the voltage first would give us the wrong answer.

Take 10 equally spaced samples over one cycle. Copy this example into the [nP REPL](/repl.md) and press **Run**.

```js
var peak = 170;
var samples = 10;
var sum = 0;
for (var n = 0; n < samples; n++) {
    var voltage = peak * Math.cos(2 * Math.PI * n / samples);
    sum += voltage * voltage;
}
var rms = Math.sqrt(sum / samples);
nP.log(rms);
```

We get **120.21 V rms**. For a sine wave the mean square is half the peak voltage squared, so the same answer is $170/\sqrt{2}$. That shortcut is specific to a sinusoid with no DC offset.

## Watch the rms voltage develop over 5 cycles

Let’s take 20 samples per cycle so we catch each peak and each zero crossing. After 5 cycles we’ll have 100 samples. Each dot on the cosine represents a voltage reading. The last dot closes the curve and doesn’t go into the sum.

![Five cycles of a cosine swinging between minus and plus 170 volts](./figures/voltage.svg)

What happens to the negative half of each cycle when we square the voltage? Both $+170$ volts and $-170$ volts give us $28{,}900$ volts squared. Count the peaks. We now have two for every cycle of the original voltage.

![Squared voltage with two peaks per cycle](./figures/square.svg)

Now add each squared voltage to the sum. After one cycle we have $289{,}000$ V². After 5 cycles we have five times that much.

![Running sum of the squared samples rising to 1,445,000 volts squared](./figures/sum.svg)

Does that mean the resistor is getting five times as much power? No. We’ve taken five times as many readings. Divide the sum by the number of readings we’ve taken so far. At the end of every complete cycle we get the same mean square.

$$
\frac{289{,}000}{20}=\frac{1{,}445{,}000}{100}=14{,}450\ \text{V}^2
$$

![Running mean square returning to 14,450 volts squared at every complete cycle](./figures/mean.svg)

Take the square root and we’re back to volts. The first reading was at the peak, so the curve starts at 170 volts. Each time we finish a cycle we get **120.21 V rms**. That’s the DC voltage that would give us the same heating in the resistor.

![Running rms voltage approaching 120.21 volts](./figures/rms.svg)

::: details Copy these five charts into the nP REPL
<<< ./figures/rms.js
:::

## Put the attenuator back in the circuit

Remember the [three-resistor attenuator](./tech-notes-three-resistor-attenuator.md)? Leave the 50 ohm source and load in place. Change the source from 1 volt DC to a sine wave with an open-circuit voltage of 1 volt rms.

![Two 292.4 ohm shunt resistors on either side of a 17.6 ohm series resistor](./figures/fig2-1.svg)

*Figure 2-1. The same 3 dB attenuator, now between two 50 ohm ports.*

With the attenuator removed, the load gets 0.5 volt rms, or 5 mW. Put the attenuator back and the load gets about 0.354 volt rms, or 2.51 mW. We’ve cut the power nearly in half. What happens if we change the frequency?

```js
nP.global.Ro = 50;
nP.global.fList = nP.global.fGen(500e6, 1500e6, 51);
var r1 = nP.paR(292.4);
var r2 = nP.R(17.6);
var r3 = nP.paR(292.4);
var pad = nP.cascade(r1, r2, r3);
var transmission = pad.out('s21dB');
nP.lineChart({ inputTable: [transmission], title: 'Attenuator transmission', metricPrefix: 'mega', xAxisTitle: 'Frequency (MHz)' });
```

The line stays at **−2.999 dB** from 500 to 1500 MHz. We’ve given these ideal resistors no way to store energy. Next we’ll give the circuit some reactance and see what happens to the voltage and its phase.
