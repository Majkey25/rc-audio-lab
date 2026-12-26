/* global AudioWorkletProcessor, registerProcessor */
const FRAMES = 128

function loadKernel(module) {
  if (!module) return
  try {
    const { memory, block_ptr, filter } = new WebAssembly.Instance(module).exports
    const base = block_ptr()
    const plane = i => new Float32Array(memory.buffer, base + i * FRAMES * Float32Array.BYTES_PER_ELEMENT, FRAMES)
    return { filter, samples: plane(0), b0: plane(1), b1: plane(2), a1: plane(3), mix: plane(4) }
  } catch {
    // A worklet may disallow Wasm even when the page can compile it.
  }
}

function copyRamp(target, values) {
  if (values.length === 1) target.fill(values[0])
  else target.set(values)
}

// One first-order section per channel: y[n] = b0·x[n] + b1·x[n-1] - a1·y[n-1].
// The coefficients come from the bilinear transform, so one processor covers both output taps.
class RCProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'b0', defaultValue: 0.99, minValue: -1, maxValue: 1 },
      { name: 'b1', defaultValue: -0.99, minValue: -1, maxValue: 1 },
      { name: 'a1', defaultValue: -0.98, minValue: -1, maxValue: 1 },
      { name: 'mix', defaultValue: 1, minValue: 0, maxValue: 1 },
    ]
  }
  constructor(options) {
    super()
    this.kernel = loadKernel(options.processorOptions?.module)
    this.port.postMessage(this.kernel ? 'wasm' : 'js')
    this.previousInput = [0, 0]
    this.previousOutput = [0, 0]
    this.active = true
    this.port.onmessage = event => { if (event.data === 'stop') this.active = false }
  }
  process(inputs, outputs, parameters) {
    if (!this.active) return false
    const input = inputs[0], output = outputs[0]
    const kernel = this.kernel
    if (kernel && output[0].length === FRAMES) {
      copyRamp(kernel.b0, parameters.b0)
      copyRamp(kernel.b1, parameters.b1)
      copyRamp(kernel.a1, parameters.a1)
      copyRamp(kernel.mix, parameters.mix)
      for (let channel = 0; channel < output.length; channel++) {
        const source = input[channel] || input[0]
        if (source) kernel.samples.set(source)
        else kernel.samples.fill(0)
        const y = kernel.filter(this.previousInput[channel], this.previousOutput[channel])
        this.previousInput[channel] = source ? source[FRAMES - 1] : 0
        this.previousOutput[channel] = Math.abs(y) < 1e-25 ? 0 : y
        output[channel].set(kernel.samples)
      }
      return true
    }
    for (let channel = 0; channel < output.length; channel++) {
      const source = input[channel] || input[0]
      let x1 = this.previousInput[channel], y1 = this.previousOutput[channel]
      for (let n = 0; n < output[channel].length; n++) {
        const x = source ? source[n] : 0
        const b0 = parameters.b0.length === 1 ? parameters.b0[0] : parameters.b0[n]
        const b1 = parameters.b1.length === 1 ? parameters.b1[0] : parameters.b1[n]
        const a1 = parameters.a1.length === 1 ? parameters.a1[0] : parameters.a1[n]
        const mix = parameters.mix.length === 1 ? parameters.mix[0] : parameters.mix[n]
        const y = b0 * x + b1 * x1 - a1 * y1
        output[channel][n] = x * (1 - mix) + y * mix
        x1 = x; y1 = y
      }
      this.previousInput[channel] = x1
      this.previousOutput[channel] = Math.abs(y1) < 1e-25 ? 0 : y1
    }
    return true
  }
}
registerProcessor('rc-highpass', RCProcessor)
