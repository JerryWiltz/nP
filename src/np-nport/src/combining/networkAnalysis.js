// Modified: 2026-12-13
import {detect} from '../rectification';
import {dcOperatingState, solveDC} from '../dcSolver';
import {outputTable, outputUnitInfo} from '../../../np-global/src/outputUnits';

const names = ['dc', 'noise', 'intermodulation', 'detection'];
const intermodProducts = ['IM2sum', 'IM2diff', 'IM3lower', 'IM3upper', 'H2f1', 'H2f2',
    'OIP2sum', 'OIP2diff', 'OIP3lower', 'OIP3upper', 'OIP2f1', 'OIP2f2'];

function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function analysisRequests(options) {
    if (options !== undefined) {
        if (!isRecord(options)) throw new TypeError('Network options must be an object.');
        for (const key of Object.keys(options)) {
            if (!['analysis', 'signal', 'inputPort'].includes(key)) throw new TypeError('Unknown network option: ' + key + '.');
        }
    }
    const requests = options?.analysis;
    if (requests === undefined) return {};
    if (!isRecord(requests)) throw new TypeError('analysis must be an object.');
    for (const [name, request] of Object.entries(requests)) {
        if (!names.includes(name)) throw new TypeError('Unknown network analysis: ' + name + '.');
        if (name === 'detection' ? !isRecord(request) : request !== true && !isRecord(request)) {
            throw new TypeError('Invalid request for analysis.' + name + '.');
        }
        if (name === 'dc' && request !== true) {
            for (const key of Object.keys(request)) {
                if (key !== 'port' && key !== 'voltage') throw new TypeError('Unknown analysis.dc option: ' + key + '.');
            }
            if (!Number.isInteger(request.port) || request.port < 1 || !Number.isFinite(request.voltage)) {
                throw new RangeError('analysis.dc needs a positive integer port number and a finite voltage in volts.');
            }
        }
    }
    return requests;
}

function portSelection(request, name, ports) {
    const settings = request === true ? {} : request;
    const allowed = name === 'noise' ? ['inputPort', 'outputPort', 'source', 'terminations', 'referenceTemperature'] :
        ['inputPort', 'outputPort', 'products'];
    for (const key of Object.keys(settings)) {
        if (!allowed.includes(key)) throw new TypeError('Unknown analysis.' + name + ' option: ' + key + '.');
    }
    const {inputPort = 1, outputPort = 2, products, ...options} = settings;
    if ([inputPort, outputPort].some(port => !Number.isInteger(port) || port < 1 || port > ports)) {
        throw new RangeError('analysis.' + name + ' needs valid inputPort and outputPort numbers (default 1 to 2).');
    }
    return {inputPort, outputPort, pair: inputPort < 10 && outputPort < 10 ? String(outputPort) + inputPort :
        '(' + outputPort + ',' + inputPort + ')', products, options};
}

function networkNoise(network, request, ports) {
    const {inputPort, outputPort, pair, options} = portSelection(request, 'noise', ports);
    const table = network.out('NF' + pair + 'dB', 'noiseFloor' + pair + 'dBmHz', options);
    const {columns} = outputUnitInfo(table);
    const figureTable = outputTable(table.map(row => [row[0], row[1]]), [columns[0], columns[1]]);
    const floorTable = outputTable(table.map(row => [row[0], row[2]]), [columns[0], columns[2]]);
    return {inputPort, outputPort, options, covariance: network.noise, table, figureTable, floorTable};
}

function networkIntermodulation(network, request, ports) {
    const {inputPort, outputPort, pair, products = intermodProducts} =
        portSelection(request, 'intermodulation', ports);
    if (!Array.isArray(products) || !products.length ||
        Array.from(products).some(product => !intermodProducts.includes(product))) {
        throw new RangeError('analysis.intermodulation.products must be a nonempty list of supported product names.');
    }
    const selectors = products.map(product => product + pair + 'dBm');
    const table = network.out(...selectors);
    return {inputPort, outputPort, products: products.slice(), table};
}

export function retainNetworkAnalysis(network, requests, preparedState) {
    if (network.spars[0].length === 1 && (requests.noise || requests.intermodulation || requests.detection)) {
        throw new RangeError('Noise, intermodulation and detection require external ports.');
    }
    // A single-stage copy retains its port excitation. A new explicit drive
    // replaces it and must also be used for the detector's RF-off baseline.
    const drive = requests.dc === true ? undefined : requests.dc;
    const portVoltage = drive ?? network._dcDrive;
    let state = preparedState;
    if (drive) {
        state ??= dcOperatingState(network, drive);
        const point = state.operatingPoint;
        if (!preparedState && point.operatingPoints?.length) {
            network = network._withOperatingPoints(point.operatingPoints);
        }
        network._dcDrive = Object.freeze({...drive});
        network.operatingPoint = point;
    }
    const rows = network.spars;
    const ports = Math.sqrt(rows[0].length - 1);
    const analysis = {sParameters: {frequencyHz: rows.map(row => row[0]), ports, rows}};
    network.analysis = analysis;
    if (requests.noise) analysis.noise = networkNoise(network, requests.noise, ports);
    if (requests.intermodulation) analysis.intermodulation =
        networkIntermodulation(network, requests.intermodulation, ports);
    if (requests.detection) analysis.detection = detect(network, requests.detection, portVoltage, state);
    if (requests.dc) analysis.dc = analysis.detection?.operatingPoint ?? analysis.detection?.results[0].operatingPoint ??
        network.operatingPoint ?? solveDC(network, portVoltage);
    return network;
}
