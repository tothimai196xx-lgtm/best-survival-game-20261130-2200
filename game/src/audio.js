// Sound, synthesized live with WebAudio: no audio files, no network.
// Short oscillator blips for pickups and hits, a low night drone that
// fades in after dusk, and two little jingles for winning and losing.

export function createAudio() {
  const audio = { ctx: null, drone: null, droneGain: null, muted: false };

  audio.ensure = function () {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
    } catch {
      audio.ctx = null;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, low) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low || 900;
    const g = audio.ctx.createGain();
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(audio.ctx.destination);
    src.start(t);
  }

  audio.pickup = () => { tone(660, 0.09, 'sine', 0.1); tone(990, 0.12, 'sine', 0.08); };
  audio.chop = () => { noise(0.08, 0.18, 700); tone(180, 0.08, 'triangle', 0.1, 90); };
  audio.craft = () => { tone(523, 0.1, 'triangle', 0.1); setTimeout(() => tone(784, 0.14, 'triangle', 0.1), 90); };
  audio.build = () => { noise(0.15, 0.2, 500); tone(220, 0.12, 'triangle', 0.1, 160); };
  audio.hit = () => { noise(0.1, 0.2, 1200); tone(140, 0.1, 'square', 0.08, 70); };
  audio.hurt = () => { tone(220, 0.18, 'sawtooth', 0.1, 110); };
  audio.roar = () => { tone(90, 0.5, 'sawtooth', 0.07, 55); noise(0.4, 0.06, 400); };
  audio.eat = () => { tone(440, 0.07, 'sine', 0.09); setTimeout(() => tone(550, 0.07, 'sine', 0.09), 80); };
  audio.win = () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.12), i * 140)); };
  audio.lose = () => { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 160)); };

  /** A low two-oscillator drone that only exists after dusk. */
  audio.setNight = function (night, level) {
    if (!audio.ctx || audio.muted) return;
    if (night && !audio.drone) {
      const o1 = audio.ctx.createOscillator();
      const o2 = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      o1.type = 'sine'; o1.frequency.value = 55;
      o2.type = 'sine'; o2.frequency.value = 55.7;
      g.gain.value = 0;
      o1.connect(g); o2.connect(g); g.connect(audio.ctx.destination);
      o1.start(); o2.start();
      audio.drone = [o1, o2];
      audio.droneGain = g;
    }
    if (audio.droneGain) {
      audio.droneGain.gain.setTargetAtTime(night ? 0.05 * (level || 1) : 0, audio.ctx.currentTime, 0.8);
    }
  };

  return audio;
}
