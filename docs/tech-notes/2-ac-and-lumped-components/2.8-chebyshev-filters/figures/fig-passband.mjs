// Modified: 2026-12-15
// Run from the repository root with npm run figure -- fig-passband
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { firefox } from 'playwright'

const browser = await firefox.launch()
try {
    const page = await browser.newPage()
    for (const file of ['../../../../../dist/nP.js', './passband.js']) {
        await page.addScriptTag({ path: fileURLToPath(new URL(file, import.meta.url)) })
    }
    const svg = await page.locator('svg.svgContainerClass').evaluate(chart =>
        new XMLSerializer().serializeToString(chart))
    writeFileSync(new URL('./fig-passband.svg', import.meta.url), svg + '\n')
} finally {
    await browser.close()
}
