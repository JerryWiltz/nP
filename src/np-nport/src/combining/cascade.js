// Modified: 2026-12-03
import {applyInputSignal} from '../signal';
import {analysisRequests, retainNetworkAnalysis} from './networkAnalysis';
import {validateNetworkComponents} from './connectionValidation';

export function cascade(...nPorts) {
	var signalOptions = nPorts.length && !nPorts[nPorts.length - 1]?.getspars ? nPorts.pop() : undefined;
	if (nPorts.length === 0) throw new TypeError('cascade() requires at least one nPort.');
	var requests = analysisRequests(signalOptions);
	validateNetworkComponents(nPorts, 'cascade()');
	var combined = nPorts[0];
	for (var i = 1; i < nPorts.length; i++) {
		// cas() combines S-parameters and noise, and keeps both nonlinear stages.
		combined = combined.cas(nPorts[i]);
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
