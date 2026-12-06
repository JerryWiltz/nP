import {complex} from '../../np-math/src/complex';
import {passiveNoiseCovariance} from './passiveNoise';
import {noiseAnalysis} from './noiseFigure';
import {connectionModel, intermodAt, waveDbm, oipDbm} from './intermod';
import {validateSignal, compatibleSignals, signalWithRows} from './signal';
import {stabilityAt, stabilityRows} from './stability';
import {cascadeDcModel} from './dcModel';
import {rfConnection, withOperatingPoints} from './operatingPointHandoff';
import {prepareDcBias, retainDcBias} from './dcBias';
import {validateNetworkComponents} from './combining/connectionValidation';
import {outputTable, unitColumn} from '../../np-global/src/outputUnits';
import {isDcSelector} from './dcOutput';
import {isDetectionSelector} from './rectification';

// Modified: 2026-12-04
var conjugate = function (value) { return complex(value.getR(), -value.getI()); };

function outputHeadings(selectors, options) {
	if (!options || Array.isArray(options)) throw new TypeError('nPort.out() options must be an object.');
	var label = options.label;
	if (label === undefined) return selectors;
	if (typeof label !== 'string' || !label.trim()) throw new TypeError('nPort.out() label must be a nonempty string.');
	return selectors.map(selector => selectors.length === 1 ? label : label + ': ' + selector);
}

function rfUnitColumn(selection, selector, heading) {
	const suffix = selection.kind === 'signal' ? selection.format :
		(selection.kind === 'IM' || selection.kind === 'OIP') && selector.endsWith('dBm') ? 'dBm' :
		selection.kind === 'noiseFloor' && selector.endsWith('dBmHz') ? 'dBmHz' :
		selection.format === 'dB' && selector.endsWith('dB') ? 'dB' : '';
	const name = suffix ? selector.slice(0, -suffix.length) : selector;
	const title = heading === selector ? name : heading.endsWith(': ' + selector) ? heading.slice(0, -selector.length) + name : heading;
	if (selection.kind === 'signal') return unitColumn(selection.format === 'V' ? 'voltage' : selection.format === 'Deg' ? 'angle' : 'power',
		selection.format === 'Deg' ? 'deg' : selection.format, title);
	if (selection.kind === 's' && selection.format === 'ang') return unitColumn('angle', 'deg');
	if (selection.kind === 'c') return unitColumn('powerDensity', selection.format === 'dB' ? 'dBW/Hz' : 'W/Hz', title);
	if (selection.kind === 'noiseFloor') return unitColumn('powerDensity', 'dBm/Hz', title);
	if (selection.kind === 'IM' || selection.kind === 'OIP') return unitColumn('power', 'dBm', title);
	if (selection.format === 'dB') return {unit: 'dB', title};
	return null;
}

function resultAxis(selectors, options, dc, detection) {
	const detectionSelected = selectors.some(selector => isDetectionSelector(selector) && !isDcSelector(selector));
	const dcSelected = selectors.some(selector => isDcSelector(selector) && !isDetectionSelector(selector));
	const dcOptions = ['node', 'nodes', 'path', 'component'].some(key => options[key] !== undefined);
	const preferDetection = !dcOptions && (detectionSelected || (!dcSelected && !dc && detection));
	const axes = new Set(selectors.map(selector => {
		if (isDetectionSelector(selector) && (preferDetection || !isDcSelector(selector))) return 'detection';
		return isDcSelector(selector) ? 'dc' : 'rf';
	}));
	if (axes.size > 1) throw new TypeError('nPort.out() returns one table per call. Request RF, DC and detection in separate calls.');
	return axes.values().next().value;
}

function portPair({inputPort = 1, outputPort = 2} = {}) {
	return inputPort < 10 && outputPort < 10 ? String(outputPort) + inputPort : '(' + outputPort + ',' + inputPort + ')';
}

export function nPort() { this._noise = undefined; this._signal = undefined; }; // base class for nPort objects

