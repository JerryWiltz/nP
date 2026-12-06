<!-- Modified: 2026-12-06 -->
<script setup>
import {onMounted, onUnmounted, ref, shallowReactive} from 'vue'
import {withBase} from 'vitepress'
import gallery from 'virtual:np-schematic-gallery'
import recorderUrl from './schematicGalleryCode.js?url&no-inline'

const galleryRoot = ref(null)
const fullSize = ref(null)
const selected = ref(null)
const previews = shallowReactive({})
const copyStatus = shallowReactive({})
const frames = new Set()
const queue = []
const active = new Set()
const entries = new Map(gallery.sections.flatMap(section => section.groups
    .flatMap(group => group.examples.filter(entry => entry.page).map(entry => [entry.id, entry]))))
const pages = new Map()
const previewSelector = 'svg[role="img"][viewBox][aria-label]'
let observer
let closed = false

function drawingsIn(element) {
    return [...element.querySelectorAll(previewSelector)]
}

function drawingsAt(document, fragment) {
    if (!fragment) return drawingsIn(document.body)
    const anchor = document.getElementById(fragment)
    if (!anchor) return []
    const within = drawingsIn(anchor)
    if (within.length) return within

    // Some harnesses put the target ID on the heading above the drawing.
    for (let next = anchor.nextElementSibling; next && !/^H[1-6]$/.test(next.tagName); next = next.nextElementSibling) {
        const following = drawingsIn(next)
        if (following.length) return following
    }
    return []
}

function imageFor(svg) {
    const {width, height} = svg.viewBox.baseVal
    const artwork = svg.cloneNode(true)
    artwork.removeAttribute('style')
    return {
        width: Math.ceil(width),
        height: Math.ceil(height),
        code: svg.ownerDocument.defaultView.npGallerySnippets?.get(svg),
        url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork.outerHTML)
    }
}

async function recordedPage(url) {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Example unavailable')
    const source = new DOMParser().parseFromString(await response.text(), 'text/html')
    const bundle = [...source.querySelectorAll('script[src]')].find(script =>
        new URL(script.getAttribute('src'), url).pathname === withBase('/gallery-examples/dist/nP.js'))
    if (!bundle) throw new Error('Example bundle unavailable')
    const base = source.createElement('base')
    base.href = url
    source.head.prepend(base)
    const recorder = source.createElement('script')
    recorder.src = new URL(recorderUrl, window.location.href).href
    bundle.after(recorder)
    return '<!doctype html>\n' + source.documentElement.outerHTML
}

function previewPage(page) {
    if (pages.has(page)) return pages.get(page)
    const requested = new Promise(resolve => {
        const frame = document.createElement('iframe')
        frame.hidden = true
        frame.title = 'Runnable schematic preview source'
        frame.setAttribute('sandbox', 'allow-scripts allow-same-origin')
        const timer = window.setTimeout(() => finish({}), 10000)
        function finish(drawings) {
            window.clearTimeout(timer)
            frames.delete(cancel)
            frame.remove()
            resolve(drawings)
        }
        const cancel = () => finish({})
        frames.add(cancel)
        frame.onload = () => {
            try {
                const output = Object.fromEntries([...entries.values()]
                    .filter(entry => entry.page === page)
                    .map(entry => [entry.id, drawingsAt(frame.contentDocument, entry.fragment).map(imageFor)]))
                finish(output)
            } catch {
                finish({})
            }
        }
        frame.onerror = cancel
        const url = new URL(withBase(page), window.location.href).href
        recordedPage(url).then(source => {
            if (!frames.has(cancel)) return
            frame.srcdoc = source
            galleryRoot.value.appendChild(frame)
        }).catch(() => {
            if (!frames.has(cancel)) return
            frame.src = url
            galleryRoot.value.appendChild(frame)
        })
    })
    pages.set(page, requested)
    return requested
}

