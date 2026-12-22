// Modified: 2026-12-19
// Run from the repository root with npm run figure -- fig2-10
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.fList = [2e9]
const c1 = nP.C(16.42e-12)
const l2 = nP.L(45.65e-9)
const c3 = nP.C(16.42e-12)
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
writeFileSync(new URL('./fig2-10.svg', import.meta.url), svg + '\n')
