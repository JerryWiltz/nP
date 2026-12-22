// Modified: 2026-12-19
import {connectionDcModel} from '../dcModel';
import {complex} from '../../../np-math/src/complex';
import {schematicPart} from '../schematicPart';
import {nPort} from '../nPort'
import {global}  from '../../../np-global/src/global';
import {analysisFrequencies} from '../analysisFrequencies';
import {validatedComponentSettings, checkedSpars} from '../numericValidation';

export function groundedOnePort(name, options) {
    const settings = validatedComponentSettings(global, options, name);
    const part = new nPort();
    const rows = analysisFrequencies(settings).map(frequency => [frequency, complex(-1, 0)]);
    part.setspars(checkedSpars(name, rows));
    part.setglobal(settings);
    part._schematic = schematicPart(name);
    part._dcModel = connectionDcModel(name, 1, [[1, 'g']], [], {}, settings);
    return part;
}

export function Short(options = {}) {
    return groundedOnePort('Short', options);
}