function renderVisiblePreviews() {
    while (!closed && active.size < 3 && queue.length) {
        const page = queue.shift()
        active.add(page)
        previewPage(page).then(drawings => {
            if (closed) return
            for (const entry of entries.values()) {
                if (entry.page === page) previews[entry.id] = drawings[entry.id] || []
            }
            active.delete(page)
            renderVisiblePreviews()
        })
    }
}

function requestPreview(card) {
    const entry = entries.get(card.id)
    if (!entry || pages.has(entry.page) || queue.includes(entry.page)) return
    queue.push(entry.page)
    renderVisiblePreviews()
}

function showFullSize(entry, image) {
    selected.value = {title: entry.title, image}
    fullSize.value.showModal()
}

async function copyCode(id, code, event) {
    const codeBlock = event.currentTarget.closest('.gallery-code').querySelector('code')
    try {
        await navigator.clipboard.writeText(code)
        copyStatus[id] = 'Copied'
    } catch {
        const range = document.createRange()
        range.selectNodeContents(codeBlock)
        window.getSelection().removeAllRanges()
        window.getSelection().addRange(range)
        copyStatus[id] = 'Code selected. Use your device’s copy command.'
    }
    const status = copyStatus[id]
    window.setTimeout(() => {
        if (copyStatus[id] === status) delete copyStatus[id]
    }, 2000)
}

onMounted(() => {
    const cards = galleryRoot.value.querySelectorAll('[data-preview]')
    if (!window.IntersectionObserver) {
        cards.forEach(requestPreview)
        return
    }
    observer = new IntersectionObserver(visible => {
        for (const {target, isIntersecting} of visible) {
            if (!isIntersecting) continue
            observer.unobserve(target)
            requestPreview(target)
        }
    }, {rootMargin: '200px'})
    cards.forEach(card => observer.observe(card))
})

onUnmounted(() => {
    closed = true
    observer?.disconnect()
    for (const cancel of frames) cancel()
})
</script>

<template>
    <div ref="galleryRoot" class="gallery">
        <nav class="gallery-sections" aria-label="Circuit families">
            <a v-for="section in gallery.sections" :key="section.id" :href="`#${section.id}`">{{ section.title }}</a>
        </nav>

        <details class="gallery-methods">
            <summary>Drawing methods</summary>
            <p>Each example draws the same two series resistors. Define these parts first for nodal and cascade.</p>
            <pre><code>{{ gallery.setup }}</code></pre>
            <section v-for="method in gallery.methods" :key="method.title">
                <h3>{{ method.title }}</h3>
                <p>{{ method.description }}</p>
                <pre><code>{{ method.code }}</code></pre>
            </section>
        </details>

        <section v-for="section in gallery.sections" :key="section.id">
            <h2 :id="section.id" tabindex="-1">{{ section.title }}</h2>
            <div v-for="group in section.groups" :key="group.title">
                <h3 v-if="group.title">{{ group.title }}</h3>
                <div class="gallery-grid">
                    <template v-for="entry in group.examples" :key="entry.href">
                        <article v-if="entry.page" :id="entry.id" class="gallery-example" data-preview>
                            <header>
                                <a :href="`#${entry.id}`">{{ entry.title }}</a>
                                <div v-if="entry.method" class="gallery-meta">{{ entry.method }}</div>
                            </header>
                            <div v-if="previews[entry.id]?.length" class="gallery-drawings">
                                <figure v-for="(image, index) in previews[entry.id]" :key="index">
                                    <img :src="image.url" :width="image.width" :height="image.height"
                                        :alt="previews[entry.id].length === 1 ? entry.title : `${entry.title}, drawing ${index + 1}`">
                                    <button type="button" @click="showFullSize(entry, image)">View full size</button>
                                    <details v-if="image.code" class="gallery-code">
                                        <summary>Show code</summary>
                                        <div class="gallery-code-toolbar">
                                            <button type="button" @click="copyCode(entry.id + '-' + index, image.code, $event)">Copy code</button>
                                            <span role="status">{{ copyStatus[entry.id + '-' + index] }}</span>
                                        </div>
                                        <pre tabindex="0"><code>{{ image.code }}</code></pre>
                                    </details>
                                </figure>
                            </div>
                            <p v-else class="gallery-status">
                                {{ previews[entry.id] ? 'Preview unavailable for this drawing.' : 'Loading schematic…' }}
                            </p>
                            <a class="gallery-runnable" :href="withBase(entry.href)" target="_blank" rel="noopener">Open runnable example</a>
                        </article>
                        <p v-else class="gallery-resource"><a :href="withBase(entry.href)">{{ entry.title }}</a></p>
                    </template>
                </div>
            </div>
        </section>

        <dialog ref="fullSize" class="gallery-full-size" aria-labelledby="gallery-full-size-title">
            <header>
                <strong id="gallery-full-size-title">{{ selected?.title }}</strong>
                <form method="dialog"><button type="submit">Close</button></form>
            </header>
            <div v-if="selected" class="gallery-detail" tabindex="0" aria-label="Full-size schematic, scroll to see all labels">
                <img :src="selected.image.url" :width="selected.image.width" :height="selected.image.height" :alt="selected.title">
            </div>
        </dialog>
    </div>
