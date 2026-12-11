<!-- Modified: 2026-12-09 -->

<script setup>
import { onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

const lineMount = ref(null)
const smithMount = ref(null)
const tableMount = ref(null)
const logMount = ref(null)
const previewError = ref('')
const bundleUrl = withBase('/nP.js')

function renderPreviews() {
  if (!lineMount.value) return
  const nP = window.nP
  const frequencies = nP.global.fGen(1e9, 3e9, 5)
  const inductor = nP.L(5e-9, { fList: frequencies })
  const network = nP.cascade(inductor)
  const outputOptions = { units: { frequency: 'GHz' } }
  const magnitude = network.out('s11dB', outputOptions)
  const reflection = network.out('s11Re', 's11Im', outputOptions)
  const firstReflection = network.spars[0][1]
  const backgroundColor = '#ffffff'

  nP.lineChart({ inputTable: [magnitude], title: 'S11 versus frequency',
    mount: lineMount.value, backgroundColor })
  nP.smithChart({ inputTable: [reflection], title: 'Complex S11',
    mount: smithMount.value, backgroundColor, width: 440, height: 440 })
  nP.lineTable({ inputTable: [magnitude], title: 'S11 readings',
    mount: tableMount.value, backgroundColor })
  nP.log(firstReflection, { mount: logMount.value })
}

onMounted(() => {
  if (window.nP) {
    renderPreviews()
    return
  }
  const script = document.createElement('script')
  script.src = bundleUrl
  script.onload = renderPreviews
  script.onerror = () => { previewError.value = 'Unable to load the display examples.' }
  document.head.appendChild(script)
})
</script>

# Charts, tables, and logs

**Signature**

```js
nP.lineChart(options = {})
nP.smithChart(options = {})
nP.lineTable(options = {})
nP.log(
    value = 'Hello, nPort!',
    options = {}
)
```

These helpers append a display to a page and require a browser DOM. Use the same result data to make several displays. For measurement names and units, see [Network output](./network-output.md).

The live examples below use a 5 nH series inductor swept from 1 to 3 GHz. See the [complete HTML example](#example-·-three-views-of-an-inductor-s-input-reflection).

<p v-if="previewError" role="status">{{ previewError }}</p>

## Input tables and units

A table starts with a row of nonempty string headings. Each data row has the same number of columns as the heading row. Pass one table as `inputTable: response`, or more than one as `inputTable: [response, comparison]`.

| Helper | Input and multiple traces |
| --- | --- |
| `lineChart()` | Column 1 contains x values. Each remaining column is a separate trace and needs a unique name within its table. Use finite numbers and at least one data row. |
| `smithChart()` | Column 1 contains frequency. Each trace uses an adjacent pair of real and imaginary columns with the same name stem and exact suffixes `Re`, then `Im`. Use finite numbers and at least one data row. |
| `lineTable()` | Column 1 is the measurement axis or a text label. Other columns contain measurements. Cells accept finite numbers and strings. Multiple tables appear in order, each with its own headings. |

Each helper displays built-in sample data when called with no `inputTable`. The tables you supply retain their original values.

`metricPrefix` divides the numeric first column by the selected factor for display. It defaults to `'giga'` (divide by 1e9). The supported display prefixes are `'tera'`, `'giga'`, `'mega'`, `'kilo'`, `'none'` (or `'one'`), `'deci'`, `'centi'`, `'milli'`, `'micro'`, `'nano'`, and `'pico'`. Use `'none'` for an axis already expressed in the desired unit, such as a demodulator table in ns. On a Smith chart, this setting affects the frequency shown in point tooltips. The complex coordinates are dimensionless.

For tables read with a `units` option, omit `metricPrefix` or set it to `'none'`. Plotted tables with explicitly selected units must use the same horizontal quantity and unit. Unit-aware line charts derive their axis titles from the table. An explicit axis title takes precedence. If you copy or serialize a unit-selected table, use `metricPrefix: 'none'` for the resulting plain array. See [Output units](./output-units-and-curves.md#output-units).

## Shared display options

| Option | Default and meaning |
| --- | --- |
| `mount` | `'body'`. CSS selector or DOM element to receive the chart or table. |
| `title` | Omitted. Text above the display. Legacy fallback names are `chartTitle` and `tableTitle`. |
| `containerId` | Optional HTML container identifier. |
| `svgId` | Optional SVG identifier. |
| `fontFamily` | `'sans-serif'`. |
| `fontSize` | 14 px. `containerFontSizePx` overrides this size. |
| `backgroundColor` | Transparent by default. Sets the SVG background and its PNG copy. Legacy fallback name is `pngBackground`. |

`lineChart()`, `lineTable()`, `smithChart()`, `schematic()`, and `log()` each append a block `<div>` to the document body by default. For a responsive layout, give each output its own mount inside a CSS grid. The grid can put outputs side by side when there is room and stack them in a narrow content area.

## Line chart

Use `lineChart()` to plot a sweep or waveform. Lines connect points in the order supplied. Use `plotType: 'bar'` to show discrete measurements such as spectral bins.

<div ref="lineMount"></div>

| Option | Default and meaning |
| --- | --- |
| `plotType` | `'line'`. Choose `'bar'` for bars. |
| `barWidth` | 4 px. Adjacent bars may be narrower. |
| `barBaseline` | 0. The y range must include this baseline. |
| `xAxisTitle` | `'Frequency'` for a plain table. Use the displayed units. |
| `yAxisTitle` | `'dB'` for a plain table. Use the displayed units. |
| `xScale` | `'linear'`. Choose `'log'` for a positive domain. |
| `yScale` | `'linear'`. Choose `'log'` for a positive domain. Bars then require positive values and baseline. Plot values already in dB on a linear axis. |
| `xRange` | Automatic. Supply two endpoints in input units. Use `[1e9, 3e9]` for a 1–3 GHz axis when the table is in Hz. |
| `yRange` | Automatic. Supply two endpoints in input units. |
| `xAxisPosition` | `'bottom'`, `'top'`, or `'origin'`. Origin requires zero in the y domain. |
| `yAxisPosition` | `'left'`, `'right'`, or `'origin'`. Origin requires zero in the x domain. |
| `width` | 700 px. The chart can shrink to fit its mount. |
| `height` | 450 px. |
| `margin` | 35 top, 80 right, 55 bottom, and 75 left in px. |
| `plotBorderColor` | `'black'`. |
| `plotBorderWidth` | 1 px. |

An automatic linear line plot adds y-axis padding before rounding ticks. Use an explicit `yRange` to choose the data range. For a line or Smith chart, the following trace and grid options also apply.

| Option | Default and meaning |
| --- | --- |
| `showPoints` | `true`. Markers show values on hover. |
| `showLabels` | `true`, except in bar mode. |
| `showGrid` | `true`. |
| `gridColor` | `'#e0e0e0'`. |
| `traceColor` | `true`. Set `false` for grayscale. |
| `traceWidth` | 2 px. |
| `pointRadius` | 3 px. |
| `labelFontSize` | Inherited size unless supplied. |
| `labelColor` | Inherited color unless supplied. |

## Smith chart

Use `network.out('s11Re', 's11Im')` for the reflection looking into port 1. To show both reflections, use `network.out('s11Re', 's11Im', 's22Re', 's22Im')`. The Smith chart uses the supplied reflection values directly. The chart center is a match and the grid represents normalized impedance. A point tooltip reports frequency, real and imaginary parts, magnitude, and angle.

<div ref="smithMount"></div>

| Option | Default and meaning |
| --- | --- |
| `width` | 600 px. The chart can scale to fit its mount. |
| `height` | 600 px. |
| `margin` | 40 px on each side. |
| `unitCircleColor` | `'black'`. |
| `unitCircleWidth` | 1.5 px. |
| Trace and grid options | Same `showPoints`, `showLabels`, `showGrid` and appearance options as line charts. |

## Line table

The SVG table sizes itself from its rows, columns, and title. Wider tables scroll horizontally in a narrow mount. Numeric cells display five decimal places. Keep the original array for full numerical precision.

<div ref="tableMount"></div>

| Option | Default and meaning |
| --- | --- |
| `columnWidth` | 100 px. |
| `rowHeight` | 20 px. |
| `margin` | 28 px at the top and 20 px on each other side. |
| `headColor` | `'color'`. Choose `'gray'` for gray. |
| `headerColor` | Overrides the color mode. |
| `headerFill` | Sets an explicit fill. |
| `cellFill` | `'transparent'`. |
| `cellBorderColor` | `'black'`. |
| `cellBorderWidth` | 1 px. |
| `tableBorderColor` | `'none'`. |
| `tableBorderWidth` | 1 px. |
| `showWHAlert` | `false`. Set `true` to show the computed width and height in a browser alert. |

## Returned controls and clipboard

**Returns** an object with DOM elements and styling methods. Style methods take a CSS property object or declaration string and return `undefined`.

### All three helpers

| Returned item | Value or behavior |
| --- | --- |
| `container` | HTML element that holds the display and its controls. Call `result.container.remove()` to remove the display. |
| `svg` | SVG element for the display. |
| `background` | SVG background element. |
| `title` | SVG title text element. |
| `setBackgroundStyle(style)` | Styles the background. |
| `setTitleStyle(style)` | Styles the title. |

### Both chart helpers

| Returned item | Value or behavior |
| --- | --- |
| `chartBackground` | Alias of `background`. |
| `txtChartTitle` | Alias of `title`. |
| `txtChartLabels` | Array of trace label elements. |
| `setChartBackgroundStyle(style)` | Alias of `setBackgroundStyle(style)`. |
| `setTxtChartTitleStyle(style)` | Alias of `setTitleStyle(style)`. |
| `setTxtChartLabelsStyle(style)` | Styles the trace labels. |

### Line chart

| Returned item | Value or behavior |
| --- | --- |
| `plotBorder` | Plot border element. |
| `txtXAxisTitle` | Horizontal axis title element. |
| `txtYAxisTitle` | Vertical axis title element. |
| `xAxisGroup` | Horizontal axis group. |
| `yAxisGroup` | Vertical axis group. |
| `xGridGroup` | Horizontal scale grid group. |
| `yGridGroup` | Vertical scale grid group. |
| `setPlotBorderStyle(style)` | Styles the plot border. |
| `setTxtXAxisTitleStyle(style)` | Styles the horizontal axis title. |
| `setTxtYAxisTitleStyle(style)` | Styles the vertical axis title. |
| `setTxtXAxisNumbersStyle(style)` | Styles the horizontal tick labels. |
| `setTxtYAxisNumbersStyle(style)` | Styles the vertical tick labels. |
| `setXAxisLineStyle(style)` | Styles the horizontal axis line and ticks. |
| `setYAxisLineStyle(style)` | Styles the vertical axis line and ticks. |
| `setXGridLineStyle(style)` | Styles grid lines at horizontal-axis ticks. |
| `setYGridLineStyle(style)` | Styles grid lines at vertical-axis ticks. |

### Smith chart

| Returned item | Value or behavior |
| --- | --- |
| `unitCircle` | Outer circle element. |
| `smithGridGroup` | Smith grid group. |
| `traceGroup` | Trace group. |
| `labelGroup` | Label group. |
| `setUnitCircleStyle(style)` | Styles the outer circle. |
| `setSmithGridStyle(style)` | Styles the Smith grid. |

### Line table

| Returned item | Value or behavior |
| --- | --- |
| `tableBackground` | Alias of `background`. |
| `txtTableTitle` | Alias of `title`. |
| `tableBorder` | Table border element. |
| `txtHeaders` | Array of column header text elements. |
| `txtData` | Array of data cell text elements. |
| `setTableBackgroundStyle(style)` | Alias of `setBackgroundStyle(style)`. |
| `setTxtTableTitleStyle(style)` | Alias of `setTitleStyle(style)`. |
| `setTableBorderStyle(style)` | Styles the table border. |
| `setTxtTableHeadersStyle(style)` | Styles the column headings. |
| `setTxtTableDataStyle(style)` | Styles the data cell text. |

Use **Copy PNG** on any chart or table to copy an image of its SVG. Use **Copy CSV** on a line table to copy the displayed data, with five decimal places and the displayed first-column scale. Separate input tables are separated by a blank line in the CSV. Clipboard availability depends on the browser and page context.

**Save SVG** downloads the graphic at its native SVG size with its title and all table rows and columns. The toolbar stays outside the downloaded graphic.

## Log

**Returns** the `<pre>` element inside the output `<div>`.

| Option | Meaning |
| --- | --- |
| `mount` | CSS selector or DOM element. Defaults to the document body. Pass `'.outputBox'` explicitly to use that element. |

Here is the logged complex S11 at 1 GHz.

<div ref="logMount" aria-label="Logged complex S11 at 1 GHz"></div>

| Input | Display |
| --- | --- |
| String or boolean | Literal text. |
| Number or `nP.complex()` | Four significant digits, with real and imaginary parts shown for a complex number. |
| Array of strings, numbers, or complex values | One-column HTML table. A rectangular array of rows displays as a multi-column table. |
| `nP.matrix()` | Table of its numeric or complex entries. |
| Nonempty plain object | Indented JSON text. |

An unsupported value displays `nP.log can't read this input`. A missing explicit mount throws a `TypeError`.

## Example · Three views of an inductor's input reflection

*Sweep a 5 nH series inductor from 1 to 3 GHz. Plot S11 in dB, plot the complex reflection on a Smith chart, show the S11 readings in a table, and log the first complex reflection value.*

The line chart and table use the same array. The Smith chart uses paired real and imaginary columns from the same network. At 50 Ω, S11 goes from about −10.47 dB at 1 GHz to −3.28 dB at 3 GHz, with the complex trace in the upper half of the Smith chart.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Three views of input reflection</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        nP.global.fList = nP.global.fGen(1e9, 3e9, 5);

        var l1 = nP.L(5e-9);
        var network = nP.cascade(l1);
        var outputOptions = {units: {frequency: 'GHz'}};
        var magnitude = network.out('s11dB', outputOptions);
        var reflection = network.out('s11Re', 's11Im', outputOptions);
        var firstReflection = network.spars[0][1];

        nP.lineChart({inputTable: [magnitude], title: 'S11 versus frequency'});
        nP.smithChart({inputTable: [reflection], title: 'Complex S11'});
        nP.lineTable({inputTable: [magnitude], title: 'S11 readings'});
        nP.log(firstReflection);
    </script>
</body>
</html>
```
