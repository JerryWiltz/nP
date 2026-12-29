# nPort outstanding work
<!-- Modified: 2026-12-29 -->

## Decisions

- [ ] Choose a breaking release for removing `diode1N4148()`.
- [ ] Decide whether explicit relative `.js` imports justify a repository-wide conversion. If adopted, check whether the extensionless loader can be removed.
- [ ] Decide whether to extend detection beyond small-signal operation and which high-power measurements would validate it.

## Unresolved issues

- [ ] Resolve the three legacy diode clamp derivative failures or retire their audit case when the constructor is removed. Keep the failure evidence.
- [ ] Resolve the ATF-35143 conductance and gate-capacitance discrepancies against manufacturer MDS results or an independently validated record before changing the equations.
- [ ] Resolve the avalanche noise fit discrepancy. Obtain hot/cold spectra and impedance at a common reference plane, transition data, I–V curves and bias and temperature ranges. Separate excess current spectral density from total noise before claiming calibrated ENR.

## Semiconductor models and analysis

- [ ] Migrate legacy diode examples to `D()`. Compare bias options, numerical results and metadata. Preserve example filenames, REPL identifiers and plugin destinations. Document the breaking migration before removing the export, constructor, dedicated RF/DC adapters, metadata and legacy tests. Retain shared helpers.
- [ ] Validate HBT records and assess whether VBIC or HICUM is needed.
- [ ] Extend characterized JFET records for both polarities and validate depletion-mode MOSFET records.
- [ ] Obtain commercial MESFET fits, bond-wire and package parasitics and measured microwave noise.
- [ ] Investigate separate HEMT source leads, temperature, trapping, dispersion and self-heating. Assess TOM, Angelov and ASM for GaAs and GaN.
- [ ] Authenticate additional Zener records and characterize varactor charge, package, noise and temperature effects.
- [ ] Calibrate PIN records against independent SPICE results and measured noise and intermodulation. Evaluate unequal junctions, moving depletion boundaries, switching transients and harmonic balance.
- [ ] Quantify cross-device quadratic remixing separately from direct cubic distortion.
- [ ] Extend avalanche diode bias handoff and nonlinear predictions after calibration.

## Numerical sources

- [ ] Implement `I()` with Iout = I (amperes for I).
- [ ] Implement `VCCS()` with Iout = gm Vin (siemens).
- [ ] Implement `VCVS()` with Vout = μ Vin (dimensionless).
- [ ] Implement `CCCS()` with Iout = β Iin (dimensionless).
- [ ] Implement `CCVS()` with Vout = rm Iin (ohms).

- [ ] Define terminal order, voltage polarity, current arrows, sensing impedance, DC stamps, incremental RF behavior and noise for each symbol. Check signs by reversing the control and output separately.
- [ ] Solve a minimal VCCS internally with node voltages and branch currents. Add parasitic R, L and C. Keep gate, drain and source floating. Convert external terminal behavior to S-parameters and compare low- and high-frequency limits with hand calculations.
- [ ] Compare direct solutions with interconnected devices in `nodal()` and terminated stages in `cascade()`. Keep device equations local. Consider generalized modified nodal analysis for network-level controls only if terminal models cannot express the required sensing.
- [ ] Treat an ideal controlled source as noiseless unless a noise model is supplied. Propagate internal physical noise sources or specify external covariance. Passive thermal fallback applies to passive elements. Active gain and one noise figure cannot determine covariance. Check Fmin, Rn and optimum reflection coefficient together, including reference impedance.

## Schematic coverage

- [ ] Verify feedback wiring between two terminals of the same component and disambiguation of repeated crossings.
- [ ] Add common-base, common-gate, follower, fixed-bias and independent-body examples.
- [ ] Draw a current mirror with reference feedback and a differential pair with a shared tail.
- [ ] Add a cascode with separate bias branches and a complementary push-pull stage.
- [ ] Cover bridge rectifiers, balanced diode rings, balanced amplifiers, filter banks, diplexers and triplexers.

## Unwritten Tech Notes

### Transmission lines and microwave circuits

- [ ] 3.1 Transmission-line fundamentals
- [ ] 3.2 S-parameters of a transmission line
- [ ] 3.3 Quarter-wave impedance transformers
- [ ] 3.4 Impedance matching with stubs
- [ ] 3.5 Wilkinson power dividers
- [ ] 3.6 Rat-race couplers
- [ ] 3.7 Branch-line couplers
- [ ] 3.8 Coupled transmission lines
- [ ] 3.9 Edge-coupled bandpass filters
- [ ] 3.10 Microstrip and stripline
- [ ] 3.11 Microstrip discontinuities
- [ ] 3.12 Lange couplers

### Active devices

- [ ] 4.1 Dependent voltage and current sources
- [ ] 4.2 The bipolar transistor operating point
- [ ] 4.3 The bipolar transistor small-signal model
- [ ] 4.5 The FET operating point
- [ ] 4.6 The FET small-signal model
- [ ] 4.7 Three-port to two-port conversion
- [ ] 4.8 Amplifier gain
- [ ] 4.9 Amplifier stability
- [ ] 4.10 Amplifier noise figure
- [ ] 4.11 Intermodulation and third-order intercept

## Publication

- [ ] Publish the Agentic nPort Chebyshev demonstration with the next approved documentation deployment.

## Deferred features

- [ ] Revisit named bends and simulation from drawing objects if requested.
- [ ] Revisit circuit assemblies, MICs and MMICs when there is a specific engineering problem to solve.

### Obsidian upgrade

- [ ] Review worker messages, types and tests for the current graph result. Replace obsolete schematicTopology expectations with schematicGraph where appropriate. Check rendered notes, saved SVG and external example links.
- [ ] Synchronize the canonical guide, run `npm run agent:sync` and `npm run agent:check` in the plugin project, build and verify the embedded guide and bundle. Protect local edits. Release separately.

### Offline JavaScript model for writing nPort files

- [ ] Choose a training corpus once the Reference and runnable examples are ready.
- [ ] Freeze a matching Reference and nP.js version. Include analysis options, port limits and output selectors for both network builders. Pair each reviewed plain-English request with its complete HTML, removing the request comment from the answer.
- [ ] Exclude generated indexes, symbol galleries, archives, debugging fixtures and unreviewed examples. Keep duplicates and related variants together. Hold out entire circuit families for evaluation.
- [ ] Recheck available CPU, memory and Node version on the Acer Chromebook Plus 515. Count training tokens with the selected tokenizer.
- [ ] Stage dependencies, trainer, tokenizer and data locally. Disconnect before training. Benchmark a small JavaScript proof of concept such as tinygpt at roughly 214,000 parameters or a configurable TensorFlow.js trainer. Verify checkpoint, resume and local generation.
- [ ] Measure speed, memory and held-out accuracy before considering 20–50 million parameters. Eight-bit weights alone would occupy roughly 20–50 MB. Run generated files and verify values, units, connections, analysis results and drawings.
