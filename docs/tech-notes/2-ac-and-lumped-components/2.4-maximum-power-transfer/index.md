<!-- Modified: 2026-12-14 -->
# Maximum power transfer and conjugate matching

Suppose the source has some inductance. Can we get the same power into a 50 ohm resistor that we got before we added the inductor? Let’s put a capacitor in series with the load.

![Source resistance and inductance followed by a series capacitor and load resistance](./figures/fig2-3.svg)

*Figure 2-3. Apply the open-circuit generator voltage at port 1. Look between Ls and CL to separate the source impedance from the load impedance.*

## Look both ways

Looking back toward the generator with its ideal voltage source shorted, we see $Z_S=R_S+jX_S$. Looking toward the load, we see $Z_L=R_L+jX_L$. For an rms generator voltage $V_S$, the average power dissipated in the load is

$$
P_L=\frac{|V_S|^2 R_L}{(R_S+R_L)^2+(X_S+X_L)^2}.
$$

For a fixed positive source resistance the most power reaches the load when the reactances cancel and the resistances are equal. That is a **conjugate match**, $Z_L=Z_S^*$. If the generator is inductive, we want a capacitive load.

## Where does the match occur?

Borrow the 5 nH and 1 pF values from the book’s LC filter. Here we connect them in series. Let the two 50 ohm reference terminations in nPort represent Rs and RL. Only Ls and CL belong in the two-port.

```js
nP.global.Ro = 50;
var match = 1 / (2 * Math.PI * Math.sqrt(5e-9 * 1e-12));
nP.global.fList = [1e9, 2e9, match];
var ls = nP.L(5e-9);
var cl = nP.C(1e-12);
var network = nP.cascade(ls, cl);
var result = network.out('s11mag', 's21mag');
nP.lineTable({ inputTable: [result], title: 'Series LC match' });
```

At **2.2508 GHz** the reactances are about $+70.71$ and $-70.71$ ohms. The reflection vanishes and the magnitude of $S_{21}$ reaches 1. With a 1 volt rms generator the load gets the full available 5 mW. At 1 GHz the voltage transmission magnitude is only 0.6164, so the load gets about 38 percent of that power.
