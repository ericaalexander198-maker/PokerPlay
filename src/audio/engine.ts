type OscType = OscillatorType

export class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private ambientGain: GainNode | null = null
  private ambientNodes: Array<OscillatorNode | AudioBufferSourceNode> = []
  private muted = false
  private ambientOn = false

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.02)
    }
    if (muted) {
      this.stopAmbient()
    } else if (this.ambientOn) {
      this.startAmbient()
    }
  }

  setAmbientEnabled(enabled: boolean): void {
    this.ambientOn = enabled
    if (enabled && !this.muted) {
      this.startAmbient()
    } else {
      this.stopAmbient()
    }
  }

  async unlock(): Promise<void> {
    const ctx = this.ensure()
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }
  }

  hover(): void {
    this.tone(880, 0.04, 'triangle', 0.03)
  }

  click(): void {
    this.tone(420, 0.06, 'square', 0.05)
    this.tone(640, 0.05, 'triangle', 0.03, 0.02)
  }

  chip(): void {
    this.tone(980, 0.05, 'square', 0.05)
    this.tone(1320, 0.07, 'triangle', 0.04, 0.03)
    this.noise(0.05, 0.03, 1800)
  }

  deal(): void {
    this.noise(0.12, 0.06, 1400, 400)
    this.tone(240, 0.1, 'sine', 0.04)
  }

  flip(): void {
    this.tone(520, 0.05, 'triangle', 0.05)
    this.tone(780, 0.08, 'sine', 0.04, 0.04)
  }

  win(): void {
    this.arp([523.25, 659.25, 783.99, 1046.5], 0.09, 0.07)
  }

  jackpot(): void {
    this.arp([392, 523.25, 659.25, 783.99, 1046.5, 1318.5], 0.1, 0.09)
    this.tone(1568, 0.35, 'sine', 0.05, 0.55)
  }

  loss(): void {
    this.tone(140, 0.22, 'sine', 0.1)
    this.tone(90, 0.28, 'triangle', 0.08, 0.04)
  }

  startAmbient(): void {
    if (this.muted || !this.ambientOn) return
    const ctx = this.ensure()
    this.stopAmbient()

    const ambientGain = ctx.createGain()
    ambientGain.gain.value = 0.035
    ambientGain.connect(this.master ?? ctx.destination)
    this.ambientGain = ambientGain

    const drone = ctx.createOscillator()
    drone.type = 'sine'
    drone.frequency.value = 110
    const droneGain = ctx.createGain()
    droneGain.gain.value = 0.7
    drone.connect(droneGain)
    droneGain.connect(ambientGain)
    drone.start()

    const fifth = ctx.createOscillator()
    fifth.type = 'triangle'
    fifth.frequency.value = 164.81
    const fifthGain = ctx.createGain()
    fifthGain.gain.value = 0.25
    fifth.connect(fifthGain)
    fifthGain.connect(ambientGain)
    fifth.start()

    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 8
    lfo.connect(lfoGain)
    lfoGain.connect(drone.frequency)
    lfo.start()

    this.ambientNodes = [drone, fifth, lfo]
  }

  stopAmbient(): void {
    for (const node of this.ambientNodes) {
      try {
        node.stop()
      } catch {
        // Node may already be stopped.
      }
      node.disconnect()
    }
    this.ambientNodes = []
    this.ambientGain?.disconnect()
    this.ambientGain = null
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext()
      const master = ctx.createGain()
      master.gain.value = this.muted ? 0 : 0.9
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
    }
    return this.ctx
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscType,
    volume: number,
    delay = 0,
  ): void {
    if (this.muted) return
    const ctx = this.ensure()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.value = frequency
    const start = ctx.currentTime + delay
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(this.master ?? ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  }

  private arp(notes: number[], step: number, volume: number): void {
    notes.forEach((note, index) => {
      this.tone(note, step * 1.4, 'triangle', volume, index * step)
    })
  }

  private noise(duration: number, volume: number, highpass: number, lowpass = 6000): void {
    if (this.muted) return
    const ctx = this.ensure()
    const length = Math.floor(ctx.sampleRate * duration)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = (highpass + lowpass) / 2
    const gain = ctx.createGain()
    gain.gain.value = volume
    source.connect(filter)
    filter.connect(gain)
    gain.connect(this.master ?? ctx.destination)
    source.start()
  }
}

export const soundEngine = new SoundEngine()
