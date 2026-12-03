// Audio manager. Plays optional real files from /audio/*.mp3 (user-supplied, gitignored);
// when a file is missing it falls back to sounds synthesized with WebAudio so the game always has sound.
export type SfxName = 'ban' | 'pick' | 'lock' | 'turn' | 'tick' | 'select' | 'pickIn'
const FILES: Record<'bgm' | SfxName, string> = {
  bgm: '/audio/champselect.mp3', ban: '/audio/ban.mp3', pick: '/audio/pick.mp3', lock: '/audio/lock.mp3',
  turn: '/audio/turn.mp3', tick: '/audio/tick.mp3', select: '/audio/select.mp3', pickIn: '/audio/pickin.mp3',
}
const STORE = 'lck-manager-audio-v1'

type Listener = () => void

class AudioManager {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private buffers: Partial<Record<keyof typeof FILES, AudioBuffer | null>> = {}
  private bgmNodes: { stop: () => void } | null = null
  private chordTimer: ReturnType<typeof setInterval> | null = null
  private wantBgm = false
  private listeners = new Set<Listener>()
  volume = 0.5
  muted = false
  /** Counters for tests/debugging. */
  stats = { unlocked: false, sfx: 0, bgmStarts: 0, bgmSource: 'none' as 'none' | 'file' | 'synth', lastSfx: '' as string, lastSfxSource: '' as string }

  constructor() {
    try {
      const raw = localStorage.getItem(STORE)
      if (raw) { const s = JSON.parse(raw); this.volume = Number(s.volume ?? 0.5); this.muted = !!s.muted }
    } catch { /* storage unavailable */ }
  }

  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private emit() { this.listeners.forEach((l) => l()) }
  private save() { try { localStorage.setItem(STORE, JSON.stringify({ volume: this.volume, muted: this.muted })) } catch { /* ignore */ } }

