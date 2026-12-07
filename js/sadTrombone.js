// Synthesized with the Web Audio API, like the drum roll, so there is no sound file to load.
import { isSoundOn } from "./drumroll.js";

let audio;
let master;

export function stopSadTrombone() {
  if (!master) return;
  const old = master;
  master = undefined;
  try {
    old.gain.setTargetAtTime(0, audio.currentTime, 0.05);
    setTimeout(() => old.disconnect(), 400);
  } catch { /* already gone */ }
}

// A sad trombone, "wah wah wah waaah", for the daily crybaby. It starts after delaySeconds.
export function playSadTrombone(delaySeconds = 0) {
  if (!isSoundOn()) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  const schedule = () => {
    stopSadTrombone();
    master = audio.createGain();
    master.gain.value = 0.35;
    master.connect(audio.destination);
    const begin = audio.currentTime + 0.03 + delaySeconds;
    // Each note slides a little flat; the last one sinks further and wobbles.
    const notes = [[311, 0, 0.42], [294, 0.48, 0.42], [277, 0.96, 0.42], [262, 1.44, 1.4]];
    notes.forEach(([frequency, offset, length], index) => {
      const start = begin + offset;
      const last = index === notes.length - 1;
      const osc = audio.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(frequency, start);
      osc.frequency.linearRampToValueAtTime(frequency * (last ? 0.9 : 0.97), start + length);
      if (last) {
        const wobble = audio.createOscillator();
        const depth = audio.createGain();
        wobble.frequency.value = 5;
        depth.gain.value = 6;
        wobble.connect(depth).connect(osc.frequency);
        wobble.start(start + 0.2);
        wobble.stop(start + length);
      }
      const filter = audio.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1100;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.6, start + 0.05);
      gain.gain.setValueAtTime(0.6, start + length - 0.12);
      gain.gain.linearRampToValueAtTime(0, start + length);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(start);
      osc.stop(start + length + 0.05);
    });
  };
  if (audio.state === "running") schedule();
  else audio.resume().then(schedule).catch(() => { /* no sound allowed */ });
}
