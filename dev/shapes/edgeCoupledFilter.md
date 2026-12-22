<!-- Modified: 2026-12-18 -->
# Edge-coupled filter schematic guidance

Open `examples/edgeCoupledFilterShape.html` for five drawings: a three-section ideal filter, the same network flipped vertically, microstrip sections, seven sections in one nodal network, and alternative short/load terminations. The existing top-level `examples/edgeCoupledFilter.html` noise-analysis page is separate and unchanged.

```js
nP.schematic(network, {
  mount: '#drawing'
});
```

The first staircase runs down and to the right. In the second, each coupled section uses a mirror sentence and the open-end routes exchange up and down. Both calls preserve electrical terminal order.

Each coupled section retains its canonical four-port symbol and actual electrical node assignments. The finished nodal network has two external ports; those network port numbers are separate from the numbered terminals of each internal coupled section.

## Routing

The example specifies wire routes directly on the component rows. Follow the numbered terminals and shared nodes across rows. The group names and the filename do not select a layout.