var derivePassiveNoise = function (nPortObject) {
	if (!nPortObject.spars) return undefined;
	var temperature = nPortObject._noiseTemperature === undefined ? 293 : nPortObject._noiseTemperature;
	var portCount = Math.sqrt(nPortObject.spars[0].length - 1);
	return nPortObject.spars.map(function (row) {
		return {frequency: row[0], C: passiveNoiseCovariance(row, portCount, temperature)};
	});
};

// The canonical noise shape is an array of {frequency, C} rows.  Retain
// .covariance as a read-only alias for older callers of combined nPorts.
var normalizeNoise = function (noiseData, spars) {
	var rows = Array.isArray(noiseData) ? noiseData : noiseData && noiseData.covariance;
	if (!Array.isArray(rows)) throw new TypeError('nPort noise must contain frequency-aligned covariance rows.');
	if (spars && rows.length !== spars.length) throw new RangeError('Noise and S-parameter frequency counts differ.');
	for (var i = 0; i < rows.length; i++) {
		var portCount = spars ? Math.sqrt(spars[i].length - 1) : rows[i] && rows[i].C && rows[i].C.length;
		if (!rows[i] || (spars && rows[i].frequency !== spars[i][0]) ||
			!Array.isArray(rows[i].C) || rows[i].C.length !== portCount ||
			rows[i].C.some(function (row) {
				return !Array.isArray(row) || row.length !== portCount ||
					row.some(function (value) {
						return !value || typeof value.getR !== 'function' || typeof value.getI !== 'function';
					});
			})) {
			throw new RangeError('Noise covariance must match the S-parameter frequency and port count.');
		}
	}
	if (!Object.prototype.hasOwnProperty.call(rows, 'covariance')) {
		Object.defineProperty(rows, 'covariance', {value: rows});
	}
	return rows;
};

