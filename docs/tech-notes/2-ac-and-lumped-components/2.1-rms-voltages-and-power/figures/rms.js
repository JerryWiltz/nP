// Modified: 2026-12-15
var peak = 170;
var samplesPerCycle = 20;
var cycles = 5;
var samples = cycles * samplesPerCycle;
var volts = [['Cycle', 'Voltage']];
var squares = [['Cycle', 'Squared voltage']];
var totals = [['Cycle', 'Sum'], [0, 0]];
var means = [['Cycle', 'Mean square']];
var roots = [['Cycle', 'RMS']];
var sum = 0;

for (var n = 0; n < samples; n++) {
    var time = n / samplesPerCycle;
    var voltage = peak * Math.cos(2 * Math.PI * time);
    var square = voltage * voltage;
    volts.push([time, voltage]);
    squares.push([time, square]);

    sum += square;
    var count = n + 1;
    var elapsed = count / samplesPerCycle;
    var mean = sum / count;
    totals.push([elapsed, sum]);
    means.push([elapsed, mean]);
    roots.push([elapsed, Math.sqrt(mean)]);
}

// Close the last cycle on the plots without counting another sample.
volts.push([cycles, peak]);
squares.push([cycles, peak * peak]);

var chart = {
    metricPrefix: 'none', xAxisTitle: 'Cycles', xRange: [0, cycles],
    width: 800, height: 260, showLabels: false, pointRadius: 2,
    margin: { top: 35, right: 25, bottom: 50, left: 105 }
};
nP.lineChart({ ...chart, inputTable: [volts],
    title: '1. Start with the cosine voltage', yAxisTitle: 'V' });
nP.lineChart({ ...chart, inputTable: [squares],
    title: '2. Square each voltage', yAxisTitle: 'V²' });
nP.lineChart({ ...chart, inputTable: [totals],
    title: '3. Add the squares', yAxisTitle: 'V²' });
nP.lineChart({ ...chart, inputTable: [means],
    title: '4. Divide by the sample count', yAxisTitle: 'V²' });
nP.lineChart({ ...chart, inputTable: [roots],
    title: '5. Take the square root', yAxisTitle: 'V rms' });
