<!-- Modified: 2026-12-14 -->

# S-parameters at DC

I’ve wanted to take some of the “black magic” out of RF design for a long time. So where are we going to start? At DC, with a 1 volt source, a few resistors and Ohm’s law.

You might ask, “What do S-parameters have to do with DC?” Well, let’s calculate all four S-parameters of a 75 ohm resistor and see. I like to do the arithmetic by hand the first time through. That way, when we turn the job over to nPort, we already have a pretty good idea of what the answer ought to be.

## One DC current loop

Take a look at Figure 1-1. Starting at the positive terminal of the 1 volt source, follow the current clockwise through the 50 ohm source resistance, the 75 ohm resistor and the 50 ohm load. How many currents do we have? Just one. Let’s call it $I_1$.

![75 Ω series resistor with a single loop current I₁](./figures/fig1-1.svg)

*Figure 1-1. Follow the current I₁ through Rs, R5 and RL and back to the source.*

Now start at the negative terminal and go around the loop, adding up the voltages as we go. We pick up 1 volt going through the source. We drop $50I_1$ volts across Rs, $75I_1$ across R5 and another $50I_1$ across RL. By Kirchhoff’s voltage law, when we get back to where we started, it all adds up to zero.

$$
1-50I_1-75I_1-50I_1=0
$$

$$
I_1=\frac{1}{50+75+50}\ \mathrm A
=\frac{1}{175}\ \mathrm A
\approx 5.7143\ \mathrm{mA}
$$

## The 75 ohm resistor as a two-port

Now I’m going to make a two-port out of that 75 ohm resistor. All I’ve done in Figure 1-2 is draw a dotted line around R5 and a portion of the return wire. Each place the top wire crosses the dotted line, pair it with the return wire directly below it. There are our two ports.

![75 Ω two-port driven from the left, with a₂ = 0](./figures/fig1-2.svg)

*Figure 1-2. The same loop with the two port currents and power waves marked. The source drives port 1 and the 50 Ω load terminates port 2.*

Where did that second current, $I_2$, come from? We just finished saying there was only one current in the loop. Take a look at the arrows. By convention, we draw both port currents going **into** the two-port. Our 5.7143 mA goes into port 1 and comes **out of** port 2. So we have to change the sign.

$$
I_2=-I_1\approx -5.7143\ \mathrm{mA}.
$$

### From volts and amperes to waves

Take a look at the arrows in Figure 1-2. At either port, we call the power wave going into the two-port $a$ and the power wave coming out $b$.

We’ll use these two equations to find $a$ and $b$ from the voltage $V$ at the port and the current $I$ flowing into it. Our reference resistance $R_0$ is 50 ohms.

$$
a=\frac{V+R_0 I}{2\sqrt{R_0}}
$$

$$
b=\frac{V-R_0 I}{2\sqrt{R_0}}
$$

Take a look at the units in both equations. The numerator is in volts and the denominator is in square root ohms. Since volts squared divided by ohms gives us watts, the units of both $a$ and $b$ are square root watts ($\sqrt{\mathrm{W}}$). Therefore, $a^2$ and $b^2$ are both in watts.

### Find S11 and S21

We’ll do this all by hand so you can see the steps. We’ll cover the forward analysis first. Take another look at Figure 1-2.

**Step 1. Set the source voltage to 1 volt.** This makes the math easier and doesn’t change the S-parameters.

**Step 2. Use Kirchhoff’s voltage law to find $I_1$, $I_2$, $V_1$ and $V_2$.**

We’ve already found the current in this loop. Let’s write it in amperes since we’re going to multiply it by ohms.

$$
I_1=\frac{1}{50+75+50}\approx 0.00571429\ \mathrm A
$$

$$
I_2=-I_1\approx -0.00571429\ \mathrm A
$$

To find $V_1$, subtract the voltage drop across the 50 ohm source resistor from the 1 volt source. $V_2$ is the voltage across the 50 ohm load.

$$
V_1=1-50(0.00571429)\approx 0.714286\ \mathrm V
$$

$$
V_2=50(0.00571429)\approx 0.285714\ \mathrm V
$$

**Step 3. Plug the voltages and currents into the equations for $S_{11}$ and $S_{21}$.**

With a 50 ohm load on port 2, $a_2=0$. Let’s write out $S_{11}$ first. Notice that we can cancel the denominators.

