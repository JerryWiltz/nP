// Modified: 2026-12-13

function finiteComplex(value) {
    return Number.isFinite(value?.x) && Number.isFinite(value.y) &&
        typeof value.getR === 'function' && typeof value.getI === 'function';
}

export function validateNoiseRows(rows, spars) {
    if (!Array.isArray(rows)) throw new TypeError('nPort noise must contain frequency-aligned covariance rows.');
    if (spars && rows.length !== spars.length) throw new RangeError('Noise and S-parameter frequency counts differ.');
    for (const [i, row] of rows.entries()) {
        const ports = spars ? Math.sqrt(spars[i].length - 1) : row?.C?.length;
        if (!Array.isArray(row?.C) || row.C.length !== ports || (spars && row.frequency !== spars[i][0])) {
            throw new RangeError('Noise covariance must match the S-parameter frequency and port count.');
        }
        for (const values of row.C) {
            if (!Array.isArray(values) || values.length !== ports) {
                throw new RangeError('Noise covariance must match the S-parameter frequency and port count.');
            }
            for (const value of values) {
                if (!finiteComplex(value)) throw new RangeError('Noise covariance requires finite complex entries.');
            }
        }
    }
}

// Power-wave connections require one common construction reference and grid.
// Check every component before any DC inspection or partial composition.
export function validateNetworkComponents(components, caller) {
    const reference = components[0]?.global?.Ro;
    const frequencies = components[0]?.spars;
    for (const [index, component] of components.entries()) {
        if (!Number.isFinite(component?.global?.Ro) || component.global.Ro <= 0) {
            throw new RangeError(caller + ' component ' + (index + 1) + ' needs a positive finite reference impedance Ro.');
        }
        if (component.global.Ro !== reference) {
            throw new RangeError(caller + ' components must have the same reference impedance Ro; component ' +
                (index + 1) + ' uses ' + component.global.Ro + ' ohms instead of ' + reference + ' ohms.');
        }
        if (!Array.isArray(component.spars) || !Array.isArray(frequencies) ||
            !frequencies.length || component.spars.length !== frequencies.length) {
            throw new RangeError(caller + ' components must have matching frequency rows.');
        }
        const width = component.spars[0]?.length;
        for (const [i, row] of component.spars.entries()) {
            if (!Array.isArray(row) || row.length !== width || !Number.isInteger(Math.sqrt(width - 1))) {
                throw new RangeError(caller + ' component ' + (index + 1) + ' needs a consistent square S matrix at every frequency.');
            }
            if (!Number.isFinite(row[0]) || row[0] !== frequencies[i][0]) {
                throw new RangeError(caller + ' components must have matching frequency rows with finite frequencies.');
            }
            for (let j = 1; j < width; j++) {
                if (!finiteComplex(row[j])) throw new RangeError(caller + ' component ' + (index + 1) +
                    ' needs finite complex S-parameters at ' + row[0] + ' Hz.');
            }
        }
        // Recheck mutable covariance data without triggering passive synthesis.
        if (component._noise !== undefined) validateNoiseRows(component._noise, component.spars);
    }
}