function cascadeRf(n2, description) { // cascade two 2-ports along with method chaining since it returns an nPort
		var freqCount, one = complex(1,0),
			sparsA = this.getspars(),
			sparsB = n2.getspars(),
			s11, s12, s21, s22, s11a, s12a, s21a, s22a, s11b, s12b, s21b, s22b, sparsArray = [];
		for (freqCount = 0; freqCount < this.spars.length; freqCount++) {
			s11a = sparsA[freqCount][1]; s12a = sparsA[freqCount][2]; s21a = sparsA[freqCount][3]; s22a = sparsA[freqCount][4];			
			s11b = sparsB[freqCount][1]; s12b = sparsB[freqCount][2]; s21b = sparsB[freqCount][3]; s22b = sparsB[freqCount][4];

			s11 = s11a.add (( s12a.mul(s11b).mul(s21a) ).div( (one.sub( s22a.mul(s11b) ) ) ) );
			s12 =           ( s12a.mul(s12b)           ).div( (one.sub( s22a.mul(s11b) ) ) )  ;
			s22 = s22b.add (( s21b.mul(s22a).mul(s12b) ).div( (one.sub( s22a.mul(s11b) ) ) ) );
			s21 =           ( s21a.mul(s21b)           ).div( (one.sub( s22a.mul(s11b) ) ) )  ;
			sparsArray[freqCount] =	[sparsA[freqCount][0],s11, s12, s21, s22];
		};
		var noiseCovariance = [];
		var noiseA = this.noise;
		var noiseB = n2.noise;
		var signalA = this.signal;
		var signalB = n2.signal;
		var signalTemplate = compatibleSignals(signalA, signalB);
		var signalRows = signalTemplate ? [] : undefined;
		for (freqCount = 0; freqCount < this.spars.length; freqCount++) {
			var a12 = sparsA[freqCount][2], a22 = sparsA[freqCount][4];
			var b11 = sparsB[freqCount][1], b21 = sparsB[freqCount][3];
			var denominator = one.sub(a22.mul(b11));
			var transferA = [
				[one, a12.mul(b11).div(denominator)],
				[complex(0, 0), b21.div(denominator)]
			];
			var transferB = [
				[a12.div(denominator), complex(0, 0)],
				[b21.mul(a22).div(denominator), one]
			];
			var covarianceA = noiseA && noiseA[freqCount] ? noiseA[freqCount].C : [[complex(0, 0), complex(0, 0)], [complex(0, 0), complex(0, 0)]];
			var covarianceB = noiseB && noiseB[freqCount] ? noiseB[freqCount].C : [[complex(0, 0), complex(0, 0)], [complex(0, 0), complex(0, 0)]];
			var outputCovariance = [];
			for (var outputRow = 0; outputRow < 2; outputRow++) {
				outputCovariance[outputRow] = [];
				for (var outputCol = 0; outputCol < 2; outputCol++) {
					var covariance = complex(0, 0);
					for (var sourceRow = 0; sourceRow < 2; sourceRow++) {
						for (var sourceCol = 0; sourceCol < 2; sourceCol++) {
							covariance = covariance
								.add(transferA[outputRow][sourceRow].mul(covarianceA[sourceRow][sourceCol]).mul(conjugate(transferA[outputCol][sourceCol])))
								.add(transferB[outputRow][sourceRow].mul(covarianceB[sourceRow][sourceCol]).mul(conjugate(transferB[outputCol][sourceCol])));
						}
					}
					outputCovariance[outputRow][outputCol] = covariance;
				}
			}
			noiseCovariance[freqCount] = {frequency: sparsA[freqCount][0], C: outputCovariance};
			if (signalRows) {
				var wavesA = signalA ? signalA.rows[freqCount].waves : [complex(0, 0), complex(0, 0)];
				var wavesB = signalB ? signalB.rows[freqCount].waves : [complex(0, 0), complex(0, 0)];
				var outputWaves = [];
				for (var wavePort = 0; wavePort < 2; wavePort++) {
					outputWaves[wavePort] = complex(0, 0);
					for (var sourcePort = 0; sourcePort < 2; sourcePort++) {
						outputWaves[wavePort] = outputWaves[wavePort]
							.add(transferA[wavePort][sourcePort].mul(wavesA[sourcePort]))
							.add(transferB[wavePort][sourcePort].mul(wavesB[sourcePort]));
					}
				}
				signalRows[freqCount] = {frequency: sparsA[freqCount][0], waves: outputWaves};
			}
		}
		var casOut = new nPort();
		casOut.setspars(sparsArray);
		casOut.setglobal(this.global);
		casOut.noise = noiseCovariance;
		if (signalRows) casOut.signal = signalWithRows(signalTemplate, signalRows);
		casOut._displayFrequencies = this._displayFrequencies || n2._displayFrequencies;
		casOut._intermod = connectionModel([this, n2], [4, 2, 1, 5, 0, 3]);
		casOut._schematic = {kind: 'cascade', left: this._schematic, right: n2._schematic};
		casOut._dcModel = description || cascadeDcModel(this, n2, this.global);
		casOut._rfModel = rfConnection([this, n2], rebuildCascade);
		return casOut;
}

export function rebuildCascade(components) {
	validateNetworkComponents(components, 'cas()');
	return cascadeRf.call(components[0], components[1]);
}

