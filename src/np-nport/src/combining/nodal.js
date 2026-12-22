import {nPort} from '../nPort';
import {outputNoise} from './outputNoise';
import {inverseConnection} from './connectionMatrix';
import {complex} from '../../../np-math/src/complex';
import {connectionModel} from '../intermod';
import {compatibleSignals, signalWithRows, applyInputSignal} from '../signal';
import {nodalConnections} from './nodalConnections';
import {dcConnection} from '../dcModel';
import {rfConnection} from '../operatingPointHandoff';
import {prepareDcBias, retainDcBias} from '../dcBias';
import {analysisRequests, retainNetworkAnalysis} from './networkAnalysis';
import {validateNetworkComponents} from './connectionValidation';

// Modified: 2026-12-20

export function nodal( ... componentConnections) {
	return connectNodal(componentConnections, 'nodal');
}

// These two-ports already reference their internal branch or winding to ground.
const groundedTwoPorts = new Set(['paR', 'paL', 'paC', 'paV', 'paSeRL', 'paSeRC', 'paSeLC', 'paSeRLC',
    'paPaRL', 'paPaRC', 'paPaLC', 'paPaRLC', 'trf']);

function validateGroundConnections(connections) {
    const grounds = new Set();
    for (const [part, node] of connections) {
        if (part._dcModel?.constructorName === 'Ground') grounds.add(node);
    }
    if (!grounds.size) return;
    for (const [part, ...nodes] of connections) {
        const name = part._dcModel?.constructorName;
        if (!groundedTwoPorts.has(name)) continue;
        const port = nodes.findIndex(node => grounds.has(node));
        if (port >= 0) {
            throw new RangeError(`Ground() cannot connect directly to ${name}() terminal ${port + 1} on node ${JSON.stringify(nodes[port])}. Use Short() for an intentional short circuit.`);
        }
    }
}

export function connectNodal(componentConnections, name) {
	var normalized = nodalConnections(componentConnections);
	var requests = analysisRequests(normalized.signalOptions);
	var rows = normalized.connections, parts = rows.slice(0, -1).map(function (row) { return row[0]; });
	validateNetworkComponents(parts, name + '()');
	validateGroundConnections(rows.slice(0, -1));
	var description = dcConnection(name, rows.slice(0, -1).map(function (row) {
		return {part: row[0], nodes: row.slice(1)};
	}), rows.at(-1).slice(1), normalized.groups, parts[0].global);
	var portVoltage = requests.dc === true ? undefined : requests.dc;
	var prepared = prepareDcBias(description, parts, portVoltage);
	if (prepared) normalized.connections = replaceParts(rows, prepared.components);
	var network = nodalNetwork(normalized, description);
	retainDcBias(network, prepared);
	return retainNetworkAnalysis(network, requests, prepared?.state);
}

function replaceParts(rows, components) {
	return rows.map((row, index) => index < components.length ? [components[index], ...row.slice(1)] : row.slice());
}

function rebuildNodal(normalized, description, components) {
	validateNetworkComponents(components, 'nodal()');
	return nodalNetwork({...normalized, connections: replaceParts(normalized.connections, components)}, description);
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

// Shared nodes have already been split into pairs, including external ports.
function connectionPairs(rows) {
	const pending = new Map(), pairs = [];
	let port = 0;
	for (const [, ...nodes] of rows) {
		for (const node of nodes) {
			if (pending.has(node)) {
				const peer = pending.get(node);
				pairs[port] = peer;
				pairs[peer] = port;
				pending.delete(node);
			} else pending.set(node, port);
			port++;
		}
	}
	return pairs;
}

function nodalRf(connections, junctions) {
	const componentConnections = pairRfConnections(connections, junctions);
	const components = componentConnections.slice(0, -1).map(row => row[0]);
	const pairs = connectionPairs(componentConnections);
	const externalPortCount = componentConnections.at(-1).length - 1;
	const interconnectedPortCount = pairs.length - externalPortCount;
	const network = new nPort(), networkSpars = [], networkNoiseCovariance = [];
	// Synthetic junctions are lossless and have neither noise nor input signals.
	const parts = components.slice(0, connections.length - 1);
	let signalTemplate;
	for (const part of parts) signalTemplate = compatibleSignals(signalTemplate, part.signal);
	const networkSignalRows = signalTemplate ? [] : undefined;
	for (const [i, [frequency]] of components[0].spars.entries()) {
		const inverse = inverseConnection(pairs, components.map(part => part.spars[i]), frequency);
		const transfer = inverse.slice(interconnectedPortCount);
		networkSpars.push([frequency, ...transfer.flatMap(row => row.slice(interconnectedPortCount))]);
		networkNoiseCovariance.push({frequency, C: outputNoise(parts, i, transfer)});
		if (networkSignalRows) {
			var componentWaves = Array.from({length: interconnectedPortCount}, function () {
				return complex(0, 0);
			});
			var signalOffset = 0;
			for (var signalChild = 0; signalChild < parts.length; signalChild++) {
				var childPortCount = connections[signalChild].length - 1;
				var childSignal = parts[signalChild].signal;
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
					totalWave = totalWave.add(transfer[externalPort][sourcePort]
						.mul(componentWaves[sourcePort]));
				}
				externalWaves[externalPort] = totalWave;
			}
			networkSignalRows[i] = {frequency: networkSpars[i][0], waves: externalWaves};
		}
	}
	network.setspars(networkSpars);
	network.setglobal(parts[0].global);
	network.noise = networkNoiseCovariance;
	if (networkSignalRows) network.signal = signalWithRows(signalTemplate, networkSignalRows);
	network._displayFrequencies = parts.find(part => part._displayFrequencies)?._displayFrequencies;
	network._intermod = connectionModel(components, pairs);
	return network;
}

function nodalNetwork(normalized, description) {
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
		...(normalized.moves.length ? {moves: normalized.moves} : {}),
		...(normalized.groups.length ? {groups: normalized.groups} : {})
	};
	// Bias changes RF data, while the immutable DC topology stays the same.
	network._dcModel = description;
	var recipe = {connections: componentConnections.map(function (row) { return row.slice(); }),
		junctions: normalized.junctions, groups: normalized.groups, placements: normalized.placements, alignments: normalized.alignments,
		crossovers: normalized.crossovers, moves: normalized.moves};
	network._rfModel = rfConnection(componentConnections.slice(0, m).map(function (entry) { return entry[0]; }),
		rebuildNodal.bind(null, recipe, description));
	return applyInputSignal(network, normalized.signalOptions);
};
