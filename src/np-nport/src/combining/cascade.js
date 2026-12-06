// Modified: 2026-12-04
import {applyInputSignal} from '../signal';
import {rebuildCascade} from '../nPort';
import {connectNodal} from './nodal';
import {analysisRequests, retainNetworkAnalysis} from './networkAnalysis';
import {validateNetworkComponents} from './connectionValidation';

export function cascade(...nPorts) {
	var signalOptions = nPorts.length && !nPorts[nPorts.length - 1]?.getspars ? nPorts.pop() : undefined;
	if (nPorts.length === 0) throw new TypeError('cascade() requires at least one nPort.');
	var requests = analysisRequests(signalOptions);
	validateNetworkComponents(nPorts, 'cascade()');
	if (nPorts.length > 1) {
		const terminated = nPorts.at(-1).getspars()[0].length === 2;
		if (nPorts.some((part, index) => part.getspars()[0].length !==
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
	var combined = nPorts[0];
	var hasPortVoltage = requests.dc && requests.dc !== true;
	for (var i = 1; i < nPorts.length; i++) {
		// A requested port drive applies to the completed cascade.
		combined = hasPortVoltage ? rebuildCascade([combined, nPorts[i]]) : combined.cas(nPorts[i]);
	}
	// A one-stage cascade still returns its own analysis and signal state.
	if (nPorts.length === 1) {
		combined = Object.create(Object.getPrototypeOf(combined), Object.getOwnPropertyDescriptors(combined));
	} else if (combined._schematic?.kind === 'cascade') {
		// The left fold builds intermediate pairs that were never supplied as stages.
		combined._schematic = {...combined._schematic, stageCount: nPorts.length};
	}
	applyInputSignal(combined, signalOptions);
	return retainNetworkAnalysis(combined, requests);
}
