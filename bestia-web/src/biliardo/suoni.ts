/** I suoni del tavolo, fatti al momento: schiocco tra bilie, sponda, buca e colpo di stecca. */
import { context, isUnlocked } from "@/lib/sounds";
import type { Knock } from "./physics";

/** Uno schiocco: un suono che si spegne subito, più un soffio di rumore. */
function click(freq: number, seconds: number, loud: number, { type = "sine", to = freq, hiss = 0, at = 0 }: { type?: OscillatorType; to?: number; hiss?: number; at?: number } = {}) {
  const c = context();
  if (!c || !isUnlocked() || loud < 0.01) return;
  const t = c.currentTime + at, out = c.createGain();
  out.gain.setValueAtTime(Math.min(0.7, loud), t);
  out.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  out.connect(c.destination);
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  osc.connect(out);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
  if (!hiss) return;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
  const src = c.createBufferSource(), low = c.createBiquadFilter();
  src.buffer = buffer;
  low.type = "lowpass";
  low.frequency.value = hiss;
  src.connect(low).connect(out);
  src.start(t);
}

export const sounds = {
  strike: (speed: number) => click(900, 0.05, 0.12 + speed * 0.05, { type: "triangle", to: 380, hiss: 2600 }),
  knock({ kind, force }: Knock) {
    if (kind === "bilia") click(2300 + Math.random() * 500, 0.045, force * 0.16, { to: 1700, hiss: 7000 });
    else if (kind === "sponda") click(150, 0.11, force * 0.09, { to: 85, hiss: 500 });
    else {
      click(210, 0.16, 0.35, { type: "triangle", to: 90, hiss: 900 });
      click(160, 0.14, 0.2, { type: "triangle", to: 80, hiss: 600, at: 0.14 });
    }
  },
  /** Tocca a te. */
  turn() { click(660, 0.16, 0.09); click(880, 0.22, 0.09, { at: 0.12 }); },
  win() { [523, 659, 784, 1047].forEach((f, i) => click(f, 0.4, 0.13, { type: "triangle", at: i * 0.11 })); },
};
