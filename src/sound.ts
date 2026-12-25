/**
 * Gentle chimes synthesised with Web Audio: soft sine tones with slow decay.
 * Browsers only allow audio after a user gesture, so call unlockAudio() from a click.
 */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

export function audioReady(): boolean {
  return ctx?.state === 'running';
}

function tone(freq: number, start: number, duration: number, peak: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

/** Two-note rising chime for an event that is due. */
export function playDueChime(): void {
  if (!audioReady()) return;
  const t = ctx!.currentTime + 0.02;
  tone(659.25, t, 1.4, 0.18); // E5
  tone(880.0, t + 0.35, 1.8, 0.16); // A5
}

/** Single soft note for the "coming up soon" pre-alert. */
export function playSoonChime(): void {
  if (!audioReady()) return;
  tone(523.25, ctx!.currentTime + 0.02, 1.4, 0.09); // C5
}
