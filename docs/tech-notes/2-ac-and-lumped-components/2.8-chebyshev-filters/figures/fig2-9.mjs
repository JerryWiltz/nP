// Modified: 2026-12-19
// Run from the repository root with npm run figure -- fig2-9
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.Ro = 1
nP.global.fList = [1]
const prototype = nP.chebyLPgk(3, 0.1)
const values = nP.chebyLPLCs(prototype, 1, 1)
const c1 = nP.C(values[1])
const l2 = nP.L(values[2])
const c3 = nP.C(values[3])
const ground = nP.Ground()
const network = nP.nodal(
    ['C1', c1, 1, 3, 'junction 1 down C1.1', 'C1.2 down G1.1'],
    ['L2', l2, 1, 2, 'L2.1 left port 1', 'L2.2 right port 2'],
    ['C3', c3, 2, 4, 'junction 2 down C3.1', 'C3.2 down G2.1'],
    ['G1', ground, 3],
    ['G2', ground, 4],
    ['out', 1, 2]
)

const svg = schematicSvg(network, { showBox: true, significantDigits: 4 })
writeFileSync(new URL('./fig2-9.svg', import.meta.url), svg + '\n')
