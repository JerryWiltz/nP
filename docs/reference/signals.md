<!-- Modified: 2026-12-06 -->
# Time-domain and digital signals

Create a transmitter with `nP.mod()`, attach it to a network with `{signal: tx}`, and read the receiver with `nP.demod()`. The network applies its complex S-parameters at the signal frequencies, so the reconstructed waveform reflects both amplitude and phase. The source and receivers use the network reference impedance.

## Time and frequency grids

| Setting or call | Contract |
| --- | --- |
| `nP.global()` | Creates and selects a new analysis context. Its initial `tList` is empty, `fList` is `[2e9]`, `Ro` is 50 Ω, `Temp` is 293 K, and `twoTone` is unset. |
| `nP.global(context)` | Selects a context previously returned by `nP.global()`. Assignments such as `nP.global.tList = time` use the selected context. |
| `g.tGen(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`start,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stop,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`points`<br>`)` | Uniform time grid in seconds, including both endpoints. Requires an increasing interval and at least two points. |
| `g.fGen(`<br>&nbsp;&nbsp;&nbsp;&nbsp;`start,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stop,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`points`<br>`)` | Uniform frequency grid in Hz, including both endpoints for multiple points. One point returns `[start]`. |
| `g.tList`, `g.fList` | Time samples in seconds and analysis frequencies in Hz. Set the appropriate grid before creating any dependent part. |

For a sampled bit stream of `N` samples at sample rate `fs`, set `g.tList = g.tGen(0, (N - 1) / fs, N)`. For ordinary bit modes, `N` is the bit count times `samplesPerBit` and `fs` is the bit rate times `samplesPerBit`. Use the actual generated sample count for padded symbols, QAM reference symbols, and OFDM blocks.

Sampled `mod()` uses nonnegative FFT bins spaced by `fs / N`. It replaces the selected `fList` unless you pass an explicit array as `fftList`, which it fills instead. In that case, use the filled array for the circuit frequency grid. The constructed network must match the transmitter's frequencies and reference impedance. Use a fresh context or clear `twoTone` before signal analysis. An FFT signal represents a repeating sample record. A discontinuity between its last and first samples becomes part of the waveform.

## Transmitter

**Signature**

```js
nP.mod(options = {})
```

**Returns** a transmitter record. Pass it to a network as `signal`.

| Returned item | Value or behavior |
| --- | --- |
| `.out(selector)` | Reads a measurement or settings for the selected mode. |
| `.bits` | Sent bit array for sampled digital modes. |

With a matching 1,016-point grid, the no-options call generates one PN7 period at 1 Gbit/s.

### Sampled digital modes

| Option | Default or requirement |
| --- | --- |
| `mode` | `'PN7'`. Baseband data selections are `'PN2'` through `'PN16'`, `'ASCII'`, and `'bits'`. |
| `message` | Nonempty seven-bit ASCII string. Transmits eight bits per character. |
| `bits` | Nonempty 0/1 string or array. |
| `seed` | PN seed. Defaults to all ones. |
| `bitRate` | 1e9 bit/s. Supply a positive rate. OFDM uses its own clock settings. |
| `samplesPerBit` | 8. Supply a positive integer. |
| `lowVolts` | 0 V for baseband and OOK, 0.5 V for ASK. |
| `highVolts` | 1 V for baseband, OOK, and ASK. |
| `carrierHz` | 0 Hz for baseband. Carrier modes require a positive frequency below Nyquist. Leave room for their occupied bandwidth. |
| `dataMode` | For carrier modes, selects the data pattern. Defaults to ASCII when `message` is present, bits when `bits` is present, and PN7 otherwise. |
| `input` | An optional clocked `PN()` record. Its clock supplies the bit rate and `samplesPerBit` expands each tick. Use the expanded sample grid for `mod()`. |

| Carrier mode | Additional settings |
| --- | --- |
| `OOK`, `ASK` | OOK requires zero off-voltage and a positive on-voltage. ASK requires two increasing positive levels. |
| `FSK` | `frequencyDeviationHz` defaults to half the bit rate. Use a positive deviation with both tones between DC and Nyquist. `carrierAmplitudeVolts` defaults to 1 V. |
| `PSK`, `DPSK` | `carrierAmplitudeVolts` defaults to 1 V. PSK supports `encoding: 'NRZ'` (default) and `'Manchester'`. Manchester requires an even sample count per bit of at least two. |
| `QPSK`, `QAM` | Optional `symbolRate` in symbols/s sets the equivalent bit rate. QPSK uses two bits per symbol. QAM `order` defaults to 16 and accepts 4, 16, 64, or 256. QAM adds one reference symbol. |
| `MSK`, `GMSK` | Use at least four samples per bit. GMSK `bt` defaults to 0.3. |
| `OFDM` | Defaults are 64 subcarriers, `fftSize` four times `subcarrierCount`, 5e6 symbols/s, and `subcarrierMode: 'QPSK'`. Use `'QAM'` and an optional `order` for QAM subcarriers. The sample rate is `symbolRate * fftSize`. Carrier frequency must align to a symbol-rate bin and all subcarriers must be between DC and Nyquist. |

For sampled transmitters, `tx.out('waveform')` returns `Time (ns)` and `Output (V)` columns. Use `out('bit string')` or `tx.bits` for the sent data. Common selectors are `'settings'`, `'mode'`, `'frequency count'`, `'frequencies'` in Hz, `'frequency table'`, and `'spectrum'` for complex bins. Sampled transmitters also report `'bit count'` and `'sample count'`.

### Analog tone modes

Analog transmitters use sparse frequency rows. They require a valid `tList`, while the tone frequencies are set by `carrierHz` and `toneHz` in Hz. For a compatible mode, use `tx.out('tones')` for peak voltage and phase. These modes support `fftList` as an optional destination for the tone frequencies.

| Mode | Additional settings and received data |
| --- | --- |
| `AM` | `modulationIndex` defaults to 0.5 and ranges from 0 to 1. `carrierAmplitudeVolts` defaults to 1 V peak. Receiver provides `'envelope'`, `'phase'`, `'amToPmDeg'`, and `'tones'`. |
| `FM`, `PM` | Supply nonnegative `beta`. FM uses peak frequency deviation divided by tone frequency, and PM uses peak phase deviation in radians. `carrierAmplitudeVolts` defaults to 1 V peak and `sidebandPowerTolerance` to 1e-6. Receiver provides `'envelope'`, `'phase'`, `'frequency deviation'`, `'peak frequency deviation Hz'`, and `'tones'`. PM also provides `'peak phase deviation radians'`. |
| `SSB`, `DSB-SC` | `toneAmplitudeVolts` defaults to 1 V peak. SSB accepts `sideband: 'USB'` (default) or `'LSB'`. Receiver provides `'waveform'`, `'envelope'`, and `'tones'`. |

Analog receiver tables for waveform, envelope, and phase use time in seconds. Analog `demod()` defaults to 1,001 output points and requires at least three. Use `noise: false` or omit the noise option for these modes.

## Network and receiver

Append `{signal: tx, inputPort: 1}` after the network components or stages. For `nodal()`, it goes after `['out', ...]`. The input port defaults to 1. Set this option on the network to change where the signal enters.

```js
var chain = nP.cascade(filter, {signal: tx, inputPort: 1});
var rx = nP.demod(chain, {outputPort: 2, noise: false});
```

**Signature**

```js
nP.demod(
    stage,
    options = {}
)
```

The receiver takes the network carrying the signal or the transmitter itself for an ideal through connection.

**Returns** a receiver record.

| Returned item | Value or behavior |
| --- | --- |
| `.out(selector)` | Reads the requested waveform, decoded data, spectrum, or other mode-specific result. |

| Digital receiver option | Default and meaning |
| --- | --- |
| `outputPort` | 2. Chooses the external port to measure. |
| `inputPort` | 1. Selects the input used in the receiver noise calculation. Set it to the driven port for a nondefault input. |
| `noise` | `true` for sampled digital signals. Set `false` for deterministic reception. Each receiver call generates a new noise realization. |
| `thresholdVolts` | Automatic threshold where applicable to baseband or amplitude bit decisions. A supplied value is in volts. |

`rx.out('waveform')` gives the received samples for baseband modes. For carrier modes, use `'carrier waveform'` for passband samples and `'waveform'` for recovered levels or decoded bits, depending on mode. These tables use nanoseconds. Other digital outputs include `'bits'`, `'bit string'`, `'bit count'`, `'sample count'`, `'frequency count'`, `'frequencies'`, `'spectrum'`, and `'ASCII text'` for complete eight-bit bytes. Receivers use the transmitter's timing metadata. This does not simulate clock recovery or error correction.

**Signature**

```js
nP.bitErrorRate(
    tx,
    stage,
    options = {}
)
```

**Returns** the fraction of transmitted bits received in error. Set `receptions` to a positive integer (default 100). Other options go to the receiver. An optional `receiver` function replaces `nP.demod` and must return a result with `.out('bits')` of matching length.

## Sampled waveforms and FFT

| Call | Options and returned data |
| --- | --- |
| `nP.waveform({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`shape,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`period,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`time,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`...`<br>`})` | `period` is required in seconds. `time` defaults to `g.tList`. Default `'triangle'` has levels −1 V and +1 V and `riseFraction: 0.5`. `'square'` uses the same levels with `dutyCycle: 0.5`. `'rectifiedSine'` defaults to 0 V and 1 V, and repeats twice per supplied sine period. Set levels with `lowVolts` and `highVolts`. For `'custom'`, provide increasing `points` as `[seconds, volts]` pairs beginning at 0 and ending at `period`. Inspect `out('samples')`, `out('time')`, or `out('waveform')` (s and V). |
| `nP.PN({`<br>&nbsp;&nbsp;&nbsp;&nbsp;`stages,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`seed,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`time,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`lowVolts,`<br>&nbsp;&nbsp;&nbsp;&nbsp;`highVolts`<br>`})` | One bit per clock tick. Defaults to 7 stages, an all-ones seed, `g.tList`, 0 V and 1 V. Stages must be 2–16. Use a uniform time list containing whole periods of `2 ** stages - 1` ticks. Read `'bits'`, `'bit string'`, `'samples'`, `'time'`, `'waveform'` (ns and V), or counts and rates. |
| `nP.FFT(samples)` | Requires one uniform `g.tList` time per sample. Returns the full complex spectrum and sets `g.fList` to the corresponding signed FFT bins. The forward transform is unscaled. `.out('magnitude')`, `'real'`, `'imaginary'`, and `'dBV'` give tables of nonnegative frequencies. For real voltage samples, `.out('dBV', {floorDbv: -80})` displays one-sided RMS amplitude. |
| `nP.invFFT(spectrum)` | Returns complex time samples with inverse scaling by sample count. Use the original FFT result or set a matching `g.tList` for the time axis. `.out('real')`, `'imaginary'`, and `'magnitude'` return sample tables with time in seconds. |

For an FFT of one period, omit the duplicate endpoint sample at the end of that period. Among these waveform helpers, `PN()` provides the record accepted as `mod({input: ...})`.

## VNA modes

| Mode | Transmitter grid | Receiver output |
| --- | --- | --- |
| `'VNA-time'` | Power-of-two `tList` of at least four points beginning at zero. `mod({mode: 'VNA-time', fftList})` creates DC-through-Nyquist reference bins, with a zero Nyquist bin. | `out('waveform')` gives a synthetic impulse response in ns. Request `noise: false` for deterministic data and for reference normalization. |
| `'VNA-frequency'` | `mod({mode: 'VNA-frequency', fList})` uses finite nonnegative, strictly increasing frequencies. `fList` defaults to the selected context and does not require a time grid. Set the same list on the circuit. | `'spectrum'` returns raw complex receiver voltages. `'response'` returns complex response. `'response dB'`, `'response magnitude'`, `'response phase'`, `'response real'`, and `'response imaginary'` return tables in Hz. Omit noise or set `noise: false`. |

For either mode, choose `referencePort` (another port on the same stage) or `referenceReceiver` (an existing receiver on the same frequency grid) to divide by a reference. `referenceGain` defaults to 1 and applies the receiver path correction. See the [VNA time-domain reflection](../tech-notes-vna-time-domain-reflection.md) and [VNA frequency-domain measurement](../tech-notes-vna-frequency-domain-measurement.md) examples.

## Example · Pass an alternating bit pattern through a low-pass filter

*At 250 Mbit/s, send eight alternating bits through the default 200 MHz low-pass filter. Plot sent and received voltage on the same time axis.*

The bit pattern repeats at 125 MHz. The filter response is about −0.08 dB at that fundamental and −10.42 dB at its 375 MHz third harmonic. The received waveform has rounded edges and a phase delay. With noise disabled, the receiver recovers `01010101`.

```html
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Bit pattern through a low-pass filter</title>
    <script src="./nP.js"></script>
</head>
<body>
    <script>
        var g = nP.global();
        var bits = '01010101';
        var bitRate = 250e6;
        var samplesPerBit = 16;
        var sampleCount = bits.length * samplesPerBit;
        var sampleRate = bitRate * samplesPerBit;
        g.tList = g.tGen(0, (sampleCount - 1) / sampleRate, sampleCount);

        var tx = nP.mod({
            mode: 'bits',
            bits: bits,
            bitRate: bitRate,
            samplesPerBit: samplesPerBit
        });
        var filter = nP.lpfGen();
        var chain = nP.cascade(filter, {signal: tx});
        var rx = nP.demod(chain, {noise: false});

        var sent = tx.out('waveform');
        var received = rx.out('waveform');
        sent[0][1] = 'Sent (V)';
        received[0][1] = 'Received (V)';

        nP.lineChart({
            inputTable: [sent, received],
            title: 'Bit pattern through a low-pass filter',
            metricPrefix: 'none',
            xAxisTitle: 'Time (ns)',
            yAxisTitle: 'Voltage (V)',
            showPoints: false
        });
        var receivedBits = rx.out('bit string');
        nP.log(receivedBits);
    </script>
</body>
</html>
```
