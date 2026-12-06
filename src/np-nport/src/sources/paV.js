// Modified: 2026-12-04
import {createVoltageSource} from './V';

// The DC source runs from the common through node to ground.
export function paV(voltage = 1, options) {
    return createVoltageSource('paV', voltage, options, true);
}