</template>

<style scoped>
.gallery-sections {
    display: flex;
    flex-wrap: wrap;
    gap: .5rem 1rem;
    margin: 1.25rem 0;
}
.gallery-methods,
.gallery-example {
    min-width: 0;
    padding: 1rem;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg-soft);
}
.gallery-methods summary {
    cursor: pointer;
    font-weight: 600;
}
.gallery-methods pre {
    overflow-x: auto;
    padding: .75rem;
    background: var(--vp-c-bg);
}
.gallery-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 285px), 1fr));
    align-items: start;
    gap: 1rem;
}
.gallery-example {
    display: flex;
    flex-direction: column;
    gap: .75rem;
    scroll-margin-top: calc(var(--vp-nav-height) + 48px);
}
.gallery-example:target {
    border-color: var(--vp-c-brand-1);
}
.gallery-example header a {
    font-weight: 600;
}
.gallery-drawings {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: .75rem;
}
.gallery-drawings figure {
    margin: 0;
}
.gallery-drawings img {
    width: 100%;
    height: auto;
    background: white;
    border-radius: 4px;
}
.gallery-code {
    margin-top: .6rem;
}
.gallery-code summary {
    color: var(--vp-c-brand-1);
    cursor: pointer;
}
.gallery-code-toolbar {
    display: flex;
    align-items: baseline;
    justify-content: flex-end;
    gap: .5rem;
    font-size: .875rem;
}
.gallery-code pre {
    margin: .5rem 0 0;
    padding: .75rem;
    background: var(--vp-c-bg);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
.gallery-meta,
.gallery-runnable,
.gallery-status {
    font-size: .875rem;
}
.gallery-meta,
.gallery-status {
    color: var(--vp-c-text-2);
}
.gallery-status,
.gallery-resource {
    margin: 0;
}
.gallery-runnable {
    margin-top: auto;
    align-self: flex-start;
}
.gallery button {
    margin-top: .35rem;
    padding: .25rem .6rem;
    border: 1px solid var(--vp-c-divider);
    border-radius: 4px;
    color: var(--vp-c-brand-1);
    background: var(--vp-c-bg);
}
.gallery button:hover {
    border-color: var(--vp-c-brand-1);
}
.gallery-full-size {
    position: fixed;
    inset: 0;
    margin: auto;
    width: min(94vw, 1100px);
    max-height: 90vh;
    padding: 1rem;
    border: 1px solid var(--vp-c-divider);
    border-radius: 8px;
    background: var(--vp-c-bg);
    color: var(--vp-c-text-1);
}
.gallery-full-size::backdrop {
    background: rgb(0 0 0 / 55%);
}
.gallery-full-size header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: .75rem;
    padding-bottom: .75rem;
}
.gallery-detail {
    overflow: auto;
    max-height: 72vh;
    background: white;
}
.gallery-detail img {
    max-width: none;
}
</style>
