import {nPort} from '../nPort';
import {matrix} from '../../../np-math/src/matrix';
import {dim} from '../../../np-math/src/matrix';
import {dup} from '../../../np-math/src/matrix';
import {complex} from '../../../np-math/src/complex';
import {connectionModel} from '../intermod';
import {compatibleSignals, signalWithRows, applyInputSignal} from '../signal';
import {nodalConnections} from './nodalConnections';
import {dcConnection} from '../dcModel';
import {rfConnection} from '../operatingPointHandoff';
import {prepareDcBias, retainDcBias} from '../dcBias';
import {analysisRequests, retainNetworkAnalysis} from './networkAnalysis';
import {validateNetworkComponents} from './connectionValidation';

// Modified: 2026-12-10
var conjugate = function (value) { return complex(value.getR(), -value.getI()); };


export function nodal( ... componentConnections) {
	return connectNodal(componentConnections, 'nodal');
}

export function connectNodal(componentConnections, name) {
	var normalized = nodalConnections(componentConnections);
	var requests = analysisRequests(normalized.signalOptions);
	var rows = normalized.connections, parts = rows.slice(0, -1).map(function (row) { return row[0]; });
	validateNetworkComponents(parts, name + '()');
	var description = dcConnection(name, rows.slice(0, -1).map(function (row) {
		return {part: row[0], nodes: row.slice(1)};
	}), rows.at(-1).slice(1), normalized.groups, parts[0].global);
	var portVoltage = requests.dc === true ? undefined : requests.dc;
	var prepared = prepareDcBias(description, parts, portVoltage);
	if (prepared) normalized.connections = rows.map(function (row, index) {
		return index < parts.length ? [prepared.components[index], ...row.slice(1)] : row.slice();
	});
	var network = nodalNetwork(normalized);
	network._dcModel = description;
	retainDcBias(network, prepared);
	return retainNetworkAnalysis(network, requests, prepared?.operatingPoint);
}

function rebuildNodal(normalized, components) {
	validateNetworkComponents(components, 'nodal()');
	var connections = normalized.connections.map(function (row, index) {
		return index < components.length ? [components[index], ...row.slice(1)] : row.slice();
	});
	return nodalNetwork({...normalized, connections, signalOptions: undefined});
}

function idealJunction(size, reference) {
	const transmission = complex(2 / size, 0);
	const reflection = complex(2 / size - 1, 0);
	const entries = Array.from({length: size * size}, (_, index) =>
		index % (size + 1) === 0 ? reflection : transmission);
	const junction = new nPort();
	junction.setspars(reference.spars.map(([frequency]) => [frequency, ...entries]));
	junction.setglobal(reference.global);
	return junction;
}

function pairRfConnections(connections, junctions) {
	if (!junctions.size) return connections;
	// Gupta's matrix needs pairwise legs. Keep synthetic ports after the real
	// components so their DC and nonlinear placement indices still agree.
	const legs = new Map(Array.from(junctions.keys(), node => [node, []]));
	const paired = connections.map(([part, ...nodes]) => [part, ...nodes.map(node => {
		const branches = legs.get(node);
		if (!branches) return node;
		const leg = Symbol();
		branches.push(leg);
		return leg;
	})]);
	const output = paired.pop();
	const reference = connections[0][0];
	for (const [node, size] of junctions) paired.push([idealJunction(size, reference), ...legs.get(node)]);
	paired.push(output);
	return paired;
}

