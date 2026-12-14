<!-- Modified: 2026-12-14 -->
# S-parameters of multiport junctions

Connect three 50 ohm lines at one point. Terminate two of them in 50 ohms and look into the third. Do we see 50 ohms? The two terminations are in parallel, so we see **25 ohms**.

![A three-port ideal junction with port 1 on the common branch](./figures/fig2-8.svg)

*Figure 2-8. Port 1 is the common branch. Ports 2 and 3 are the ends of the horizontal line.*

## Follow the power

The reflection coefficient at port 1 is $(25-50)/(25+50)=-1/3$. The voltage at the junction is the incident voltage plus the reflected voltage. Each outgoing wave therefore has two-thirds the incident voltage.

```js
nP.global.Ro = 50;
nP.global.fList = [2e9];
var t1 = nP.Tee();
var result = t1.out('s11Re', 's21Re', 's31Re', 's23Re');
nP.lineTable({ inputTable: [result], title: 'Three equal reference resistances' });
```

One ninth of the incident power comes back. Each load receives four ninths. The total is one. Notice that $S_{23}=2/3$ too. A signal applied at port 3 reaches port 2. This simple junction gives us no isolation between the outputs.

## Add another line

For $N$ equal ports the other $N-1$ loads appear in parallel. The diagonal entries of the S-matrix are $2/N-1$ and the off-diagonal entries are $2/N$. With two ports this gives a perfect through connection. With four ports the reflection coefficient is −0.5.

Use an explicit `Tee()` when the junction itself is the device you want to measure. In the next circuit the junctions are ordinary connections. We’ll give the parts that meet there the same node number.
