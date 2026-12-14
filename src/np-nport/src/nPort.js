import {complex} from '../../np-math/src/complex';
import {passiveNoiseCovariance} from './passiveNoise';
import {noiseAnalysis} from './noiseFigure';
import {connectionModel, intermodAt, waveDbm, oipDbm} from './intermod';
import {validateSignal, compatibleSignals, signalWithRows} from './signal';
import {stabilityAt, stabilityRows} from './stability';
import {outputNoise} from './combining/outputNoise';
import {cascadeDcModel} from './dcModel';
import {retainNetworkAnalysis} from './combining/networkAnalysis';
import {rfConnection, withOperatingPoints} from './operatingPointHandoff';
import {prepareDcBias, retainDcBias} from './dcBias';
import {validateNetworkComponents, validateNoiseRows} from './combining/connectionValidation';
import {outputTable, unitColumn} from '../../np-global/src/outputUnits';
import {isDcSelector} from './dcOutput';
import {isDetectionSelector} from './rectification';

// Modified: 2026-12-13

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
	validateNoiseRows(rows, spars);
	if (!Object.prototype.hasOwnProperty.call(rows, 'covariance')) {
		Object.defineProperty(rows, 'covariance', {value: rows});
	}
	return rows;
};

// Direct two-port equations. The same transfer rows propagate terminal
// noise and attached signals, in left-then-right terminal order.
function cascadeRf(description, components) {
	const [left, right] = components;
	const one = complex(1, 0), zero = complex(0, 0);
	const spars = [], noise = [], signalRows = [];
	const template = compatibleSignals(left.signal, right.signal);
	for (const [index, [frequency, a11, a12, a21, a22]] of left.spars.entries()) {
		const [, b11, b12, b21, b22] = right.spars[index];
		const denominator = one.sub(a22.mul(b11));
		if (denominator.x === 0 && denominator.y === 0) {
			throw new RangeError('Singular cascade at ' + frequency + ' Hz: 1 - S22(A) * S11(B) is zero.');
		}
		const transfer = [
			[one, a12.mul(b11).div(denominator), a12.div(denominator), zero],
			[zero, b21.div(denominator), b21.mul(a22).div(denominator), one]
		];
		const row = [a11.add(transfer[0][1].mul(a21)), transfer[0][2].mul(b12),
			transfer[1][1].mul(a21), b22.add(transfer[1][2].mul(b12))];
		if (row.some(value => !Number.isFinite(value.x) || !Number.isFinite(value.y))) {
			throw new RangeError('Nonfinite cascade S-parameters at ' + frequency + ' Hz.');
		}
		spars.push([frequency, ...row]);
		noise.push({frequency, C: outputNoise(components, index, transfer)});
		if (template) {
			const input = components.flatMap(part => part.signal?.rows[index].waves ?? [zero, zero]);
			const waves = transfer.map(weights => weights.reduce((sum, weight, port) =>
				sum.add(weight.mul(input[port])), zero));
			signalRows.push({frequency, waves});
		}
	}
	const network = new nPort();
	network.setspars(spars);
	network.setglobal(left.global);
	network.noise = noise;
	if (template) network.signal = signalWithRows(template, signalRows);
	network._displayFrequencies = left._displayFrequencies || right._displayFrequencies;
	network._intermod = connectionModel(components, [4, 2, 1, 5, 0, 3]);
	network._schematic = {kind: 'cascade', left: left._schematic, right: right._schematic};
	network._dcModel = description;
	network._rfModel = rfConnection(components, cascadeRf.bind(null, description));
	return network;
}

// Preserve the existing left-associated placement paths. Solve bias only on
// the complete circuit, before any intermediate RF products are evaluated.
export function cascadeStages(parts, portVoltage) {
	const models = [parts[0]];
	for (const part of parts.slice(1)) models.push(cascadeDcModel(models.at(-1), part, parts[0].global));
	const prepared = prepareDcBias(models.at(-1), parts, portVoltage);
	const stages = prepared?.components ?? parts;
	const network = stages.reduce((left, right, index) => cascadeRf(models[index], [left, right]));
	return {network: retainDcBias(network, prepared), state: prepared?.state};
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
		if (this.spars[0].length !== 5 || n2.spars[0].length !== 5) {
			throw new RangeError('cas() needs two two-port stages. Use cascade() for a final one-port termination.');
		}
		const {network, state} = cascadeStages([this, n2]);
		return retainNetworkAnalysis(network, {}, state);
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
