<!-- Modified: 2026-12-19 -->
# The three-resistor 3 dB attenuator

## Three DC current loops

Let’s try something a little more interesting. We’ll take the 75 ohm resistor out and put a three-resistor 3 dB attenuator in its place. I want to find the voltage across the load two different ways. Then we’ll see where the 3 dB comes from.

![π attenuator with mesh currents J₁, J₂ and J₃](./figures/fig1-4.svg)

*Figure 1-4. The three clockwise mesh currents in a π attenuator. All resistances are in ohms.*

This time we have three loops. I’ll call the clockwise mesh currents $J_1$, $J_2$ and $J_3$ and save $I_1$ and $I_2$ for the port currents.

How much current goes down through R1? Follow $J_1$ around the first loop. It goes down through R1. Now follow $J_2$ around the second loop. It goes up through that same resistor. So the current down through R1 is $J_1-J_2$. By the same reasoning, the current down through R3 is $J_2-J_3$.

Let’s go around each loop clockwise and add up the voltages, just as we did for the single loop. Start with the loop on the left.

$$
1=50J_1+292.4(J_1-J_2)
$$

$$
0=292.4(J_2-J_1)+17.6J_2+292.4(J_2-J_3)
$$

$$
0=292.4(J_3-J_2)+50J_3
$$

The last equation gives $J_3=(292.4/342.4)J_2$. The first gives $J_1=(1+292.4J_2)/342.4$. Substitute both into the middle equation and solve for $J_2$, then work back to the two outside loops.

$$
\begin{aligned}
J_1&=10.0010\ \mathrm{mA}\\
J_2&=8.2912\ \mathrm{mA}\\
J_3&=7.0805\ \mathrm{mA}
\end{aligned}
$$

The voltage across the load is $V_2=50J_3=0.35402$ V. Let’s check that number using voltage dividers.

## Voltage division and S-parameters

![π attenuator with incident and reflected waves at both ports](./figures/fig1-5.svg)

*Figure 1-5. The three resistors inside the dotted line form the two-port. The source and load are outside it.*

This time let’s start at the load and work our way back toward the source. R3 and RL have the same voltage across them. They’re in parallel. Find their equivalent resistance and add R2 to it.

$$
R_{p1}=\left(\frac1{292.4}+\frac1{50}\right)^{-1}=42.6986\ \Omega
$$

$$
R_{s1}=17.6+R_{p1}=60.2986\ \Omega
$$

R1 is in parallel with that combination. This is the resistance the source sees looking into port 1.

$$
R_{p2}=\left(\frac1{292.4}+\frac1{R_{s1}}\right)^{-1}=49.9897\ \Omega
$$

We’re looking into almost exactly 50 ohms. With another 50 ohms in the source, we ought to have just about half a volt at port 1. Let’s check that and then use the voltage divider equation one more time to find $V_2$.

$$
V_1=1\cdot\frac{R_{p2}}{50+R_{p2}}=0.499949\ \mathrm V
$$

$$
V_2=V_1\frac{R_{p1}}{R_{s1}}=0.354023\ \mathrm V
$$

There’s our 0.35402 volt again. Now, can we still say $I_2=-I_1$? Look at R1 and R3. Some of the current entering port 1 goes down through each of those resistors. Only the current through RL comes out of port 2. We’ll find $I_1$ from the drop across Rs and $I_2$ from the drop across RL.

$$
I_1=\frac{1-V_1}{50},\qquad I_2=-\frac{V_2}{50}
$$

As before, $a_2=0$. With our 1 volt source, $V_1+50I_1=1$ volt. The common factor $2\sqrt{50}$ cancels in each ratio.

$$
S_{11}=\frac{V_1-50I_1}{V_1+50I_1}\approx-0.000103
$$

$$
S_{21}=\frac{V_2-50I_2}{V_1+50I_1}\approx0.708047
$$

$$
20\log_{10}|S_{21}|=-2.9988\ \mathrm{dB}
$$

There’s the 3 dB. With the resistor values rounded to a tenth of an ohm, we came within about a thousandth of a dB. We can also see why $S_{11}$ came out so close to zero. Remember the 49.9897 ohms we calculated looking into port 1?

Now imagine moving the source over to port 2. R1 and R3 are the same value, so the circuit looks exactly the same from either end. We can write down the other two answers right now. $S_{22}=S_{11}$ and $S_{12}=S_{21}$.

## Check with nPort

This time we have three resistors inside the dotted line. We’ll connect the common return of R1 and R3 to ground and ask nPort for all four S-parameters and $S_{21}$ in dB.

Copy the code below, paste it into the [nP REPL](/repl.md), and press **Run**.

```js
nP.global.fList = [0];
nP.global.Ro = 50;

var r1 = nP.R(292.4);
var r2 = nP.R(17.6);
var r3 = nP.R(292.4);
var ground = nP.Ground();

var pad = nP.nodal(
    [r1, 2, 4],
    [r2, 2, 3],
    [r3, 3, 4],
    [ground, 4],
    ['out', 2, 3]
);

var result = pad.out('s11Re', 's12Re', 's21Re', 's22Re', 's21dB');
nP.lineTable({ inputTable: [result], title: '3 dB attenuator' });
```