  /** Must be called from a user gesture (browser autoplay policy). Safe to call repeatedly. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = this.muted ? 0 : this.volume
      this.master.connect(this.ctx.destination)
      this.stats.unlocked = true
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    if (this.wantBgm && !this.bgmNodes) void this.startBgm()
  }

  setVolume(v: number) { this.volume = Math.max(0, Math.min(1, v)); this.applyGain(); this.save(); this.emit() }
  setMuted(m: boolean) { this.muted = m; this.applyGain(); this.save(); this.emit() }
  private applyGain() {
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03)
  }

  // ----- user-supplied files -----
  private async load(key: keyof typeof FILES): Promise<AudioBuffer | null> {
    if (key in this.buffers) return this.buffers[key] ?? null
    this.buffers[key] = null
    try {
      const res = await fetch(FILES[key])
      // the dev server answers missing files with index.html (200), so check the content type
      if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio')) return null
      const buf = await this.ctx!.decodeAudioData(await res.arrayBuffer())
      this.buffers[key] = buf
      return buf
    } catch { return null }
  }

  // ----- BGM -----
  playBgm() { this.wantBgm = true; if (this.ctx && !this.bgmNodes) void this.startBgm() }
  stopBgm() {
    this.wantBgm = false
    this.bgmNodes?.stop(); this.bgmNodes = null
    if (this.chordTimer) { clearInterval(this.chordTimer); this.chordTimer = null }
    this.stats.bgmSource = 'none'
  }

  private async startBgm() {
    const ctx = this.ctx!, master = this.master!
    if (this.bgmNodes) return
    this.bgmNodes = { stop: () => {} } // claim the slot while loading
    const buf = await this.load('bgm')
    if (!this.wantBgm) { this.bgmNodes = null; return }
    this.stats.bgmStarts++
    if (buf) {
      const src = ctx.createBufferSource(), g = ctx.createGain()
      src.buffer = buf; src.loop = true; g.gain.value = 0.9
      src.connect(g).connect(master); src.start()
      this.bgmNodes = { stop: () => { try { src.stop() } catch { /* already stopped */ } } }
      this.stats.bgmSource = 'file'
      return
    }
    // synthesized ambient pad: Am - F - C - G, 8 s per chord, with a low drone
    const bus = ctx.createGain(); bus.gain.value = 0.55
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400
    bus.connect(lp).connect(master)
    const chords = [[110, 220, 261.63, 329.63], [87.31, 174.61, 261.63, 349.23], [130.81, 196, 261.63, 329.63], [98, 196, 246.94, 293.66]]
    let i = 0
    const live: OscillatorNode[] = []
    const playChord = () => {
      const t0 = ctx.currentTime, dur = 8.5
      for (const f of chords[i++ % chords.length]) {
        for (const det of [-4, 4]) {
          const o = ctx.createOscillator(), g = ctx.createGain()
          o.type = f < 140 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = det
          g.gain.setValueAtTime(0.0001, t0)
          g.gain.linearRampToValueAtTime(0.07, t0 + 3)
          g.gain.linearRampToValueAtTime(0.0001, t0 + dur)
          o.connect(g).connect(bus); o.start(t0); o.stop(t0 + dur + 0.1)
          live.push(o)
        }
      }
      // soft pulse like a distant heartbeat
      const k = ctx.createOscillator(), kg = ctx.createGain()
      k.type = 'sine'; k.frequency.setValueAtTime(70, t0); k.frequency.exponentialRampToValueAtTime(40, t0 + 0.4)
      kg.gain.setValueAtTime(0.0001, t0); kg.gain.linearRampToValueAtTime(0.12, t0 + 0.02); kg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6)
      k.connect(kg).connect(bus); k.start(t0); k.stop(t0 + 0.7)
    }
    playChord()
    this.chordTimer = setInterval(playChord, 8000)
    this.bgmNodes = { stop: () => { bus.gain.setTargetAtTime(0, ctx.currentTime, 0.3); live.forEach((o) => { try { o.stop(ctx.currentTime + 1) } catch { /* ended */ } }) } }
    this.stats.bgmSource = 'synth'
  }

  // ----- SFX -----
  sfx(name: SfxName) {
    if (!this.ctx || !this.master) return
    this.stats.sfx++; this.stats.lastSfx = name
    void this.load(name).then((buf) => {
      const ctx = this.ctx!, master = this.master!
      if (buf) {
        const s = ctx.createBufferSource(); s.buffer = buf; s.connect(master); s.start()
        this.stats.lastSfxSource = 'file'
        return
      }
      this.stats.lastSfxSource = 'synth'
      this.synth(name, ctx, master)
    })
  }

  private synth(name: SfxName, ctx: AudioContext, out: AudioNode) {
    const t = ctx.currentTime
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = type; o.frequency.setValueAtTime(f0, t + delay); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + delay + dur)
      g.gain.setValueAtTime(0.0001, t + delay); g.gain.linearRampToValueAtTime(vol, t + delay + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur)
      o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + 0.05)
    }
    const noise = (dur: number, vol: number, freq: number, q = 1, delay = 0) => {
      const n = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0)
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol
      s.connect(f).connect(g).connect(out); s.start(t + delay)
    }
    switch (name) {
      case 'ban': // metallic downward slash plus a dull impact
        noise(0.35, 0.5, 3200, 2); tone('sawtooth', 900, 120, 0.4, 0.18); tone('square', 180, 50, 0.5, 0.2, 0.05); break
      case 'pick': // rising bell chord and a low thump
        tone('sine', 220, 40, 0.5, 0.35); tone('triangle', 523.25, 523.25, 0.9, 0.15, 0.03); tone('triangle', 659.25, 659.25, 0.9, 0.12, 0.08); tone('triangle', 783.99, 783.99, 1.1, 0.12, 0.13); break
      case 'pickIn': // sweeping whoosh into a bright, resonant hit
        noise(0.55, 0.32, 900, 0.8); tone('sawtooth', 140, 520, 0.5, 0.1); tone('sine', 110, 40, 0.7, 0.4, 0.38)
        tone('triangle', 523.25, 523.25, 1.1, 0.14, 0.4); tone('triangle', 783.99, 783.99, 1.3, 0.13, 0.45); tone('sine', 1046.5, 1046.5, 1.4, 0.08, 0.5); break
      case 'lock': // short click then bright chime
        noise(0.05, 0.3, 4000, 1); tone('sine', 880, 880, 0.35, 0.18, 0.02); tone('sine', 1318.5, 1318.5, 0.6, 0.12, 0.06); break
      case 'turn': // your turn
        tone('sine', 660, 660, 0.18, 0.16); tone('sine', 880, 880, 0.3, 0.16, 0.12); break
      case 'tick':
        tone('sine', 1000, 900, 0.06, 0.1); break
      case 'select':
        tone('triangle', 440, 660, 0.12, 0.12); noise(0.06, 0.12, 2500, 1); break
    }
  }
}

export const audio = new AudioManager()
if (typeof window !== 'undefined') (window as unknown as { __audio: AudioManager }).__audio = audio
