// Modified: 2026-12-23
import 'markdown-it-mathjax3'
import { techNoteRewrites, techNoteSidebar } from './techNotes.js'
import { examples } from './theme/replExamples.js'
import { publishSchematicGallery, schematicGallery } from './schematicGallery.js'

// The plugin initializes MathJax. Share its stylesheet across the site because
// Vue escapes the CSS in the plugin's per-equation style elements.
const math = globalThis.MathJax
const adaptor = math.startup.adaptor

function renderEquation(tokens, index) {
    const token = tokens[index]
    const container = math.tex2svg(token.content, { display: token.block })
    if (token.block) adaptor.setAttribute(container, 'tabindex', '0')
    return adaptor.outerHTML(container)
}

function replSidebarItems(category) {
    return examples.flatMap(example =>
        (example.category || 'examples') === category
            ? [{ text: example.title, link: `/repl.html#example-${example.id}` }]
            : []
    )
}

const config = {
    title: 'nP Docs',
    description: 'Documentation for the nP project',
    base: '/nP/',
    vite: { plugins: [schematicGallery()] },
    buildEnd: publishSchematicGallery,
    rewrites: {
        // Preserve published URLs and REPL links as the source folders grow.
        'guide/nport-overview.md': 'tech-notes-nport-overview.md',
        'guide/:page.md': ':page.md',
        'whats-new/:version.md': 'whats-new-:version.md',
        'schematic-gallery/index.md': 'schematic-gallery.md',
        'repl/index.md': 'repl.md',
        'tech-notes/index.md': 'tech-notes.md',
        ...techNoteRewrites
    },
    head: [['style', {}, adaptor.textContent(math.svgStylesheet())]],
    markdown: {
        math: true,
        config(md) {
            md.renderer.rules.math_inline = renderEquation
            md.renderer.rules.math_block = renderEquation
        }
    },

    // Keep archived material and repository instructions out of the site.
    srcExclude: ['_*/**', '**/AGENTS.md'],

    themeConfig: {
        logo: { src: '/nPortLogo.svg', alt: 'nP home' },
        siteTitle: false,
        nav: [
            { text: "What's new", link: '/whats-new-0-50-0', activeMatch: '^/whats-new-' },
            { text: 'Guide', link: '/agentic-nport' },
            { text: 'Reference', link: '/reference/', activeMatch: '^/reference(?:/|$)' },
            { text: 'Schematic gallery', link: '/schematic-gallery' },
            { text: 'REPL', link: '/repl.html', activeMatch: '^/repl(?:[.]html)?$' },
            { text: 'Tech Notes', link: '/tech-notes-series-resistor', activeMatch: '^/tech-notes(?!-nport-overview)' },
            { text: 'npm', link: 'https://www.npmjs.com/package/@jerrywiltz/np' },
            { text: 'Obsidian', link: 'https://community.obsidian.md/plugins/np-rf-analysis' },
            { text: 'GitHub', link: 'https://github.com/JerryWiltz/nP' }
        ],
        sidebar: {
          '/whats-new-': [
            {
                text: "What's new",
                items: [
                    { text: '0.50.0', link: '/whats-new-0-50-0' },
                    { text: '0.49.0', link: '/whats-new-0-49-0' }
                ]
            }
          ],
          '/reference/': [
            {
                text: 'Networks',
                items: [
                    { text: 'nPort API Reference', link: '/reference/' },
                    { text: 'Networks and analyses', link: '/reference/networks' },
                    { text: 'nPort result objects', link: '/reference/nport-results' },
                    { text: 'Network output', link: '/reference/network-output' },
                    { text: 'Output units and device curves', link: '/reference/output-units-and-curves' }
                ]
            },
            {
                text: 'Components',
                items: [
                    { text: 'Basic components', link: '/reference/basic-components' },
                    { text: 'Transmission lines and coupled lines', link: '/reference/transmission-lines' },
                    { text: 'Junctions, transformers, and couplers', link: '/reference/passive-rf-components' },
                    { text: 'RF building blocks and filter synthesis', link: '/reference/rf-building-blocks' },
                    { text: 'Diodes', link: '/reference/diodes' },
                    { text: 'Bipolar transistors', link: '/reference/bipolar-transistors' },
                    { text: 'Field-effect transistors', link: '/reference/fets' }
                ]
            },
            {
                text: 'Signals',
                items: [
                    { text: 'Time-domain and digital signals', link: '/reference/signals' }
                ]
            },
            {
                text: 'Math',
                items: [
                    { text: 'Engineering math', link: '/reference/engineering-math' }
                ]
            },
            {
                text: 'Presentation',
                items: [
                    { text: 'Charts, tables, and logs', link: '/reference/charts-and-tables' },
                    { text: 'Schematics', link: '/reference/schematics' }
                ]
            },
            {
                text: 'Compatibility',
                items: [
                    { text: 'Legacy browser API', link: '/reference/legacy-browser-api' }
                ]
            }
          ],
          '/tech-notes': techNoteSidebar,
          '/repl': [
            { text: 'Getting Started', items: replSidebarItems('getting-started') },
            { text: 'RF Circuits', items: replSidebarItems('rf-circuits') },
            { text: 'Charts & Tables', items: replSidebarItems('charts-tables') },
            { text: 'Math Examples', items: replSidebarItems('math') },
            { text: 'Filters', items: replSidebarItems('filters') },
            { text: 'Microstrip', items: replSidebarItems('microstrip') },
            { text: 'Noise', items: replSidebarItems('noise') },
            { text: 'Intermodulation', items: replSidebarItems('intermodulation') },
            { text: 'Nonlinear', items: replSidebarItems('nonlinear') },
            { text: 'Analog Modulation', items: replSidebarItems('analog-modulation') },
            { text: 'Digital Signals', items: replSidebarItems('digital-signals') }
          ],
          '/': [
            {
                text: 'Getting started',
                items: [
                    { text: 'Agentic nPort', link: '/agentic-nport' },
                    { text: 'Hello, nPort!', link: '/hello-nport' },
                    { text: 'Introduction', link: '/introduction' },
                    { text: 'Symbol library', link: '/canonical-symbols' },
                    { text: 'nPort overview', link: '/tech-notes-nport-overview' },
                    { text: 'Using the REPL', link: '/using-the-repl' },
                    { text: 'Tutorial', link: '/tutorial' }
                ]
            },
            {
                text: 'Core workflow',
                items: [
                    { text: 'Global settings', link: '/global-settings' },
                    { text: 'nPort object', link: '/nport-object' },
                    { text: 'RF constructors', link: '/rf-constructors' },
                    { text: 'Connecting nPorts', link: '/connecting-nports' },
                    { text: 'Charts, tables, and logs', link: '/charts-tables-and-logs' },
                    { text: 'Output units', link: '/output-units' },
                    { text: 'Schematics', link: '/schematics' },
                    { text: 'Schematic sentences', link: '/schematic-sentences' }
                ]
            },
            {
                text: 'Component library',
                items: [
                    { text: 'Lumped components', link: '/lumped-components' },
                    { text: 'Ideal components', link: '/ideal-components' },
                    { text: 'Transistors and Diodes', link: '/diodes-and-active-components' },
                    { text: 'Filters', link: '/filters' },
                    { text: 'Microstrip', link: '/microstrip' }
                ]
            },
            {
                text: 'Analysis',
                items: [
                    { text: 'DC bias analysis', link: '/dc-bias-analysis' },
                    { text: 'Noise', link: '/noise' },
                    { text: 'Intermodulation', link: '/intermodulation' },
                    { text: 'Digital signals', link: '/digital-signals' },
                    { text: 'Math', link: '/math' }
                ]
            },
            {
                text: 'Examples',
                items: [
                    { text: 'Circuit examples', link: '/circuit-examples' }
                ]
            }
          ]
        },
        socialLinks: [
            { icon: 'github', link: 'https://github.com/JerryWiltz/nP' }
        ]
    }
}

// Keep the original overview URL while displaying the Guide navigation.
config.themeConfig.sidebar = {
    '/tech-notes-nport-overview': config.themeConfig.sidebar['/'],
    ...config.themeConfig.sidebar
}

// Highlight the Guide on sidebar pages without a dedicated top-level link.
const topLevelLinks = new Set(config.themeConfig.nav.filter(item => item.text !== 'Guide').map(item => item.link))
const guideLinks = config.themeConfig.sidebar['/'].flatMap(group => group.items)
    .map(item => item.link)
    .filter(link => !topLevelLinks.has(link))
    .map(link => link.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
config.themeConfig.nav.find(item => item.text === 'Guide').activeMatch =
    `^(?:${guideLinks.join('|')})(?:\\.html)?/?$`

export default config
