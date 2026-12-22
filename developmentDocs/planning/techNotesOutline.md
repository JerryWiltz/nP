# Tech Notes outline
<!-- Modified: 2026-12-15 -->

I would retain the original progression from DC to AC to distributed circuits to active devices. It is an excellent foundation for the Tech Notes.

Each Tech Note should be a self-contained engineering discussion.

## 1. DC and resistors

| Tech Note | Subject |
|---|---|
| 1.1 | S-parameters at DC — already underway |
| 1.2 | The three-resistor 3 dB attenuator — already underway |

## 2. AC and lumped components

| Tech Note | Subject |
|---|---|
| 2.1 | From DC to AC — RMS voltages and power |
| 2.2 | Complex numbers in RF engineering |
| 2.3 | Impedance, admittance and reactance |
| 2.4 | Maximum power transfer and conjugate matching |
| 2.5 | S-parameters of inductors and capacitors |
| 2.6 | S-parameters of ideal transformers |
| 2.7 | S-parameters of multiport junctions |
| 2.8 | Chebyshev low-pass, band-pass, and high-pass filter synthesis (new nP functions needed) |
| 2.9 | Butterworth low-pass, band-pass, and high-pass filter synthesis (new nP functions needed) |

## 3. Transmission lines and microwave circuits

| Tech Note | Subject |
|---|---|
| 3.1 | Transmission-line fundamentals |
| 3.2 | S-parameters of a transmission line |
| 3.3 | Quarter-wave impedance transformers |
| 3.4 | Impedance matching with stubs |
| 3.5 | Wilkinson power dividers |
| 3.6 | Rat-race couplers |
| 3.7 | Branch-line couplers |
| 3.8 | Coupled transmission lines |
| 3.9 | Edge-coupled bandpass filters |
| 3.10 | Microstrip and stripline (new nP functions needed for stripline) |
| 3.11 | Microstrip discontinuities |
| 3.12 | Lange couplers (new microstrip functions needed) |

## 4. Active devices

| Tech Note | Subject |
|---|---|
| 4.1 | Dependent voltage and current sources |
| 4.2 | The bipolar transistor operating point |
| 4.3 | The bipolar transistor small-signal model |
| 4.4 | The Gummel–Poon model |
| 4.5 | The FET operating point |
| 4.6 | The FET small-signal model |
| 4.7 | Three-port to two-port conversion |
| 4.8 | Amplifier gain |
| 4.9 | Amplifier stability |
| 4.10 | Amplifier noise figure |
| 4.11 | Intermodulation and third-order intercept |

## 5. Signals and frequency-domain analysis

| Tech Note | Subject |
|---|---|
| 5.1 | Sampling and quantization |
| 5.2 | Waveform in nPort |
| 5.3 | FFT in nPort |
| 5.4 | mod() in nPort |

## 6. RF measurements and instrumentation

| Tech Note | Subject |
|---|---|
| 6.1 | VNA frequency-domain measurement |
| 6.2 | VNA time-domain reflection |

## Editorial decisions

| Original subject | Recommendation |
|---|---|
| nPort overview | Move to the Guide |
| Individual microstrip discontinuities | Combine into 3.11 |
| General discussion of circuit card assemblies, MICs and MMICs | Defer until there are specific engineering problems to solve |
| JavaScript programming instruction | Leave in the Guide |
| nPort constructor and method descriptions | Leave in the Reference |

## Teaching principle

> Perform the hand calculations in section 1 to understand the theory. Then use nPort to accomplish the same thing for the rest.

I would make that the organizing principle of the entire Tech Notes section.

The **Guide** teaches someone how to use nPort.<br>
The **Reference** documents what nPort does.<br>
The **Tech Notes** explain the RF engineering behind it.
