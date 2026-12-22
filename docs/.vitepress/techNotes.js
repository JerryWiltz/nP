// Modified: 2026-12-15
// Each entry gives the source directory, sidebar label and stable URL suffix.
const sections = [
    ['1-dc-and-resistors', '1. DC and resistors', [
        ['1.1-s-parameters-at-dc', '1.1 S-parameters at DC', 'series-resistor'],
        ['1.2-three-resistor-attenuator', '1.2 The three-resistor 3 dB attenuator', 'three-resistor-attenuator'],
    ]],
    ['2-ac-and-lumped-components', '2. AC and lumped components', [
        ['2.1-rms-voltages-and-power', '2.1 From DC to AC — RMS voltages and power', 'rms-voltages-and-power'],
        ['2.2-complex-numbers', '2.2 Complex numbers in RF engineering', 'complex-numbers'],
        ['2.3-impedance-admittance-and-reactance', '2.3 Impedance, admittance and reactance', 'impedance-admittance-and-reactance'],
        ['2.4-maximum-power-transfer', '2.4 Maximum power transfer and conjugate matching', 'maximum-power-transfer'],
        ['2.5-inductors-and-capacitors', '2.5 S-parameters of inductors and capacitors', 's-parameters-for-the-novice'],
        ['2.6-ideal-transformers', '2.6 S-parameters of ideal transformers', 'ideal-transformers'],
        ['2.7-multiport-junctions', '2.7 S-parameters of multiport junctions', 'multiport-junctions'],
        ['2.8-chebyshev-filters', '2.8 Chebyshev low-pass, band-pass, and high-pass filter synthesis', 'chebyshev-filters'],
        ['2.9-butterworth-filters', '2.9 Butterworth low-pass, band-pass, and high-pass filter synthesis', 'butterworth-filters'],
    ]],
    ['3-transmission-lines-and-microwave-circuits', '3. Transmission lines and microwave circuits', [
        ['3.1-transmission-line-fundamentals', '3.1 Transmission-line fundamentals', 'transmission-line-fundamentals'],
        ['3.2-transmission-line-s-parameters', '3.2 S-parameters of a transmission line', 'transmission-line-s-parameters'],
        ['3.3-quarter-wave-transformers', '3.3 Quarter-wave impedance transformers', 'quarter-wave-transformers'],
        ['3.4-stub-matching', '3.4 Impedance matching with stubs', 'stub-matching'],
        ['3.5-wilkinson-power-dividers', '3.5 Wilkinson power dividers', 'wilkinson-power-dividers'],
        ['3.6-rat-race-couplers', '3.6 Rat-race couplers', 'rat-race-couplers'],
        ['3.7-branch-line-couplers', '3.7 Branch-line couplers', 'branch-line-couplers'],
        ['3.8-coupled-transmission-lines', '3.8 Coupled transmission lines', 'coupled-transmission-lines'],
        ['3.9-edge-coupled-bandpass-filters', '3.9 Edge-coupled bandpass filters', 'edge-coupled-bandpass-filters'],
        ['3.10-microstrip-and-stripline', '3.10 Microstrip and stripline', 'microstrip-and-stripline'],
        ['3.11-microstrip-discontinuities', '3.11 Microstrip discontinuities', 'microstrip-discontinuities'],
        ['3.12-lange-couplers', '3.12 Lange couplers', 'lange-couplers'],
    ]],
    ['4-active-devices', '4. Active devices', [
        ['4.1-dependent-sources', '4.1 Dependent voltage and current sources', 'dependent-sources'],
        ['4.2-bjt-operating-point', '4.2 The bipolar transistor operating point', 'bjt-operating-point'],
        ['4.3-bjt-small-signal-model', '4.3 The bipolar transistor small-signal model', 'bjt-small-signal-model'],
        ['4.4-gummel-poon-model', '4.4 The Gummel–Poon model', 'npn-constructor'],
        ['4.5-fet-operating-point', '4.5 The FET operating point', 'fet-operating-point'],
        ['4.6-fet-small-signal-model', '4.6 The FET small-signal model', 'fet-small-signal-model'],
        ['4.7-three-port-to-two-port', '4.7 Three-port to two-port conversion', 'three-port-to-two-port'],
        ['4.8-amplifier-gain', '4.8 Amplifier gain', 'amplifier-gain'],
        ['4.9-amplifier-stability', '4.9 Amplifier stability', 'amplifier-stability'],
        ['4.10-amplifier-noise-figure', '4.10 Amplifier noise figure', 'amplifier-noise-figure'],
        ['4.11-intermodulation', '4.11 Intermodulation and third-order intercept', 'intermodulation'],
    ]],
    ['5-signals-and-frequency-domain-analysis', '5. Signals and frequency-domain analysis', [
        ['5.1-sampling-and-quantization', '5.1 Sampling and quantization', 'sampling-and-quantization'],
        ['5.2-waveform', '5.2 Waveform in nPort', 'waveform-in-nport'],
        ['5.3-fft', '5.3 FFT in nPort', 'fft-in-nport'],
        ['5.4-modulation', '5.4 mod() in nPort', 'mod-in-nport'],
    ]],
    ['6-rf-measurements-and-instrumentation', '6. RF measurements and instrumentation', [
        ['6.1-vna-frequency-domain', '6.1 VNA frequency-domain measurement', 'vna-frequency-domain-measurement'],
        ['6.2-vna-time-domain', '6.2 VNA time-domain reflection', 'vna-time-domain-reflection'],
    ]],
]

export const techNoteRewrites = Object.fromEntries(sections.flatMap(([folder, , notes]) =>
    notes.map(([directory, , slug]) => [
        `tech-notes/${folder}/${directory}/index.md`, `tech-notes-${slug}.md`
    ])
))

export const techNoteSidebar = [
    { text: 'Introduction', link: '/tech-notes' },
    ...sections.map(([, text, notes], index) => ({
        text,
        collapsed: index !== 0,
        items: notes.map(([, label, slug]) => ({ text: label, link: '/tech-notes-' + slug }))
    }))
]
