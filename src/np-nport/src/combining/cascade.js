// Modified: 2026-12-13
import {applyInputSignal, copySignalData} from '../signal';
import {cascadeStages} from '../nPort';
import {connectNodal} from './nodal';
import {analysisRequests, retainNetworkAnalysis} from './networkAnalysis';
import {validateNetworkComponents} from './connectionValidation';

// Preserve the prototype, immutable DC snapshot and placement recipes. Copy
// mutable numerical data without losing the complex arithmetic methods.
function copyStage(part) {
	const result = Object.create(Object.getPrototypeOf(part), Object.getOwnPropertyDescriptors(part));
	result.spars = copySignalData(part.spars);
	result.global = copySignalData(part.global);
	if (part._noise !== undefined) result.noise = copySignalData(part.noise);
	if (part.signal) result.signal = copySignalData(part.signal);
	if (part._rfInputSignals) result._rfInputSignals = copySignalData(part._rfInputSignals);
	if (part._displayFrequencies) result._displayFrequencies = part._displayFrequencies.slice();
	return result;
}

export function cascade(...nPorts) {
	const signalOptions = nPorts.length && !nPorts.at(-1)?.getspars ? nPorts.pop() : undefined;
	if (nPorts.length === 0) throw new TypeError('cascade() requires at least one nPort.');
	if (nPorts.length > 1) {
		const terminated = nPorts.at(-1)?.spars?.[0]?.length === 2;
		if (nPorts.some((part, index) => part?.spars?.[0]?.length !==
			(terminated && index === nPorts.length - 1 ? 2 : 5))) {
			throw new RangeError('cascade() needs two-port stages with at most one one-port termination at the end.');
		}
		if (terminated) {
			const rows = nPorts.map((part, index) => index === nPorts.length - 1 ?
				[part, index + 1] : [part, index + 1, index + 2]);
			const network = connectNodal([...rows, ['out', 1], signalOptions], 'cascade');
			const tree = nPorts.map(part => part._schematic).reduce((left, right) => ({kind: 'cascade', left, right}));
			network._schematic = {...tree, stageCount: nPorts.length, portCount: 1};
			return network;
		}
	}
	const requests = analysisRequests(signalOptions);
	validateNetworkComponents(nPorts, 'cascade()');
	const drive = requests.dc === true ? undefined : requests.dc;
	const {network, state} = nPorts.length === 1 ? {network: copyStage(nPorts[0])} : cascadeStages(nPorts, drive);
	if (nPorts.length > 1) network._schematic.stageCount = nPorts.length;
	applyInputSignal(network, signalOptions);
	return retainNetworkAnalysis(network, requests, state);
}
