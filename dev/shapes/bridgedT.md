<!-- Modified: 2026-12-18 -->
# Bridged-T schematic guidance

Open `examples/bridgedT.html` for five networks with routes in the component rows:

```js
nP.schematic(network, {
  mount: '#drawing'
});
```

The examples show a resistive bridged-T, a five-component bridge with a multi-component shunt, four-port junctions, repeated bridged sections, and a microstrip arrangement. Their values demonstrate layout rather than a specified attenuator or filter response. Each example has one `nodal()` call with its components directly in that network.

The main path runs left to right. One or more two-port objects connect an unused main-path junction port to an unused port farther along the main path; these form upper bridges. Other unused ports feed downward paths of one or more two-port objects ending in a one-port termination. At least one bridge and one terminated shunt must be present. Several main-path components may lie between junctions. Two-port upstream networks can occupy component boxes without expanding their internals.

The ideal examples use shared nodes for their bridges and shunts, including four-way junctions where a bridge and shunt meet the same part of the main path. The physical microstrip example retains `mtee()` and its numbered through ports 2 and 3. Its common port 1 turns upward for a bridge or downward for a shunt.

## Routing

The example specifies wire routes directly on the component rows. Follow the numbered terminals and shared nodes across rows. The group names and the filename do not select a layout.
