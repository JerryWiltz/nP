<!-- Modified: 2026-12-14 -->
# Complex numbers in RF engineering

In [section 1.1](./tech-notes-series-resistor.md) we put 75 ohms **in series** with the load. Now put the same resistor **across** the load. Which way will the reflected voltage point?

![75 ohm shunt resistor between ports 1 and 2](./figures/fig2-2.svg)

*Figure 2-2. The 75 ohm resistor and the 50 ohm termination at port 2 see the same voltage.*

## Keep the sign

A complex voltage $V=x+jy$ keeps two pieces of information together. The real part is in phase with our reference and the imaginary part is in quadrature. Its magnitude is $\sqrt{x^2+y^2}$ and its angle tells us where it is in the cycle.

In this example the imaginary part is zero. That makes it a good place to check the arithmetic before we add a capacitor. Listings 2.2 and 2.3 of the book use a 1 volt source and two 50 ohm terminations.

```js
var source = nP.complex(1, 0);
var rs = nP.complex(50, 0);
var r1 = nP.complex(75, 0);
var load = nP.complex(50, 0);
var zin = r1.inv().add(load.inv()).inv();
var i1 = source.div(rs.add(zin));
var v1 = source.sub(i1.mul(rs));
var s11 = v1.sub(i1.mul(rs)).div(source);
var s21 = v1.add(v1).div(source);
nP.log([zin.x, i1.x, v1.x]);
nP.log([s11.x, s11.y, s21.x, s21.y]);
```

Read the expression for `zin` from left to right. Invert the two resistances, add the conductances and invert the sum. We get 30 ohms. The source delivers 12.5 mA and both ports are at 0.375 volt. With port 2 matched, $V_1+50I_1$ equals the source voltage and $V_2=V_1$. This is why the two wave ratios above have such short expressions.

## Check the angle

```js
nP.global.Ro = 50;
nP.global.fList = [2e9];
var r1 = nP.paR(75);
var result = r1.out('s11Re', 's11mag', 's11ang', 's21Re');
nP.lineTable({ inputTable: [result], title: '75 ohms in shunt' });
```

$S_{11}=-0.25$ and $S_{21}=0.75$. The magnitude of the reflection coefficient is 0.25. Its angle is 180 degrees because the input resistance is below 50 ohms. If we had kept just the magnitude, we would have lost the sign.
