/** Two rising tones for allowed, one long low tone for refused. */
const TONES = {
  allowed: [
    { frequency: 880, start: 0, length: 0.12 },
    { frequency: 1320, start: 0.13, length: 0.18 },
  ],
  refused: [{ frequency: 196, start: 0, length: 0.6 }],
};

let audio: AudioContext | undefined;

/** Lets staff keep their eyes on the people instead of the screen. */
export function playResultSound(result: keyof typeof TONES): void {
  if (typeof AudioContext === 'undefined') return;
  audio ??= new AudioContext();
  for (const { frequency, start, length } of TONES[result]) {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const from = audio.currentTime + start;
    oscillator.type = result === 'refused' ? 'square' : 'sine';
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.2, from);
    // Fades out, because a sudden stop makes a click
    volume.gain.exponentialRampToValueAtTime(0.001, from + length);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(from);
    oscillator.stop(from + length);
  }
}