nPort.prototype = {
	constructor: nPort,
	setglobal: function (global) {
		this.global = {...global, fList: Array.isArray(global.fList) ? global.fList.slice() : global.fList,
			tList: Array.isArray(global.tList) ? global.tList.slice() : global.tList,
			twoTone: global.twoTone ? {...global.twoTone} : global.twoTone};
		this._noiseTemperature = global.Temp;
		if (global.twoTone) this._displayFrequencies = global.fList.slice();
	},
	getglobal: function () {return this.global;},
	setspars: function (sparsArray) {
		if (this._noise !== undefined) normalizeNoise(this._noise, sparsArray);
		if (this._signal !== undefined) validateSignal(this._signal, sparsArray);
		this.spars = sparsArray;
	},
	getspars: function () { return this.spars; },
	_withOperatingPoints: function (records) { return withOperatingPoints(this, records); },
	get stability() { return stabilityRows(this.spars); },
	get noise() {
		if (this._noise === undefined && this.spars) {
			this._noise = normalizeNoise(derivePassiveNoise(this), this.spars);
		}
		return this._noise;
	},
	set noise (noiseData) { this._noise = normalizeNoise(noiseData, this.spars); },
	get signal() { return this._signal; },
	set signal(signalData) { this._signal = validateSignal(signalData, this.spars); },
	cas: function cas(n2) {
		validateNetworkComponents([this, n2], 'cas()');
		var description = cascadeDcModel(this, n2, this.global);
		var prepared = prepareDcBias(description, [this, n2]);
		var components = prepared ? prepared.components : [this, n2];
		return retainDcBias(cascadeRf.call(components[0], components[1], description), prepared);
	},
	out : function out (...selectors) {
		var options = selectors.length && typeof selectors[selectors.length - 1] === 'object' ?
			selectors.pop() : {};
		if (!selectors.length) throw new TypeError('nPort.out() requires a measurement selector, such as s21dB.');
		if (!options || Array.isArray(options)) throw new TypeError('nPort.out() options must be an object.');
		if (selectors.some(selector => typeof selector !== 'string')) throw new TypeError('nPort.out() selectors must be strings.');
		const {dc = this.operatingPoint, detection, noise, intermodulation} = this.analysis ?? {};
		const axis = resultAxis(selectors, options, dc, detection);
		if (axis === 'dc') {
			if (!dc) throw new RangeError('DC output requires {analysis: {dc: true}} or an automatically solved operating point.');
			return dc.out(...selectors, options);
		}
		if (axis === 'detection') {
			if (!detection) throw new RangeError('Detection output requires {analysis: {detection: {...}}}.');
			return detection.out(...selectors, options);
		}
		const noiseOptions = {...noise?.options, ...options};
		const noisePair = portPair(noise), intermodPair = portPair(intermodulation);
		selectors = selectors.flatMap(selector => {
			if (selector !== 'intermodulation') return [selector];
			if (!intermodulation) throw new RangeError('intermodulation output requires {analysis: {intermodulation: true}} or a product request.');
			return intermodulation.products.map(product => product + intermodPair + 'dBm');
		});
		var spars = this.getspars();
		var portCount = Math.sqrt(spars[0].length - 1);
		var headings = outputHeadings(selectors, options);
		var parsed = selectors.map(function (selector) {
			if (selector === 'NF') selector = 'NF' + noisePair + 'dB';
			if (selector === 'ip3') selector = 'OIP3lower' + intermodPair + 'dBm';
			if (selector === 'noiseFloor') selector = 'noiseFloor' + noisePair + 'dBmHz';
			if (selector === 'K' || selector === 'deltaMag') return {kind: 'stability', format: selector};
			var match = /^s([1-9])([1-9])(dB|mag|ang|Re|Im)$/.exec(selector);
			if (match) return {kind: 's', row: Number(match[1]) - 1, col: Number(match[2]) - 1, format: match[3]};
			match = /^signal([1-9]\d*)(V|Deg|dBm)$/.exec(selector);
			if (match) return {kind: 'signal', row: Number(match[1]) - 1, format: match[2]};
			match = /^c([1-9])([1-9])(Re|Im|mag|dB)?$/.exec(selector);
			if (match) return {kind: 'c', row: Number(match[1]) - 1, col: Number(match[2]) - 1, format: match[3] || 'Re'};
			match = /^NF([1-9])([1-9])(dB)?$/.exec(selector);
			if (!match) match = /^NF\(([1-9]\d*),([1-9]\d*)\)(dB)?$/.exec(selector);
			if (match) return {kind: 'NF', row: Number(match[1]) - 1, col: Number(match[2]) - 1, format: match[3] || 'factor'};
			match = /^noiseFloor([1-9])([1-9])dBmHz$/.exec(selector);
			if (!match) match = /^noiseFloor\(([1-9]\d*),([1-9]\d*)\)dBmHz$/.exec(selector);
			if (match) return {kind: 'noiseFloor', row: Number(match[1]) - 1, col: Number(match[2]) - 1};
			match = /^IM(2sum|2diff|3lower|3upper)([1-9])([1-9])dBm$/.exec(selector);
			if (!match) match = /^IM(2sum|2diff|3lower|3upper)\(([1-9]\d*),([1-9]\d*)\)dBm$/.exec(selector);
			if (match) return {kind: 'IM', product: 'im' + match[1], row: Number(match[2]) - 1, col: Number(match[3]) - 1};
			match = /^H2f([12])([1-9])([1-9])dBm$/.exec(selector);
			if (!match) match = /^H2f([12])\(([1-9]\d*),([1-9]\d*)\)dBm$/.exec(selector);
			if (match) return {kind: 'IM', product: 'harm' + match[1], row: Number(match[2]) - 1, col: Number(match[3]) - 1};
			match = /^OIP(2sum|2diff|3lower|3upper)([1-9])([1-9])dBm$/.exec(selector);
			if (!match) match = /^OIP(2sum|2diff|3lower|3upper)\(([1-9]\d*),([1-9]\d*)\)dBm$/.exec(selector);
			if (match) return {kind: 'OIP', product: 'im' + match[1], row: Number(match[2]) - 1, col: Number(match[3]) - 1};
			match = /^OIP2f([12])([1-9])([1-9])dBm$/.exec(selector);
			if (!match) match = /^OIP2f([12])\(([1-9]\d*),([1-9]\d*)\)dBm$/.exec(selector);
			if (match) return {kind: 'OIP', product: 'harm' + match[1], row: Number(match[2]) - 1, col: Number(match[3]) - 1};
			throw new TypeError('nPort.out(): invalid selector "' + selector + '".');
		});
		parsed.forEach(function (selection) {
			if (selection.kind === 'stability' && portCount !== 2) {
				throw new RangeError('K and deltaMag require a two-port network.');
			}
			if (selection.row >= portCount || selection.col >= portCount) {
				throw new RangeError('nPort.out(): selected port is outside the n-port dimensions.');
			}
			if (selection.kind === 'signal' && (!this.signal ||
				!['AM', 'FM', 'PM', 'SSB', 'DSB-SC'].includes(this.signal.mode))) {
				throw new RangeError('Signal tone selectors require an analog signal on the nPort.');
			}
		}, this);
		var output = [['Freq'].concat(headings)];
		for (var frequencyIndex = 0; frequencyIndex < spars.length; frequencyIndex++) {
			var sparsRow = spars[frequencyIndex];
			if (this._displayFrequencies && !this._displayFrequencies.includes(sparsRow[0])) continue;
			var noiseRow = null;
			var noiseResults = {};
			var intermodRows = {};
			var row = [sparsRow[0]];
			for (var selectionIndex = 0; selectionIndex < parsed.length; selectionIndex++) {
				var selection = parsed[selectionIndex];
				if ((selection.kind === 'c' || selection.kind === 'NF' ||
					selection.kind === 'noiseFloor') && noiseRow === null) noiseRow = this.noise[frequencyIndex];
				if (selection.kind === 'stability') {
					row.push(stabilityAt(sparsRow)[selection.format]);
				} else if (selection.kind === 'signal') {
					var voltage = this.signal.rows[frequencyIndex].waves[selection.row]
						.mul(complex(Math.sqrt(this.signal.referenceImpedanceOhms), 0));
					if (selection.format === 'V') row.push(voltage.mag());
					else if (selection.format === 'Deg') row.push(voltage.ang());
					else row.push(10 * Math.log10(voltage.mag() ** 2 /
						(2 * this.signal.referenceImpedanceOhms * 1e-3)));
				} else if (selection.kind === 'NF' || selection.kind === 'noiseFloor') {
					var noiseKey = selection.row + ',' + selection.col;
					if (!noiseResults[noiseKey]) {
						const configuredPair = noise?.inputPort === selection.col + 1 && noise.outputPort === selection.row + 1;
						noiseResults[noiseKey] = noiseAnalysis(sparsRow, noiseRow.C,
							selection.col + 1, selection.row + 1, configuredPair ? noiseOptions : options);
					}
					var noiseResult = noiseResults[noiseKey];
					if (selection.kind === 'noiseFloor') {
						row.push(10 * Math.log10(noiseResult.outputNoiseDensity / 1e-3));
					} else {
						if (!Number.isFinite(noiseResult.factor) || noiseResult.factor <= 0) {
							throw new RangeError('Noise figure requires positive source and output noise.');
						}
						row.push(selection.format === 'dB' ? 10 * Math.log10(noiseResult.factor) : noiseResult.factor);
					}
				} else if (selection.kind === 'IM' || selection.kind === 'OIP') {
					if (!intermodRows[selection.col]) {
						intermodRows[selection.col] = intermodAt(this, sparsRow[0], selection.col,
							{twoTone: options.twoTone || this.global.twoTone});
					}
					row.push(selection.kind === 'IM' ?
						waveDbm(intermodRows[selection.col].waves[selection.product] &&
							intermodRows[selection.col].waves[selection.product][selection.row]) :
						oipDbm(intermodRows[selection.col], selection.product, selection.row));
				} else {
					var value = selection.kind === 's' ?
						sparsRow[1 + selection.row * portCount + selection.col] :
						noiseRow.C[selection.row][selection.col];
					if (selection.format === 'mag') row.push(value.mag());
					else if (selection.format === 'dB') row.push(selection.kind === 's' ?
						value.mag20dB() : 10 * Math.log10(value.mag()));
					else if (selection.format === 'ang') row.push(value.ang());
					else if (selection.format === 'Im') row.push(value.getI());
					else row.push(value.getR());
				}
			}
			output.push(row);
		}
		return outputTable(output, [unitColumn('frequency', 'Hz'), ...parsed.map((selection, index) => rfUnitColumn(selection, selectors[index], headings[index]))], options.units);
	},
	noiseOut : function noiseOut (...noiseArguments) {
		if (noiseArguments.length === 0) throw new TypeError('nPort.noiseOut() requires at least one covariance selector.');
		var noiseRows = this.noise && this.noise.covariance ? this.noise.covariance : this.noise;
		var spars = this.getspars();
		var portCount = Math.sqrt(spars[0].length - 1);
		var output = [noiseArguments.slice()];
		output[0].unshift('Freq');
		var selectors = noiseArguments.map(function (selector) {
			var match = /^c(\d+)(\d+)(Re|Im|mag|dB)?$/i.exec(selector);
			if (!match) throw new TypeError('nPort.noiseOut(): invalid covariance selector "' + selector + '".');
			var row = parseInt(match[1], 10) - 1;
			var col = parseInt(match[2], 10) - 1;
			if (row < 0 || col < 0 || row >= portCount || col >= portCount) throw new RangeError('nPort.noiseOut(): covariance selector "' + selector + '" is outside the n-port dimensions.');
			return {row, col, format: (match[3] || 'Re').toLowerCase()};
		});
		for (var frequencyIndex = 0; frequencyIndex < spars.length; frequencyIndex++) {
			var covariance = noiseRows && noiseRows[frequencyIndex] ? noiseRows[frequencyIndex].C : null;
			var inner = [spars[frequencyIndex][0]];
			selectors.forEach(function (selector) {
				var value = covariance && covariance[selector.row] && covariance[selector.row][selector.col]
					? covariance[selector.row][selector.col]
					: complex(0, 0);
				if (selector.format === 'im') inner.push(value.getI());
				else if (selector.format === 'mag') inner.push(value.mag());
				else if (selector.format === 'db') inner.push(10 * Math.log10(value.mag()));
				else inner.push(value.getR());
			});
			output.push(inner);
		}
		return output;
	},
	outTable : function out (...sparsArguments) {
		var spars = this.getspars();
		var n = Math.sqrt(spars[0].length - 1); 
		var copy = spars.map(function (element) {
			var inner = [element[0]];
			sparsArguments.forEach(function (sparsArgument) {
				var row = parseInt(sparsArgument.match(/\d/g)[0]);
				var col = parseInt(sparsArgument.match(/\d/g)[1]);
				var sparIndex = (row - 1) * n + col;
				var sparsTo = sparsArgument.match(/dB|mag|ang|Re|Im/).toString();
				if(sparsTo === 'mag') {inner.push(element[sparIndex].mag());};
				if(sparsTo === 'dB')  {inner.push(element[sparIndex].mag20dB());};
				if(sparsTo === 'ang') {inner.push(element[sparIndex].ang());};
				if(sparsTo === 'Re')  {inner.push(element[sparIndex].getR());}
				if(sparsTo === 'Im')  {inner.push(element[sparIndex].getI());}
			})  // end of forEach
			return inner;
		}); // end of map
		sparsArguments.unshift('Freq');
		copy.unshift(sparsArguments);
		return copy.map(function(element) {return element;});
	},
};
