// Modified: 2026-12-14
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../docs/tech-notes/', import.meta.url)
const loader = new URL('./extensionless-loader.mjs', import.meta.url)
const [mode, name, ...extra] = process.argv.slice(2)
if (extra.length || !['all', 'note', 'figure'].includes(mode) || (mode === 'all' ? name : !name)) {
    throw new Error('Specify one figure, one article directory, or all figures.')
}

const figures = readdirSync(root, {recursive: true})
    .map(file => file.split(sep).join('/'))
    .filter(file => /\/figures\/fig[\w-]+\.mjs$/.test(file))
    .map(file => file.slice(0, -4))
    .sort((a, b) => a.localeCompare(b, 'en', {numeric: true}))

const selected = figures.filter(id => {
    if (mode === 'all') return true
    const [section, article, , figure] = id.split('/')
    const slug = article.replace(/^\d+\.\d+-/, '')
    if (mode === 'note') return [article, slug, section + '/' + article].includes(name)
    return [figure, id, slug + '/' + figure, article + '/' + figure].includes(name)
})
if (!selected.length) throw new Error('No figures found for ' + (name || 'tech notes'))
if (mode === 'figure' && selected.length > 1) {
    throw new Error('Choose one of ' + selected.join(', '))
}

// Each article can set its own nP globals without affecting another figure.
for (const id of selected) {
    const source = fileURLToPath(new URL(id + '.mjs', root))
    execFileSync(process.execPath, ['--no-warnings', '--loader', loader.href, source], {stdio: 'inherit'})
    console.log(id + '.svg')
}
