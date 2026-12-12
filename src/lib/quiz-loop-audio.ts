// Each original WAV contains the approved intro followed by exactly one loop.
// The legacy MP3 uses streaming playback, as before.
const SOURCE_RATE = 48000;

export const SOUNDTRACKS = [
  { id: "wwm", name: "Wer wird Millionär", description: "Originale Hintergrundmusik", file: "/music/background.mp3", introFrames: 0, totalFrames: null },
  { id: "calm", name: "Entspannt", description: "Ruhig & reduziert", file: "/music/calm.wav", introFrames: 153600, totalFrames: 927072 },
  { id: "sus", name: "Dramatisch", description: "Minimalistische Spannung", file: "/music/sus.wav", introFrames: 1082400, totalFrames: 2255154 },
  { id: "saturday-night", name: "Gameshow", description: "Klassische Gameshow", file: "/music/saturday-night.wav", introFrames: 1312320, totalFrames: 3406080 },
] as const;

export type Soundtrack = (typeof SOUNDTRACKS)[number];
export type SoundtrackId = Soundtrack["id"];

export function getSoundtrack(id: string | null): Soundtrack {
  return SOUNDTRACKS.find(track => track.id === id) ?? SOUNDTRACKS[1];
}

/** An intro plays once; the browser's audio engine then repeats the exact loop region.
 * Temporary pauses (final question, video clips) preserve the playback position.
 */
export class QuizLoopAudio {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private loading: Promise<AudioBuffer> | null = null;
  private source: AudioBufferSourceNode | null = null;
  private abort = new AbortController();
  private offset = 0;
  private startedAt = 0;
  private revision = 0;
  private requested = false;
  private disposed = false;
  private level = 0.3;

  private legacyAudio: HTMLAudioElement | null = null;

  constructor(private readonly track: Soundtrack) {
    if (track.id === "wwm") {
      this.legacyAudio = new Audio(track.file);
      this.legacyAudio.loop = true;
      this.legacyAudio.volume = this.level;
    }
  }

  get paused() { return !this.requested; }
  get volume() { return this.level; }
  set volume(value: number) {
    this.level = Math.max(0, Math.min(1, value));
    if (this.legacyAudio) this.legacyAudio.volume = this.level;
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(this.level, this.context.currentTime, 0.015);
    }
  }

  private loopStart(buffer: AudioBuffer) {
    return Math.round(this.track.introFrames * buffer.sampleRate / SOURCE_RATE) / buffer.sampleRate;
  }

  private normalizeOffset(time: number, buffer: AudioBuffer) {
    const start = this.loopStart(buffer);
    const end = buffer.duration;
    return time < end ? time : start + (time - start) % (end - start);
  }

  private load(context: AudioContext): Promise<AudioBuffer> {
    if (this.buffer) return Promise.resolve(this.buffer);
    if (!this.loading) {
      this.loading = (async () => {
        const response = await fetch(this.track.file, { signal: this.abort.signal });
        if (!response.ok) throw new Error("Soundtrack konnte nicht geladen werden: " + response.status);
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        const expected = this.track.totalFrames === null ? null : this.track.totalFrames / SOURCE_RATE;
        if (expected !== null && Math.abs(buffer.duration - expected) > 2 / buffer.sampleRate) {
          throw new Error("Soundtrack-Datei stimmt nicht mit den Loop-Punkten überein.");
        }
        if (!this.disposed) this.buffer = buffer;
        return buffer;
      })().finally(() => { this.loading = null; });
    }
    return this.loading;
  }

  async play(): Promise<void> {
    if (this.disposed || this.requested) return;
    this.requested = true;
    const revision = ++this.revision;
    try {
      if (this.legacyAudio) {
        await this.legacyAudio.play();
        return;
      }
      // Resume within the user's gesture, before awaiting the network.
      if (!this.context) {
        this.context = new AudioContext();
        this.gain = this.context.createGain();
        this.gain.gain.value = this.level;
        this.gain.connect(this.context.destination);
      }
      const context = this.context;
      const resume = context.state === "running" ? Promise.resolve() : context.resume();
      const [buffer] = await Promise.all([this.load(context), resume]);
      if (revision !== this.revision || this.disposed || !this.requested) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = this.loopStart(buffer);
      source.loopEnd = buffer.duration;
      source.connect(this.gain!);
      this.offset = this.normalizeOffset(this.offset, buffer);
      this.startedAt = context.currentTime;
      source.start(0, this.offset);
      this.source = source;
    } catch (error) {
      if (revision !== this.revision || this.disposed) return;
      this.requested = false;
      throw error;
    }
  }

  pause() {
    this.requested = false;
    ++this.revision;
    this.legacyAudio?.pause();
    if (this.source && this.context && this.buffer) {
      this.offset = this.normalizeOffset(this.offset + this.context.currentTime - this.startedAt, this.buffer);
      this.source.stop();
      this.source.disconnect();
      this.source = null;
    }
  }

  dispose() {
    this.pause();
    this.disposed = true;
    this.abort.abort();
    if (this.legacyAudio) {
      this.legacyAudio.removeAttribute("src");
      this.legacyAudio.load();
      this.legacyAudio = null;
    }
    this.buffer = null;
    this.gain?.disconnect();
    if (this.context && this.context.state !== "closed") void this.context.close().catch(() => {});
    this.context = null;
    this.gain = null;
  }
}
