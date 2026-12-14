// Modified: 2026-12-14
// Run from the repository root with npm run figure -- fig1-1
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

const settings = { fList: [0] }
const vin = nP.V(1, settings)
const rs = nP.R(50, undefined, settings)
const rl = nP.R(50, undefined, settings)
const r5 = nP.R(75, undefined, settings)

const network = nP.nodal(
    ['Rs', rs, 1, 2, 'Rs.1 left corner down Vin.1'],
    ['R5', r5, 2, 3, 'R5.1 left Rs.2'],
    ['RL', rl, 3, 4, 'RL.1 up corner left R5.2'],
    ['Vin', vin, 1, 4, 'Vin.2 down corner right corner up RL.2'],
    ['out'],
    ['Vin', 'RL', 'alignY']
)

const annotations = [
    { type: 'arrow', node: 2, toward: 'R5', label: 'I1', position: 'below' }
]

const svg = schematicSvg(network, {
    annotations,
    boxClearance: 0,
    showBox: true,
    significantDigits: 4,
    showNodeNumbers: false
})
writeFileSync(new URL('./fig1-1.svg', import.meta.url), svg + '\n')