function nodalRf(connections, junctions) {
	var componentConnections = pairRfConnections(connections, junctions);
	var i = 0, j, k, row = 0, col = 0, offset = 0, base = 0;
	var networkSpars = componentConnections[0][0].spars.map(function (row) {
		return [row[0]];
	});
	var numOfFreqs = componentConnections[0][0].spars.length; // determine the number of frequency points
	var networkEntryCount = componentConnections.length;
	var m = networkEntryCount - 1; // Gupta's m: number of multiport components
	var totalPortCount = function (connections) { // total component and external ports
		var size = 0;
		for (i = 0; i < networkEntryCount; i++) {
			size += connections[i].length - 1;
		}
		return size;
	}(componentConnections);
	var externalPortCount = componentConnections[networkEntryCount - 1].length - 1;
	var interconnectedPortCount = totalPortCount - externalPortCount;
	const GammaArray = function () {
		var connectionArray = dim(totalPortCount, totalPortCount, complex(0,0));
		var expanded = dim(totalPortCount, 3, 0);
		for (row = 0; row < totalPortCount; row++) {// put the b indices in the first column
			expanded[row][0] = row + 1;
		};	
		for(i = 0, offset = 0; i < networkEntryCount; i++) {// put node labels in the second column
			for( col = 0; col < componentConnections[i].length -1; col++) {
				expanded[offset][1] = componentConnections[i][col + 1];
				offset++;
			};
		};
		for (i = 0; i < totalPortCount; i++) {
			for (row = 0; row < totalPortCount; row++) { // put the connected a index in the third column
				if ( !(i === row) && (expanded[i][1] === expanded[row][1])   ) { //pivot row is not counted
					expanded[row][2] = expanded[i][0];
				};
			};
		};
		for (row = 0; row < totalPortCount; row++) { // put 1s for the interconnections
			connectionArray[row][expanded[row][2]-1] = complex(1,0);
		};	
		return connectionArray;
	}();
	var network = new nPort();
	var networkNoiseCovariance = [];
	var signalTemplate;
	for (var signalComponent = 0; signalComponent < m; signalComponent++) {
		signalTemplate = compatibleSignals(signalTemplate, componentConnections[signalComponent][0].signal);
	}
	var networkSignalRows = signalTemplate ? [] : undefined;
	for ( i = 0; i < numOfFreqs; i++) { // i is number of frequencies
		offset = 0;
		var WMatrix = matrix(dup(GammaArray));
		for ( j = 0; j < m; j++) { // insert each component's negative S-matrix into W
			for ( k = 0; k < (componentConnections[j].length - 1)**2; k++){
				base = componentConnections[j].length - 1;
				WMatrix.m[offset + Math.floor(k/base)][offset + k % base] = componentConnections[j][0].spars[i][1 + k].neg();
			}
			offset += base;
		};
		var Winverse = WMatrix.invertCplx();
		for ( j = 0; j < externalPortCount; j++) {
			for ( k = 0; k < externalPortCount; k++) {
				networkSpars[i].push(Winverse.m[interconnectedPortCount +j][interconnectedPortCount + k]);
			};
		};

		// Each component noise-wave entry is a source column in the same
		// linear system.  Keep this propagation internal to nodal().
		var Cnoise = dim(interconnectedPortCount, interconnectedPortCount, complex(0, 0));
		var covarianceOffset = 0;
		for (var component = 0; component < m; component++) {
			var componentPortCount = componentConnections[component].length - 1;
			var componentNoise = componentConnections[component][0].noise;
			if (componentNoise && componentNoise[i] && componentNoise[i].C) {
				for (var covarianceRow = 0; covarianceRow < componentPortCount; covarianceRow++) {
					for (var covarianceCol = 0; covarianceCol < componentPortCount; covarianceCol++) {
						Cnoise[covarianceOffset + covarianceRow][covarianceOffset + covarianceCol] = componentNoise[i].C[covarianceRow][covarianceCol];
					}
				}
			}
			covarianceOffset += componentPortCount;
		}
		var Cout = [];
		for (j = 0; j < externalPortCount; j++) {
			Cout[j] = [];
			for (k = 0; k < externalPortCount; k++) {
				var sum = complex(0, 0);
				for (var sourceRow = 0; sourceRow < interconnectedPortCount; sourceRow++) {
					for (var sourceCol = 0; sourceCol < interconnectedPortCount; sourceCol++) {
						var transfer = Winverse.m[interconnectedPortCount +j][sourceRow];
						var transferConjugate = conjugate(Winverse.m[interconnectedPortCount +k][sourceCol]);
						sum = sum.add(transfer.mul(Cnoise[sourceRow][sourceCol]).mul(transferConjugate));
					}
				}
				Cout[j][k] = sum;
			};
		};
		networkNoiseCovariance[i] = {frequency: networkSpars[i][0], C: Cout};
		if (networkSignalRows) {
			var componentWaves = Array.from({length: interconnectedPortCount}, function () {
				return complex(0, 0);
			});
			var signalOffset = 0;
			for (var signalChild = 0; signalChild < m; signalChild++) {
				var childPortCount = componentConnections[signalChild].length - 1;
				var childSignal = componentConnections[signalChild][0].signal;
				if (childSignal) {
					for (var childPort = 0; childPort < childPortCount; childPort++) {
						componentWaves[signalOffset + childPort] = childSignal.rows[i].waves[childPort];
					}
				}
				signalOffset += childPortCount;
			}
			var externalWaves = [];
			for (var externalPort = 0; externalPort < externalPortCount; externalPort++) {
				var totalWave = complex(0, 0);
				for (var sourcePort = 0; sourcePort < interconnectedPortCount; sourcePort++) {
					totalWave = totalWave.add(Winverse.m[interconnectedPortCount + externalPort][sourcePort]
						.mul(componentWaves[sourcePort]));
				}
				externalWaves[externalPort] = totalWave;
			}
			networkSignalRows[i] = {frequency: networkSpars[i][0], waves: externalWaves};
		}

	};
	network.setspars(networkSpars);
	network.setglobal(componentConnections[0][0].global); // use the first component for global data
	network.noise = networkNoiseCovariance;
	if (networkSignalRows) network.signal = signalWithRows(signalTemplate, networkSignalRows);
	var displayComponent = componentConnections.slice(0, m).find(function (entry) {
		return entry[0]._displayFrequencies;
	});
	network._displayFrequencies = displayComponent && displayComponent[0]._displayFrequencies;
	network._intermod = connectionModel(
		componentConnections.slice(0, m).map(function (entry) { return entry[0]; }),
		GammaArray.map(function (connectionRow) {
			return connectionRow.findIndex(function (value) { return value.getR() === 1; });
		})
	);
	return network;
}

