import { audioCoefficients } from './physics'
import type { Circuit, Tap } from './physics'

export type Sound = 'guitar' | 'bass' | 'sine' | 'noise'
export interface AudioSettings extends Circuit { frequency: number; bypass: boolean; volume: number; tap: Tap }
export interface Measurement { frequencies: Float32Array<ArrayBuffer>; gainDb: Float32Array<ArrayBuffer> }

// Without a usable output device Firefox never settles resume(), which would leave the UI stuck on "loading".
function resumeAudio(context: AudioContext): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('The audio output device did not start within 15 seconds.')), 15000)
    context.resume().then(
      () => { clearTimeout(timeout); resolve() },
      error => { clearTimeout(timeout); reject(error) },
    )
  })
}

async function makeRiff(sample: AudioBuffer, octave: number): Promise<AudioBuffer> {
  const rate = sample.sampleRate, step = 0.42
  const notes = [0, 0, 3, 5, 0, 7, 5, 3]
  const offline = new OfflineAudioContext(1, Math.ceil(notes.length * step * rate), rate)
  const input = sample.getChannelData(0)
  let onset = 0
  while (onset < input.length && Math.abs(input[onset]) < 0.003) onset++
  onset = Math.max(0, onset - Math.round(rate * 0.002))
  for (let note = 0; note < notes.length; note++) {
    // Recorded F2 transposed to E2, then to the selected interval.
    const ratio = 2 ** ((notes[note] - 1 + octave) / 12)
    const source = offline.createBufferSource(), gain = offline.createGain()
    source.buffer = sample; source.playbackRate.value = ratio
    const start = note * step, end = (note + 1) * step
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(1, start + .003)
    gain.gain.setValueAtTime(1, end - .025)
    gain.gain.linearRampToValueAtTime(0, end)
    source.connect(gain).connect(offline.destination)
    source.start(start, onset / rate); source.stop(end)
  }
  const result = await offline.startRendering(), output = result.getChannelData(0)
  let peak = 0
  for (const value of output) peak = Math.max(peak, Math.abs(value))
  if (peak === 0) throw new Error('The guitar sample contains no audio.')
  for (let n = 0; n < output.length; n++) output[n] *= .8 / peak
  return result
}

function makeNoise(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 2), context.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 0x52434c41
  for (let n = 0; n < data.length; n++) {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5
    data[n] = ((seed >>> 0) / 4294967296 * 2 - 1) * .25
  }
  return buffer
}

async function createFilter(context: AudioContext): Promise<AudioWorkletNode> {
  const base = import.meta.env.BASE_URL
  const [module] = await Promise.all([
    loadFilter(),
    context.audioWorklet.addModule(`${base}rc-processor.js`),
  ])
  const options = { outputChannelCount: [1] }
  if (module) {
    try {
      return new AudioWorkletNode(context, 'rc-highpass', { ...options, processorOptions: { module } })
    } catch (error) {
      // Some engines cannot clone a compiled module into a worklet.
      if (!(error instanceof DOMException && error.name === 'DataCloneError')) throw error
    }
  }
  return new AudioWorkletNode(context, 'rc-highpass', options)
}

