<!-- Modified: 2026-12-10 -->

<script setup>
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

const currentSvg = ref('')
const previousSvg = ref('')

function drawComparison() {
    const nP = window.nP
    const r = nP.R(75)
    const tee = nP.Tee()
    const short = nP.Short()

    const current = nP.nodal(
        ['R1', r, 1, 2, 'R1.2 right R3.1'],
        ['R2', r, 2, 4, 'junction 2 down R2.1', 'R2.2 down S1.1'],
        ['R3', r, 2, 3],
        ['S1', short, 4],
        ['out', 1, 3]
    )
    const previous = nP.nodal(
        ['R1', r, 1, 2, 'R1.2 right T1.2'],
        ['T1', tee, 5, 2, 6, 'T1.1 down R2.1', 'T1.3 right R3.1'],
        ['R2', r, 5, 4, 'R2.2 down S1.1'],
        ['R3', r, 6, 3],
        ['S1', short, 4],
        ['out', 1, 3]
    )

    const mount = document.createElement('div')
    currentSvg.value = nP.schematic(current, { mount }).svgText
    previousSvg.value = nP.schematic(previous, { mount }).svgText
}

onMounted(() => {
    if (window.nP) {
        drawComparison()
        return
    }
    const script = document.createElement('script')
    script.src = withBase('/nP.js')
    script.onload = drawComparison
    document.head.appendChild(script)
})
</script>

# What's new in nP 0.50.0

## Shared nodes replace junction tees

Give every terminal that meets at a wire junction the same node number in `nP.nodal()`. nP handles the junction internally, so ordinary wire connections no longer need `Tee()`, `Tee4()`, or `Tee5()` rows. The same node list drives the electrical analysis and the schematic.

### Is · One shared node

R1, R2, and R3 meet at node 2. The dot on the main wire marks the junction.

<div class="junction-comparison" data-comparison="is" v-html="currentSvg"></div>

### Was · An explicit Tee

The same three 75 Ω resistors and short used a `Tee()` to join nodes 2, 5, and 6. Keep explicit tees when the tee itself is part of the intended circuit, such as a modeled microstrip tee.

<div class="junction-comparison" data-comparison="was" v-html="previousSvg"></div>

[Wire a shared node in the Guide](./connecting-nports.md#wire-components-with-nodal) · [See the four-resistor schematic and its routes](./schematic-sentences.md#four-resistor-example)

[What's new in nP 0.49.0](./whats-new-0-49-0.md)

<style scoped>
.junction-comparison :deep(svg) {
    display: block;
    width: 100%;
    max-width: 650px;
}
</style>
