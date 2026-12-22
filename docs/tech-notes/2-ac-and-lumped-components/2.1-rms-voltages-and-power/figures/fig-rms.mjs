// Modified: 2026-12-15
// Run from the repository root with npm run figure -- fig-rms
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { firefox } from 'playwright'

const browser = await firefox.launch()
try {
    const page = await browser.newPage()
    await page.addScriptTag({ path: fileURLToPath(new URL('../../../../../dist/nP.js', import.meta.url)) })
    await page.addScriptTag({ path: fileURLToPath(new URL('./rms.js', import.meta.url)) })
    const charts = await page.locator('svg[viewBox="0 0 800 260"]').evaluateAll(elements =>
        elements.map(element => new XMLSerializer().serializeToString(element)))
    if (charts.length !== 5) throw new Error('Expected five RMS charts')
    const names = ['voltage', 'square', 'sum', 'mean', 'rms']
    charts.forEach((svg, index) => writeFileSync(new URL('./' + names[index] + '.svg', import.meta.url), svg + '\n'))
} finally {
    await browser.close()
}