$$
S_{11}=\frac{b_1}{a_1}
=\frac{\dfrac{V_1-50I_1}{2\sqrt{50}}}
       {\dfrac{V_1+50I_1}{2\sqrt{50}}}
=\frac{V_1-50I_1}{V_1+50I_1}
$$

$$
\begin{aligned}
S_{11}=\frac{0.714286-50(0.00571429)}
             {0.714286+50(0.00571429)}
&\approx 0.42857\\
(\text{nPort at DC}\quad S_{11} &\approx 0.42857143)
\end{aligned}
$$

We can cancel the same denominators in $S_{21}$.

$$
S_{21}=\frac{b_2}{a_1}
=\frac{V_2-50I_2}{V_1+50I_1}
$$

Never forget to change the sign of $I_2$. Our loop current flows out of port 2, but we defined $I_2$ as flowing into port 2. That’s why we have the double minus sign in the numerator.

$$
\begin{aligned}
S_{21}=\frac{0.285714-50(-0.00571429)}
             {0.714286+50(0.00571429)}
&\approx 0.57143\\
(\text{nPort at DC}\quad S_{21} &\approx 0.57142857)
\end{aligned}
$$

This completes the forward analysis.

### Find S22 and S12

Now we’ll follow the same steps in the reverse direction. Notice that we haven’t changed the direction of either current arrow.

![75 Ω two-port driven from the right, with a₁ = 0](./figures/fig1-3.svg)

*Figure 1-3. Reverse the source and load connections for the 75 ohm series resistor.*

**Step 1. Set the source voltage to 1 volt.** This time the source is at port 2.

**Step 2. Use Kirchhoff’s voltage law to find $I_1$, $I_2$, $V_1$ and $V_2$.**

$$
I_2=\frac{1}{50+75+50}\approx 0.00571429\ \mathrm A
$$

$$
I_1=-I_2\approx -0.00571429\ \mathrm A
$$

$$
V_2=1-50(0.00571429)\approx 0.714286\ \mathrm V
$$

$$
V_1=50(0.00571429)\approx 0.285714\ \mathrm V
$$

**Step 3. Plug the voltages and currents into the equations for $S_{22}$ and $S_{12}$.**

With the 50 ohm load on port 1, $a_1=0$. We’ll cancel the denominators just as we did before.

$$
S_{22}=\frac{b_2}{a_2}=\frac{V_2-50I_2}{V_2+50I_2}
$$

$$
S_{22}=\frac{0.714286-50(0.00571429)}
             {0.714286+50(0.00571429)}
\approx 0.42857
$$

This time it’s $I_1$ that’s negative.

$$
S_{12}=\frac{b_1}{a_2}=\frac{V_1-50I_1}{V_2+50I_2}
$$

$$
S_{12}=\frac{0.285714-50(-0.00571429)}
             {0.714286+50(0.00571429)}
\approx 0.57143
$$

As you might have noticed, $S_{11}=S_{22}$ and $S_{21}=S_{12}$. We get the same reflection looking in either end because the circuit is symmetrical. Equal transmission in the two directions tells us the circuit is reciprocal.

$$
\mathbf S=\begin{bmatrix}S_{11}&S_{12}\\S_{21}&S_{22}\end{bmatrix}
\approx\begin{bmatrix}0.42857&0.57143\\0.57143&0.42857\end{bmatrix}
$$

### Check with nPort

Let’s see what nPort gets. What goes into the calculation? Just the 75 ohm resistor inside the dotted line. We specify DC by setting the frequency to zero and use the same 50 ohm reference we used in our hand calculation.

Copy the code below, paste it into the [nP REPL](/repl.md), and press **Run**.

```js
nP.global.fList = [0];
nP.global.Ro = 50;

var r5 = nP.R(75);
var series = r5.out('s11Re', 's12Re', 's21Re', 's22Re');
nP.lineTable({ inputTable: [series], title: '75 ohm series resistor' });
```

<span id="the-three-resistor-3-db-attenuator"></span>
<span id="three-dc-current-loops"></span>
<span id="voltage-division-and-s-parameters"></span>
<span id="check-with-nport-1"></span>

Continue with [1.2 The three-resistor 3 dB attenuator](./tech-notes-three-resistor-attenuator.md) for the three current loops, voltage division and nPort check.
