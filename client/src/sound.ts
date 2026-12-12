// Ship sound, ported from the Generation Ship's shuttle audio
// (generation-ship.html, its round-16 sound pass) — the same Web Audio
// design, the same numbers:
//
//  - One shared AudioContext, created lazily and resumed on update, so
//    it only ever starts after the player's first tap (autoplay rules).
//    Every call is wrapped so a missing audio device can never break
//    the game.
//  - THRUSTER BURN: a looping white-noise buffer through a 500 Hz
//    lowpass — gain 0.10 whenever |thrust| > 0.05, eased with a 0.08 s
//    time constant so it breathes with the drive instead of clicking.
//  - SPACE HUM: two pure sines, 55 Hz plus a quiet 110 Hz octave (so
//    it stays audible on phone speakers), gain 0.06 the whole flight —
//    the ship is never dead silent while coasting or turning.
//  - ON FOOT: the same two sines heard through a 120 Hz lowpass — a
//    muffled suit/helmet drone at 0.035, the Generation Ship's
//    interior hum standing in for being out on a world.
//  - The hums swell with a slow 0.8 s time constant; the burn answers
//    fast. Volume lives on the master gain and is the MENU slider's,
//    saved in localStorage in its own key (never in the discovery
//    log), exactly like the Generation Ship's settings.

const SETTINGS_KEY = "systemSolSettings_v1";

interface BurnNodes {
  burn: GainNode;
  hum: GainNode;
  inner: GainNode;
}

export type AboardMode = "flight" | "surface" | "off";

export class ShipAudio {
  private ctx: AudioContext | null = null;
  /** True only after unlock() from a user gesture. The per-frame
   *  update must never create/resume a context before that — browsers
   *  warn/block it, and on iOS it can leave the context wedged in
   *  "interrupted" so the real unlock never sounds. */
  private unlocked = false;
  private master: GainNode | null = null;
  private nodes: BurnNodes | null = null;
  private volume = 1;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") as {
        volume?: unknown;
      };
      if (typeof s.volume === "number") {
        this.volume = Math.min(1, Math.max(0, s.volume));
      }
    } catch {
      // no stored settings: full volume
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ volume: this.volume }),
      );
    } catch {
      // storage unavailable: the setting just won't persist
    }
    try {
      if (this.ctx && this.master) {
        this.master.gain.setTargetAtTime(
          this.volume,
          this.ctx.currentTime,
          0.05,
        );
      }
    } catch {
      // audio unavailable
    }
  }

  /** Create/resume the context. Call from a user gesture (START tap). */
  unlock() {
    this.unlocked = true;
    this.ensure();
    try {
      if (this.ctx && this.ctx.state !== "running") {
        const p = this.ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {
      // audio unavailable: the game stays silent, never crashes
    }
  }

  /** Suspend while the tab is hidden so the hum never drones on
   *  unattended; resume when the player comes back. */
  setSuspended(hidden: boolean) {
    try {
      if (!this.ctx || !this.unlocked) return;
      if (hidden) {
        const p = this.ctx.suspend();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else if (this.ctx.state === "suspended") {
        const p = this.ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {
      // audio unavailable
    }
  }

  private ensure() {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      if (!this.master) {
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      }
      if (!this.nodes) {
        const ctx = this.ctx;
        // White noise, one second, looped — the burn's raw material.
        const len = ctx.sampleRate;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filt = ctx.createBiquadFilter();
        filt.type = "lowpass";
        filt.frequency.value = 500;
        filt.Q.value = 0.5;
        const burn = ctx.createGain();
        burn.gain.value = 0;
        src.connect(filt);
        filt.connect(burn);
        burn.connect(this.master);
        src.start();
        // Idle engine hum: 55 Hz + a quiet 110 Hz octave, pure sines.
        const humOsc = ctx.createOscillator();
        humOsc.type = "sine";
        humOsc.frequency.value = 55;
        const hum2Osc = ctx.createOscillator();
        hum2Osc.type = "sine";
        hum2Osc.frequency.value = 110;
        const hum = ctx.createGain();
        hum.gain.value = 0;
        const hum2Gain = ctx.createGain();
        hum2Gain.gain.value = 0.45;
        humOsc.connect(hum);
        hum2Osc.connect(hum2Gain);
        hum2Gain.connect(hum);
        hum.connect(this.master);
        humOsc.start();
        hum2Osc.start();
        // Muffled hum for on-foot: the same sines through the hull.
        const innerFilt = ctx.createBiquadFilter();
        innerFilt.type = "lowpass";
        innerFilt.frequency.value = 120;
        innerFilt.Q.value = 0.5;
        const inner = ctx.createGain();
        inner.gain.value = 0;
        humOsc.connect(innerFilt);
        hum2Osc.connect(innerFilt);
        innerFilt.connect(inner);
        inner.connect(this.master);
        this.nodes = { burn, hum, inner };
      }
    } catch {
      // audio unavailable: the game stays silent, never crashes
    }
  }

  /**
   * Per-frame sound update, Generation Ship rules: the burn sounds
   * whenever the drive is lit in flight; the flight hum runs the whole
   * flight (map included — you're still aboard); the muffled hum runs
   * while you're on foot on a world.
   */
  update(thrust: number, aboard: AboardMode) {
    try {
      if (!this.unlocked) return;
      if (!this.ctx || !this.nodes) return;
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      const t = this.ctx.currentTime;
      const burnTarget =
        aboard === "flight" && Math.abs(thrust) > 0.05 ? 0.1 : 0;
      const humTarget = aboard === "flight" ? 0.06 : 0;
      const innerTarget = aboard === "surface" ? 0.035 : 0;
      this.nodes.burn.gain.setTargetAtTime(burnTarget, t, 0.08);
      this.nodes.hum.gain.setTargetAtTime(humTarget, t, 0.8);
      this.nodes.inner.gain.setTargetAtTime(innerTarget, t, 0.8);
    } catch {
      // audio unavailable
    }
  }

  dispose() {
    try {
      if (this.ctx) {
        const p = this.ctx.close();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    } catch {
      // already gone
    }
    this.ctx = null;
    this.master = null;
    this.nodes = null;
  }
}
