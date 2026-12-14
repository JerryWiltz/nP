// Modified: 2026-12-14
// Run from the repository root with npm run figure -- fig2-7
import { writeFileSync } from 'node:fs'
import * as nP from '../../../../../src/index.js'
import { schematicSvg } from '../../../../../src/np-chart/src/schematic.js'

nP.global.fList = [2e9]
const part = nP.trf(2)
const network = nP.nodal(
    ['TR1', part, 1, 2, 'TR1.1 left port 1', 'TR1.2 right port 2'],
    ['out', 1, 2]
)

const svg = schematicSvg(network, { showBox: true, significantDigits: 4 })
writeFileSync(new URL('./fig2-7.svg', import.meta.url), svg + '\n')