function nodalNetwork(normalized) {
	var componentConnections = normalized.connections;
	var m = componentConnections.length - 1;
	var externalNodes = componentConnections[m].slice(1);
	var first = componentConnections[0][0];
	// A closed circuit has no RF waves to solve. Keep its frequency rows and
	// electrical topology even when the enclosed RF system would be singular.
	var network = externalNodes.length ? nodalRf(componentConnections, normalized.junctions) : new nPort();
	if (!externalNodes.length) {
		network.setspars(first.spars.map(row => [row[0]]));
		network.setglobal(first.global);
	}
	network._schematic = {
		kind: 'nodal',
		components: componentConnections.slice(0, m).map(function (entry, index) {
			var {name, ...drawing} = normalized.placements[index];
			return {part: entry[0]._schematic, nodes: entry.slice(1),
				...(name === undefined ? {} : {designator: name}), ...drawing};
		}),
		externalNodes,
		...(normalized.alignments.length ? {alignments: normalized.alignments} : {}),
		...(normalized.crossovers.length ? {crossovers: normalized.crossovers} : {}),
		...(normalized.groups.length ? {groups: normalized.groups} : {})
	};
	network._dcModel = dcConnection('nodal', componentConnections.slice(0, m).map(function (entry) {
		return {part: entry[0], nodes: entry.slice(1)};
	}), externalNodes, normalized.groups, network.global);
	var recipe = {connections: componentConnections.map(function (row) { return row.slice(); }),
		junctions: normalized.junctions, groups: normalized.groups, placements: normalized.placements, alignments: normalized.alignments,
		crossovers: normalized.crossovers};
	network._rfModel = rfConnection(componentConnections.slice(0, m).map(function (entry) { return entry[0]; }),
		rebuildNodal.bind(null, recipe));
	return applyInputSignal(network, normalized.signalOptions);
};
