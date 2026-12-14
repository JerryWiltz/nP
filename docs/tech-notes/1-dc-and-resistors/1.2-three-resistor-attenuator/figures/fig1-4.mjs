// Modified: 2026-12-14
// Run from the repository root with npm run figure -- fig1-4
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

const settings = { fList: [0] }
const vin = nP.V(1, settings)
const rs = nP.R(50, undefined, settings)
const rl = nP.R(50, undefined, settings)
const r1 = nP.R(292.4, undefined, settings)
const r2 = nP.R(17.6, undefined, settings)
const r3 = nP.R(292.4, undefined, settings)

const network = nP.nodal(
    ['Rs', rs, 1, 2, 'Rs.1 left corner down Vin.1', 'Rs.2 right R2.1'],
    ['R1', r1, 2, 4, 'junction 2 down R1.1', 'junction 4 up R1.2'],
    ['R2', r2, 2, 3, 'R2.2 right junction 3'],
    ['R3', r3, 3, 4, 'junction 3 down R3.1', 'junction 4 up R3.2'],
    ['RL', rl, 3, 4, 'junction 3 right corner down RL.1'],
    ['Vin', vin, 1, 4, 'Vin.2 down corner right corner up RL.2'],
    ['out'],
    ['Vin', 'R1', 'R3', 'RL', 'alignY']
)

const annotations = [
    { type: 'label', node: 2, label: 'V1', position: 'above' },
    { type: 'label', node: 3, label: 'V2', position: 'above' },
    { type: 'arrow', node: 1, toward: 'Rs', label: 'J1', position: 'below' },
    { type: 'arrow', node: 2, toward: 'R2', label: 'J2', position: 'below' },
    { type: 'arrow', node: 3, toward: 'RL', label: 'J3', position: 'below' }
]

const svg = schematicSvg(network, {
    annotations,
    boxClearance: 80,
    showBox: true,
    significantDigits: 4,
    showNodeNumbers: false
})
writeFileSync(new URL('./fig1-4.svg', import.meta.url), svg + '\n')
