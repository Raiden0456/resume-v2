const TICK_FREQUENCY = 1320;
const TICK_GLIDE = 990;
const TICK_GAIN = 0.1;
const TICK_ATTACK = 0.006;
const TICK_LENGTH = 0.12;
const SILENT_GAIN = 0.001;

export function playTick(audio) {
  if (!audio.enabled || audio.context?.state !== "running") return;
  const context = audio.context,
    time = context.currentTime;
  const voice = context.createOscillator(),
    envelope = context.createGain();
  voice.type = "sine";
  voice.frequency.setValueAtTime(TICK_FREQUENCY, time);
  voice.frequency.exponentialRampToValueAtTime(TICK_GLIDE, time + TICK_LENGTH);
  envelope.gain.setValueAtTime(SILENT_GAIN, time);
  envelope.gain.linearRampToValueAtTime(TICK_GAIN, time + TICK_ATTACK);
  envelope.gain.exponentialRampToValueAtTime(SILENT_GAIN, time + TICK_LENGTH);
  voice.connect(envelope).connect(audio.master);
  voice.onended = () => {
    voice.disconnect();
    envelope.disconnect();
  };
  voice.start(time);
  voice.stop(time + TICK_LENGTH);
}
