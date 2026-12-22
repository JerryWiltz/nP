// Modified: 2026-12-15
nP.global.Ro = 1;
nP.global.fList = nP.global.fGen(0, 1, 501);
var prototype = nP.chebyLPgk(3, 0.1);
var values = nP.chebyLPLCs(prototype, 1, 1);
var filter = nP.lpfGen(values);
var response = filter.out('s21dB');
nP.lineChart({
    inputTable: [response],
    title: 'Chebyshev prototype — 0.1 dB passband ripple',
    metricPrefix: 'none',
    xAxisTitle: 'Frequency (Hz)',
    yAxisTitle: 'S21 (dB)',
    yRange: [-0.11, 0.01],
    showPoints: false,
    showLabels: false
});
