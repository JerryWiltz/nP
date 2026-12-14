// Modified: 2026-12-14
// Run from the repository root with npm run figure -- fig1-3
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

const settings = { fList: [0] }
const vin = nP.V(1, settings)
const rs = nP.R(50, undefined, settings)
const rl = nP.R(50, undefined, settings)
const r5 = nP.R(75, undefined, settings)

const network = nP.nodal(
    ['RL', rl, 2, 4, 'RL.1 up corner right R5.1'],
    ['R5', r5, 2, 3, 'R5.2 right Rs.2'],
    ['Rs', rs, 1, 3, 'Rs.1 right corner down Vin.1'],
    ['Vin', vin, 1, 4, 'Vin.2 down corner left corner up RL.2'],
    ['out'],
    ['Vin', 'RL', 'alignY']
)

const annotations = [
    { type: 'label', node: 2, label: 'V1', position: 'above' },
    { type: 'label', node: 3, label: 'V2', position: 'above' },
    { type: 'rectangle', around: 'R5', style: 'dotted', extendTo: { node: 4, segment: 'bottom' } },
    { type: 'arrow', node: 2, toward: 'R5', label: 'I1', position: 'below' },
    { type: 'arrow', node: 3, toward: 'R5', label: 'I2', position: 'below' },
    { type: 'arrow', node: 2, toward: 'R5', label: 'a1=0', position: 'below' },
    { type: 'arrow', node: 3, toward: 'R5', label: 'a2', position: 'below' },
    { type: 'arrow', node: 2, toward: 'RL', label: 'b1', position: 'below' },
    { type: 'arrow', node: 3, toward: 'Rs', label: 'b2', position: 'below' }
]

const svg = schematicSvg(network, {
    annotations,
    boxClearance: 80,
    showBox: true,
    significantDigits: 4,
    showNodeNumbers: false
})
writeFileSync(new URL('./fig1-3.svg', import.meta.url), svg + '\n')
