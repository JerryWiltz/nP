// Modified: 2026-12-14
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const repository = new URL('../../', import.meta.url)
const gallerySource = new URL('examples/index.html', repository)
const publicDirectory = 'gallery-examples'
const moduleId = 'virtual:np-schematic-gallery'
const docsLinks = new Map([
    ['examples/canonicalSymbols.html', '/canonical-symbols.html'],
    ['docs/guide/circuit-examples.md', '/circuit-examples.html'],
    ['docs/.vitepress/theme/replExamples.js', '/repl.html']
])

async function catalog() {
    const html = await readFile(gallerySource, 'utf8')
    const examples = new Set()
    const sections = [...html.matchAll(/<section id="([^"]+)">\s*<h2>([^<]+)<\/h2>([\s\S]*?)<\/section>/g)]
        .map(([, id, title, content]) => {
            const entries = [...content.matchAll(/<h3>([^<]+)<\/h3>|<li>([\s\S]*?)<\/li>/g)]
            const groups = []
            let group = {title: '', examples: []}
            groups.push(group)
            for (const [, heading, item] of entries) {
                if (heading) {
                    group = {title: heading, examples: []}
                    groups.push(group)
                    continue
                }
                const method = item.match(/<strong>([^<]+)<\/strong>/)?.[1]
                for (const [, href, legacyId, label] of item.matchAll(/<a href="([^"]+)"(?: data-gallery-id="([^"]+)")?>([^<]+)<\/a>/g)) {
                    const url = new URL(href, 'https://gallery.invalid/examples/')
                    const source = decodeURIComponent(url.pathname.slice(1))
                    const docsLink = docsLinks.get(source)
                    if (docsLink) {
                        group.examples.push({title: label, href: docsLink})
                        continue
                    }
                    if (!/^examples\/[^/]+\.html?$/i.test(source)) {
                        throw new Error(`Unsupported schematic gallery link ${href}`)
                    }
                    examples.add(source)
                    group.examples.push({
                        title: label,
                        method,
                        href: `/${publicDirectory}${url.pathname}${url.hash}`,
                        page: `/${publicDirectory}${url.pathname}`,
                        fragment: decodeURIComponent(url.hash.slice(1)),
                        id: `${legacyId || source.replace(/[^a-zA-Z0-9]+/g, '-')}${url.hash ? '-' + url.hash.slice(1) : ''}`
                    })
                }
            }
            return {id, title, groups: groups.filter(group => group.examples.length)}
        })
    const methods = [...html.matchAll(/<dt>([^<]+)<\/dt>\s*<dd>\s*([\s\S]*?)<pre><code>([\s\S]*?)<\/code><\/pre>/g)]
        .map(([, title, description, code]) => ({title, description: description.replace(/<\/?code>/g, '').replace(/\s+/g, ' ').trim(), code}))
    const setup = html.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)?.[1]
    if (!sections.length || !methods.length || !setup) throw new Error('The schematic gallery is missing its index or drawing methods.')
    return {sections, methods, setup, examples}
}

export function schematicGallery() {
    let developmentExamples
    return {
        name: 'np-schematic-gallery',
        resolveId(id) {
            if (id === moduleId) return '\0' + id
        },
        async load(id) {
            if (id !== '\0' + moduleId) return
            this.addWatchFile(fileURLToPath(gallerySource))
            const {sections, methods, setup} = await catalog()
            return `export default ${JSON.stringify({sections, methods, setup})}`
        },
        async configureServer(server) {
            developmentExamples = (await catalog()).examples
            const base = server.config.base + publicDirectory + '/'
            server.middlewares.use(async (request, response, next) => {
                const pathname = new URL(request.url, 'http://localhost').pathname
                if (!pathname.startsWith(base)) return next()
                try {
                    const file = decodeURIComponent(pathname.slice(base.length))
                    if (file !== 'dist/nP.js' && !developmentExamples.has(file)) return next()
                    response.setHeader('Content-Type', file === 'dist/nP.js' ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8')
                    response.end(await readFile(assetSource(file)))
                } catch (error) {
                    next(error)
                }
            })
        },
        async handleHotUpdate({file}) {
            if (file === fileURLToPath(gallerySource)) developmentExamples = (await catalog()).examples
        }
    }
}

function assetSource(file) {
    return new URL(file === 'dist/nP.js' ? 'docs/public/nP.js' : file, repository)
}

export async function publishSchematicGallery({outDir}) {
    const {examples} = await catalog()
    await Promise.all([...examples, 'dist/nP.js'].map(async file => {
        const destination = join(outDir, publicDirectory, file)
        const source = await readFile(assetSource(file))
        await mkdir(dirname(destination), {recursive: true})
        await writeFile(destination, source)
    }))
}
