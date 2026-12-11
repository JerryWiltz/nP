// Modified: 2026-12-09

export function appendChartToolbar(container) {
    return container.append('div')
        .style('display', 'flex')
        .style('justify-content', 'flex-end')
        .style('flex-wrap', 'wrap')
        .style('gap', '8px');
}

export function appendChartButton(toolbar, label) {
    return toolbar.append('button')
        .attr('type', 'button')
        .attr('aria-label', label)
        .style('background', 'none')
        .style('border', 'none')
        .style('padding', '4px 8px')
        .style('cursor', 'pointer')
        .style('display', 'inline-flex')
        .style('align-items', 'center')
        .style('gap', '4px')
        .style('border-radius', '6px')
        .style('font', 'inherit')
        .on('mouseover mouseup', function () { this.style.background = '#ccf2ff'; })
        .on('mouseout', function () { this.style.background = 'none'; })
        .on('mousedown', function () { this.style.background = '#00ace6'; });
}

export function saveSvg(markup, filename) {
    const url = URL.createObjectURL(new Blob([markup], {type: 'image/svg+xml;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(URL.revokeObjectURL.bind(URL, url), 0);
}

export function appendSaveSvgButton(toolbar, svg, filename) {
    appendChartButton(toolbar, 'Save SVG').text('Save SVG').on('click', () => {
        const graphic = svg.cloneNode(true);
        // Use the SVG's intrinsic dimensions when the file is opened on its own.
        graphic.style.removeProperty('width');
        graphic.style.removeProperty('height');
        graphic.style.removeProperty('max-width');
        saveSvg(new XMLSerializer().serializeToString(graphic), filename);
    });
}
