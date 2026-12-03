// Synthesised sound: no audio files, no network. A WebAudio engine hum
// whose pitch follows speed, a filtered-noise skid, countdown beeps and a
// little finish arpeggio. Everything is created lazily on the first user
// gesture (browsers block audio before that) and silently does nothing in
// screenshot mode, where there is no gesture.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = buffer;
      skidSource.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1100;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSource.start();
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }

  function beep(freq, when, length) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + length + 0.02);
  }

  return {
    /** Call from a user gesture; later updates then make sound. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** Per-frame: speed 0..1, drifting true while sliding. */
    update(speed01, drifting, racing) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(racing ? 0.05 + speed01 * 0.05 : 0, t, 0.1);
      engineOsc.frequency.setTargetAtTime(55 + speed01 * 165, t, 0.08);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.06 : 0, t, 0.05);
    },
    countdown(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18);
    },
    finish() {
      if (!ensure()) return;
      [523, 659, 784, 1046].forEach((f, i) => beep(f, i * 0.12, 0.22));
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
  };
}
