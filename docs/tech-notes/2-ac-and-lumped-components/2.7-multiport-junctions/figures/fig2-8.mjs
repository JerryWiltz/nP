// Modified: 2026-12-14
// Run from the repository root with npm run figure -- fig2-8
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.fList = [2e9]
const tee = nP.Tee()
const network = nP.nodal(
    ['T1', tee, 1, 2, 3, 'T1.2 left port 2', 'T1.3 right port 3', 'T1.1 down port 1'],
    ['out', 1, 2, 3]
)

const svg = schematicSvg(network, { showBox: true, significantDigits: 4 })
writeFileSync(new URL('./fig2-8.svg', import.meta.url), svg + '\n')
