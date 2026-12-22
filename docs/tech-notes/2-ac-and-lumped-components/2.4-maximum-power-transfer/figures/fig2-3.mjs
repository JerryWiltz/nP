// Modified: 2026-12-19
// Run from the repository root with npm run figure -- fig2-3
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.fList = [2e9]
const rs = nP.R(50)
const ls = nP.L(5e-9)
const cl = nP.C(1e-12)
const rl = nP.R(50)
const ground = nP.Ground()
const network = nP.nodal(
    ['Rs', rs, 1, 2, 'Rs.1 left port 1', 'Rs.2 right Ls.1'],
    ['Ls', ls, 2, 3, 'Ls.2 right CL.1'],
    ['CL', cl, 3, 4, 'CL.2 right RL.1'],
    ['RL', rl, 4, 5, 'RL.2 right G1.1'],
    ['G1', ground, 5],
    ['out', 1]
)

const svg = schematicSvg(network, { showBox: true, significantDigits: 4 })
writeFileSync(new URL('./fig2-3.svg', import.meta.url), svg + '\n')
