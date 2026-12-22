<!-- Modified: 2026-12-18 -->
# Power-combiner schematic guidance

Open `examples/powerCombiner.html` to compare four combiner networks:

- The transformer arrangement built from `trf()`, `trfAuto()`, and an isolation resistor across shared nodes.
- An ideal two-way Wilkinson with quarter-wave lines at 2 GHz.
- The Wilkinson arrangement with microstrip junctions and lines, using illustrative rather than tuned dimensions.
- Unequal arm component counts, exercising spacing rather than matched RF performance.

Each network is one `nodal()` definition. Port 2 is the upper input on the left, port 3 is the lower input on the left, and port 1 is the common output on the right. The routes preserve the numbered ports and nodes in the network. It does not renumber the output to port 3 or alter electrical simulation.

```js
nP.schematic(network, {
  mount: '#drawing'
});
```

## Routing

The example specifies wire routes directly on the component rows. Follow the numbered terminals and shared nodes across rows. The group names and the filename do not select a layout.
