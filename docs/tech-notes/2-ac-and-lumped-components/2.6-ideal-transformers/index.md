<!-- Modified: 2026-12-14 -->
# S-parameters of ideal transformers

Can we get a reflection from a transformer with no winding resistance, no leakage inductance and no stray capacitance? Try a two-to-one transformer with a 50 ohm resistor on the secondary.

![Ideal transformer with port 1 on the primary and port 2 on the secondary](./figures/fig2-7.svg)

*Figure 2-7. TR1 has twice as many turns on the port 1 winding as on the port 2 winding.*

## Look into the primary

Let $N=N_1/N_2$. The primary voltage is $N$ times the secondary voltage. The primary current is $1/N$ times the current delivered to the load. Divide voltage by current and the load appears as $N^2 R_L$. Our 50 ohm resistor now looks like 200 ohms.

With the same reference resistance on both ports, the ideal transformer has

$$
S_{11}=\frac{N^2-1}{N^2+1},\quad
S_{22}=-S_{11},\quad
S_{21}=S_{12}=\frac{2N}{N^2+1}.
$$

```js
nP.global.Ro = 50;
nP.global.fList = [2e9];
var tr1 = nP.trf(2);
var result = tr1.out('s11Re', 's21Re', 's12Re', 's22Re');
nP.lineTable({ inputTable: [result], title: 'Two-to-one transformer' });
```

We get 0.6 looking into port 1 and −0.6 looking into port 2. Both directions give 0.8 for transmission. Square 0.6 and 0.8 and add them. All the incident power is accounted for.

## Use it as a match

What load would make the primary look like 50 ohms? With the same turns ratio we need $50/2^2=12.5$ ohms. The transformer has changed the resistance presented to the generator without dissipating power.
