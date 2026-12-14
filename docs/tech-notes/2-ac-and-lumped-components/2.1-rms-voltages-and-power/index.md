<!-- Modified: 2026-12-14 -->
# From DC to AC — RMS voltages and power

How much DC voltage would it take to heat a resistor just as much as a sine wave with a peak voltage of 170 volts? That’s what I want to know when I ask for the rms voltage.

## Square it, average it, take the square root

The current changes direction every half cycle. The resistor heats up on **both** halves. Its instantaneous power is $v^2(t)/R$, so averaging the voltage first would give us the wrong answer.

Take 100 equally spaced samples of one cycle, as in the book’s Listing 2.1. Copy this example into the [nP REPL](/repl.md) and press **Run**.

```js
var peak = 170;
var samples = 100;
var sum = 0;
for (var n = 0; n < samples; n++) {
    var voltage = peak * Math.cos(2 * Math.PI * n / samples);
    sum += voltage * voltage;
}
var rms = Math.sqrt(sum / samples);
nP.log(rms);
```

We get **120.21 V rms**. For a sine wave the mean square is half the peak voltage squared, so the same answer is $170/\sqrt{2}$. That shortcut is specific to a sinusoid with no DC offset.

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
