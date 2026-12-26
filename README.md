# RC Audio Lab

[![CI](https://github.com/Majkey25/rc-audio-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/Majkey25/rc-audio-lab/actions/workflows/ci.yml)
[![Pages](https://github.com/Majkey25/rc-audio-lab/actions/workflows/deploy.yml/badge.svg)](https://github.com/Majkey25/rc-audio-lab/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)

[Open the simulation](https://majkey25.github.io/rc-audio-lab/) · [Read the project report in Czech](docs/project-report.md) · [Download the Word document](docs/Zapoctovy_projekt_RC_obvody_v_hudbe.docx)

An interactive simulation of capacitor charging, discharging and a first-order audio filter. Created by Matěj Teplý for an **AK3EJ credit project** at Tomas Bata University in Zlín. The interface defaults to Czech and includes an English switch.

The output tap determines the filter response. Across the capacitor, the RC circuit forms a low-pass that reduces treble. Across the resistor, it forms a high-pass that models a coupling stage between amplifiers. The schematic swaps the two parts to match the tap, and the equations, plots and audio follow it.

Two analysers, one before the filter and one after it, estimate the response of the running audio and draw it beside the calculated curves. White noise excites the full band; a guitar note gives a less reliable estimate where its input spectrum is weak. The low-pass plot shows the digital and analog responses diverging near the Nyquist frequency because the bilinear transform warps the frequency axis. This is a digital signal check, not a hardware measurement. A complete passive guitar pickup also has inductance; this app does not model that entire circuit.

## Using the simulation

- Switch the output tap between the capacitor and the resistor. Change R with the slider or the rotary control beside the resistor, change C, and inspect the cutoff and substituted equations.
- Start the recorded guitar riff, then switch **A · Bypass** / **B · Filtered** while adjusting R or C. The default high-pass at 10 kΩ and 1.38 nF strongly attenuates the recording below its 11.5 kHz cutoff, making the A/B difference pronounced. The initial frequency is 306 Hz; this controls the sine and plot marker, not the recorded riff. The second riff is the same recording transposed down an octave, and white noise drives the spectrum estimate.
- Select **Charging & energy** to inspect capacitor voltage, resistor voltage, current and energy. Pause, scrub time or jump directly to τ. Discharging retains the same voltage/current references, so resistor voltage and current are negative.
- Open the component details for photographs and their credits. Keyboard arrows operate both sliders and the rotary control.

Solid 2 and TypeScript keep the controls, circuit and plots in sync. An `AudioWorklet` runs the first-order recursive filter. Rust processes each 128-frame block in WebAssembly using preallocated buffers. The same worklet uses JavaScript if WebAssembly is unavailable or the browser requests a different block size. Its coefficients come from a bilinear transform prewarped at the analog cutoff. Parameter changes are smoothed without replacing filter nodes. The analog and digital responses agree at the cutoff; frequency warping is visible in the dashed digital trace. A/B keeps input gain unchanged, so attenuation remains audible.

## A listening experiment

Select **resistor · high-pass** and **B · Filtered**. Set R to 10 kΩ and C to 100 nF. The time constant is 1 ms, so the cutoff is about 159 Hz. Raise R to about 20 kΩ and the cutoff falls to about 80 Hz. Listen for more low end in the filtered signal.

```mermaid
flowchart TD
    Source["Noise or guitar"] --> Input["Input"]
    Input --> Before["Input analyser"]
    Input --> Filter["High-pass across R"]
    Filter --> After["Output analyser"]
    Before --> Compare["Compare levels by frequency"]
    After --> Compare
```

The calculation uses `fc = 1 / (2πRC)`. Try white noise first because it supplies energy across the spectrum. With the guitar, a quiet frequency band can give a poor estimate. Compare [the analytical model](src/physics.ts), [the audio graph](src/audio.ts) and [the sample processor](public/rc-processor.js).

## Run locally

Use **Node.js 24 or newer**, npm and a stable Rust toolchain with Rust 2024 support. No backend, API keys or database are required.

```sh
rustup target add wasm32-unknown-unknown
npm ci
npm run dev
```

Open the URL printed by Vite, including `/rc-audio-lab/`. Both `dev` and `build` compile `src/filter.rs` with `rustc`. After editing Rust during a development session, run `npm run build:wasm` and reload the page.

```sh
npm run check
npx playwright install chromium firefox
npm run test:e2e
```

`check` runs TypeScript, Oxlint, Node's built-in physics tests and the production build. Browser tests exercise both languages, the controls, charging/discharging, audio A/B, mobile layout and reduced motion. The tests compare both filter implementations sample by sample with stereo input, changing coefficients, bypass ramps and a silent tail. They also render the production audio processor in `OfflineAudioContext` and compare its measured amplitude/phase with the mathematical response. The recorded-sample tests process the first three seconds of the original F2 recording, rather than the arranged riff, at unchanged gain. The default high-pass must reduce the mean-square level by more than 20 dB. A separate test retains the 10 kΩ / 47 nF low-pass preset: four measurement high-pass stages at 2 kHz weight the result toward treble without imposing a sharp band boundary. The weighted mean-square level fell by about 16.4 dB in the verified run; that test requires a reduction greater than 12 dB. These metrics describe that recording and those measurement methods.

## Implementation

| Path | Purpose |
|---|---|
| `src/physics.ts` | Pure RC equations and digital-filter coefficients |
| `src/App.tsx` | Shared parameters and lifecycle |
| `src/AudioView.tsx`, `src/TimeView.tsx` | Frequency and transient views |
| `src/Circuit.tsx`, `src/Knob.tsx`, `src/Plot.tsx` | Schematic, rotary control and SVG plots |
| `src/Explanation.tsx` | Equations, numerical substitutions and explanations |
| `src/audio.ts`, `public/rc-processor.js` | Recorded riff, Web Audio lifecycle and processor |
| `src/filter.rs` | Rust filter for standard Web Audio blocks |
| `tests/physics.test.ts`, `tests/browser/` | Numeric and browser verification |
| `docs/` | Report, derivations, assignment summary and references |

## Deployment

Pull requests and pushes run [CI](.github/workflows/ci.yml). A successful CI run on `main` triggers the [Pages workflow](.github/workflows/deploy.yml). Deployment rebuilds the exact tested commit with `npm ci` and publishes `dist/` through the GitHub Pages artifact mechanism. Vite's base path is `/rc-audio-lab/`.

## Scope and sources

The model uses an ideal voltage source, resistor and capacitor. It excludes leakage, ESR, pickup inductance and amplifier clipping. Visual animation is slowed; actual time is shown separately. Recorded audio is processed numerically, not sent through physical components.

[Physics derivation](docs/physics.md) · [References and media credits](docs/references.md) · [Assignment summary](docs/assignment.md) · [AI use](docs/ai-use.md)

The accompanying Czech report uses numbered references and declares AI assistance in text, analysis, implementation and document preparation. It is a credit project, not a bachelor/master thesis or a claim of laboratory measurement.

## Contributing

Anyone can contribute. See [Contributing](CONTRIBUTING.md) for the fork-and-PR process and how to check your change.

## License

Original application code is available under the [MIT License](LICENSE). Component photographs retain their respective CC BY-SA licenses. The guitar recording is CC0. These licenses do not transfer rights to the UTB template/branding or third-party publications. See [media credits](docs/references.md#photographs).
