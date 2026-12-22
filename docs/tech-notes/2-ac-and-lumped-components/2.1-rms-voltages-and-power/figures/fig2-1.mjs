// Modified: 2026-12-19
// Run from the repository root with npm run figure -- fig2-1
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.fList = [2e9]
const r1 = nP.R(292.4)
const r2 = nP.R(17.6)
const r3 = nP.R(292.4)
const ground = nP.Ground()
const network = nP.nodal(
    ['R1', r1, 1, 3, 'junction 1 down R1.1', 'R1.2 down G1.1'],
    ['R2', r2, 1, 2, 'R2.1 left port 1', 'R2.2 right port 2'],
    ['R3', r3, 2, 4, 'junction 2 down R3.1', 'R3.2 down G2.1'],
    ['G1', ground, 3],
    ['G2', ground, 4],
    ['out', 1, 2]
)

const svg = schematicSvg(network, { showBox: true, significantDigits: 4 })
writeFileSync(new URL('./fig2-1.svg', import.meta.url), svg + '\n')
