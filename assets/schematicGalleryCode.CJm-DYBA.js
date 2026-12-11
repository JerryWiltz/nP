// Modified: 2026-12-06
// Runs inside the gallery's preview frame, after nP.js and before the example.
(() => {
    const api = window.nP
    const calls = new WeakMap()
    const snippets = new WeakMap()
    const keys = ['fList', 'tList', 'Ro', 'Temp', 'twoTone']
    const reference = Symbol('recorded nP call')
    const indent = level => '    '.repeat(level)

    function snapshot(value, visiting = new Set()) {
        if (value === null || typeof value !== 'object') {
            if (typeof value === 'function' || typeof value === 'symbol') throw new TypeError('Unsupported example input')
            return value
        }
        const call = calls.get(value)
        if (call) return {[reference]: call}
        if (visiting.has(value)) throw new TypeError('Circular example input')
        if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) {
            throw new TypeError('Unsupported example object')
        }
        visiting.add(value)
        const copy = Array.isArray(value) ? value.map(item => snapshot(item, visiting))
            : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, snapshot(item, visiting)]))
        visiting.delete(value)
        return copy
    }

    function settings() {
        return Object.fromEntries(keys.map(key => [key, snapshot(api.global[key])]))
    }

    function number(value) {
        if (Object.is(value, -0)) return '-0'
        const plain = String(value)
        if (!Number.isFinite(value) || value === 0) return plain
        const exponent = value.toExponential().replace('e+', 'e')
        return exponent.length < plain.length ? exponent : plain
    }

    function format(value, level, resolve, forceList = false) {
        if (value && value[reference]) return resolve(value[reference])
        if (typeof value === 'number') return number(value)
        if (value === undefined) return 'undefined'
        if (value === null || typeof value !== 'object') return JSON.stringify(value)
        if (Array.isArray(value)) {
            if (!value.length) return '[]'
            const items = value.map(item => format(item, level + 1, resolve))
            const single = '[ ' + items.join(', ') + ' ]'
            if (!forceList && !single.includes('\n') && single.length <= 160 - indent(level).length) return single
            return '[\n' + items.map(item => indent(level + 1) + item).join(',\n') + '\n' + indent(level) + ']'
        }
        const fields = Object.entries(value)
        if (!fields.length) return '{}'
        return '{\n' + fields.map(([key, item]) => {
            const property = /^[$A-Z_a-z][$\w]*$/.test(key) && key !== '__proto__' ? key : '[' + JSON.stringify(key) + ']'
            return indent(level + 1) + property + ': ' + format(item, level + 1, resolve, key === 'paths')
        }).join(',\n') + '\n' + indent(level) + '}'
    }

    function argumentList(name, args) {
        return name === 'nodal' || args.length > 2 || args.some(arg => arg.includes('\n'))
            ? '(\n' + args.map(arg => indent(1) + arg).join(',\n') + '\n)' : '(' + args.join(', ') + ')'
    }

    function createSnippet(input, options, drawingSettings) {
        const definitions = []
        const names = new Map()
        const counts = new Map()
        const previousSettings = new Map()
        let started = false

        function applySettings(next) {
            for (const key of keys) {
                const expression = format(next[key], 0, resolve)
                if (previousSettings.get(key) === expression) continue
                previousSettings.set(key, expression)
                const defaults = {fList: '[ 2e9 ]', tList: '[]', Ro: '50', Temp: '293', twoTone: 'undefined'}
                if (!started && expression === defaults[key]) continue
                definitions.push('nP.global.' + key + ' = ' + expression + ';')
            }
            started = true
        }

        function resolve(call) {
            if (names.has(call)) return names.get(call)
            const args = call.args.map(arg => format(arg, 1, resolve))
            applySettings(call.settings)
            const base = call.name === 'nodal' || call.name === 'cascade' ? 'network' : call.name.toLowerCase()
            const count = (counts.get(base) || 0) + 1
            counts.set(base, count)
            const variable = base + count
            definitions.push('var ' + variable + ' = nP.' + call.name + argumentList(call.name, args) + ';')
            names.set(call, variable)
            return variable
        }

        const args = []
        if (input[reference]) args.push(resolve(input[reference]))
        else {
            const standalone = format(input, 0, resolve)
            definitions.push('var drawing = ' + standalone + ';')
            args.push('drawing')
        }
        if (Object.keys(options).length) args.push(format(options, 1, resolve))
        if (started) applySettings(drawingSettings)
        if (started) definitions.unshift('nP.global();')
        return definitions.join('\n') + '\n\nnP.schematic' + argumentList('schematic', args) + ';'
    }

    for (const [name, implementation] of Object.entries(api)) {
        if (typeof implementation !== 'function' || name === 'global' || name === 'schematic') continue
        api[name] = function (...args) {
            let call
            try {
                call = {name, args: args.map(arg => snapshot(arg)), settings: settings()}
            } catch {
                // Unsupported source inputs can still render normally.
            }
            const result = Reflect.apply(implementation, this, args)
            if (call && result && typeof result === 'object' && !Array.isArray(result)) calls.set(result, call)
            return result
        }
    }

    const schematic = api.schematic
    api.schematic = function (input, options) {
        const result = schematic(input, options)
        if (result.svg) {
            try {
                const {mount: _mount, containerId: _containerId, ...drawingOptions} = options || {}
                snippets.set(result.svg, createSnippet(snapshot(input), snapshot(drawingOptions), settings()))
            } catch {
                // An unavailable snippet does not affect the original drawing.
            }
        }
        return result
    }
    window.npGallerySnippets = snippets
})()