async function loadFilter() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}filter.wasm`, { signal: AbortSignal.timeout(2500) })
    if (response.ok) return await WebAssembly.compile(await response.arrayBuffer())
  } catch {
    // The local JS implementation also works if Wasm is blocked or slow to load.
  }
}

export class AudioEngine {
  private context: AudioContext
  private processor: AudioWorkletNode
  private source: AudioBufferSourceNode | OscillatorNode | null = null
  private master: GainNode
  private input: GainNode
  private riffs?: { guitar: AudioBuffer; bass: AudioBuffer }
  private noise?: AudioBuffer
  private settings: AudioSettings
  private readonly lifetime = new AbortController()

  private constructor(context: AudioContext, processor: AudioWorkletNode, settings: AudioSettings) {
    this.context = context; this.processor = processor; this.settings = settings
    this.master = context.createGain()
    this.master.gain.value = 0
    this.input = context.createGain()
    this.input.connect(processor)
    processor.connect(this.master).connect(context.destination)
    this.applyFilter(settings, 0)
  }

  static async create(settings: AudioSettings): Promise<AudioEngine> {
    const context = new AudioContext({ sampleRate: 48000 })
    try {
      audioCoefficients({ resistance: 10000, capacitance: 1e-9 }, context.sampleRate)
      if (context.sampleRate <= 40000) throw new Error('Audio requires a sample rate above 40 kHz.')
      await resumeAudio(context)
      const processor = await createFilter(context)
      return new AudioEngine(context, processor, settings)
    } catch (cause) {
      void context.close().catch(error => console.warn('Audio context cleanup failed.', error))
      throw cause
    }
  }

  get sampleRate(): number { return this.context.sampleRate }

  private applyFilter(settings: AudioSettings, ramp: number) {
    const { b0, b1, a1 } = audioCoefficients(settings, this.context.sampleRate, settings.tap)
    const time = this.context.currentTime
    const set = (name: string, value: number) => {
      const parameter = this.processor.parameters.get(name)
      if (!parameter) throw new Error(`The audio processor is missing the ${name} parameter.`)
      if (ramp > 0) parameter.setTargetAtTime(value, time, ramp); else parameter.value = value
    }
    set('b0', b0); set('b1', b1); set('a1', a1); set('mix', settings.bypass ? 0 : 1)
  }

  private async loadRiffs() {
    const { signal } = this.lifetime
    const response = await fetch(`${import.meta.env.BASE_URL}audio/guitar-f2.flac`, { signal })
    if (!response.ok) throw new Error(`Guitar sample could not load: HTTP ${response.status}.`)
    const sample = await this.context.decodeAudioData(await response.arrayBuffer())
    signal.throwIfAborted()
    const [guitar, bass] = await Promise.all([makeRiff(sample, 0), makeRiff(sample, -12)])
    return { guitar, bass }
  }

  async setSound(sound: Sound) {
    let next: AudioBufferSourceNode | OscillatorNode
    if (sound === 'sine') {
      const oscillator = this.context.createOscillator()
      oscillator.frequency.value = this.settings.frequency
      next = oscillator
    } else {
      let buffer: AudioBuffer
      if (sound === 'noise') {
        this.noise ??= makeNoise(this.context)
        buffer = this.noise
      } else {
        this.riffs ??= await this.loadRiffs()
        this.lifetime.signal.throwIfAborted()
        buffer = this.riffs[sound]
      }
      const source = this.context.createBufferSource()
      source.buffer = buffer
      source.loop = true
      next = source
    }
    next.connect(this.input)
    next.start()
    this.source?.stop(); this.source?.disconnect()
    this.source = next
  }

  async start(sound: Sound) {
    await this.setSound(sound)
    await resumeAudio(this.context)
    this.lifetime.signal.throwIfAborted()
    this.master.gain.setTargetAtTime(this.settings.volume * .4, this.context.currentTime, .02)
  }

  update(settings: AudioSettings) {
    if (this.lifetime.signal.aborted) return
    const time = this.context.currentTime
    this.applyFilter(settings, .012)
    if (this.source) this.master.gain.setTargetAtTime(settings.volume * .4, time, .015)
    if (this.source instanceof OscillatorNode) this.source.frequency.setTargetAtTime(settings.frequency, time, .015)
    this.settings = settings
  }

  watchSpectrum(report: (measurement: Measurement) => void, floorDb = -95) {
    const { signal } = this.lifetime
    if (signal.aborted) return
    // Fresh analysers keep the previous filter's smoothing history out of the first frame after a pause.
    const dry = this.context.createAnalyser(), wet = this.context.createAnalyser()
    for (const analyser of [dry, wet]) { analyser.fftSize = 4096; analyser.smoothingTimeConstant = .82 }
    const dryBins = new Float32Array(dry.frequencyBinCount), wetBins = new Float32Array(wet.frequencyBinCount)
    const binWidth = this.context.sampleRate / dry.fftSize
    this.input.connect(dry)
    this.processor.connect(wet)

    // Measured magnitude response of the running audio path: output spectrum minus input spectrum, per FFT bin.
    const timer = setInterval(() => {
      dry.getFloatFrequencyData(dryBins)
      wet.getFloatFrequencyData(wetBins)
      // Compact behind the read cursor. Both analysers refill these buffers on the next tick.
      let count = 0
      for (let bin = 1; bin < dryBins.length; bin++) {
        const frequency = bin * binWidth
        if (frequency < 20 || frequency > 20000) continue
        if (!Number.isFinite(dryBins[bin]) || !Number.isFinite(wetBins[bin]) || dryBins[bin] < floorDb) continue
        wetBins[count] = wetBins[bin] - dryBins[bin]
        dryBins[count] = frequency
        count++
      }
      report({ frequencies: dryBins.slice(0, count), gainDb: wetBins.slice(0, count) })
    }, 120)
    const stop = () => {
      clearInterval(timer)
      this.input.disconnect(dry)
      this.processor.disconnect(wet)
    }
    signal.addEventListener('abort', stop, { once: true })
    return () => {
      if (signal.aborted) return
      signal.removeEventListener('abort', stop)
      stop()
    }
  }

  async stop() {
    if (this.lifetime.signal.aborted) return
    this.lifetime.abort()
    this.source?.stop(); this.source?.disconnect()
    this.processor.port.postMessage('stop')
    this.processor.disconnect(); this.master.disconnect(); this.input.disconnect()
    await this.context.close()
  }
}
