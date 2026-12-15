import type { AudioTrackState, DecodedAudioResult } from './types';

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 220): number[] {
  const channelData = buffer.getChannelData(0);
  const channelData2 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const blockSize = Math.max(1, Math.floor(channelData.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    let sumSq = 0;
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 128));
    let count = 0;

    for (let j = start; j < end; j += step) {
      let sample = Math.abs(channelData[j]);
      if (channelData2) {
        sample = (sample + Math.abs(channelData2[j])) * 0.5;
      }
      if (sample > peak) peak = sample;
      sumSq += sample * sample;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const combined = peak * 0.55 + rms * 0.45;
    if (combined > maxPeak) maxPeak = combined;
    peaks.push(combined);
  }

  return peaks.map((v) => Math.max(0.06, Math.min(1, v / maxPeak)));
}

export async function decodeAudioBuffer( arrayBuffer: ArrayBuffer ): Promise<DecodedAudioResult> {
	const AudioCtx = window.AudioContext || ( window as unknown as { webkitAudioContext: typeof AudioContext } ).webkitAudioContext;
	const ctx: AudioContext = new AudioCtx();
	try {
		const decoded: AudioBuffer = await ctx.decodeAudioData( arrayBuffer );
		const peaks: number[] = extractWaveformPeaks( decoded, 220 );
		return {
			buffer		: decoded,
			peaks		: peaks,
			duration	: decoded.duration,
		};
	} finally {
		await ctx.close();
	}
}

export async function decodeAudioFile( file: File ): Promise<DecodedAudioResult> {
	const arrayBuffer: ArrayBuffer = await file.arrayBuffer();
	return decodeAudioBuffer( arrayBuffer );
}

export async function decodeAudioUrl( url: string ): Promise<DecodedAudioResult> {
	const response: Response = await fetch( url );
	if ( !response.ok ) {
		throw new Error( `No se pudo cargar el audio: ${response.statusText}` );
	}
	const arrayBuffer: ArrayBuffer = await response.arrayBuffer();
	return decodeAudioBuffer( arrayBuffer );
}

/**
 * Real-time Web Audio preview player synchronized with the slideshow timeline.
 */
export class AudioPreviewEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private isRunning = false;

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public start(track: AudioTrackState, timelineTimeSec: number, onEnded?: () => void): void {
    this.stop();

    const clipDuration = Math.max(0.1, track.trimEnd - track.trimStart);
    if (!track.loop && timelineTimeSec >= clipDuration) {
      onEnded?.();
      return;
    }

    const ctx = this.ensureContext();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();

    source.buffer = track.buffer;
    source.loop = track.loop;
    source.loopStart = track.trimStart;
    source.loopEnd = Math.min(track.buffer.duration, track.trimEnd);

    const effectiveVol = track.muted ? 0 : track.volume;
    gain.gain.setValueAtTime(effectiveVol, ctx.currentTime);

    source.connect(gain);
    gain.connect(ctx.destination);

    const offsetWithinClip = track.loop
      ? ((timelineTimeSec % clipDuration) + clipDuration) % clipDuration
      : Math.min(clipDuration, Math.max(0, timelineTimeSec));

    const startOffset = track.trimStart + offsetWithinClip;

    source.onended = () => {
      if (this.source === source) {
        this.isRunning = false;
        this.source = null;
        onEnded?.();
      }
    };

    if (track.loop) {
      source.start(0, startOffset);
    } else {
      const remaining = Math.max(0.01, track.trimEnd - startOffset);
      source.start(0, startOffset, remaining);
    }

    this.source = source;
    this.gainNode = gain;
    this.isRunning = true;
  }

  public updateVolume(volume: number, muted: boolean): void {
    if (!this.ctx || !this.gainNode || !this.isRunning) return;
    const target = muted ? 0 : volume;
    this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public stop(): void {
    if (this.source) {
      try {
        this.source.stop();
        this.source.disconnect();
      } catch {
        // Already stopped
      }
      this.source = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore
      }
      this.gainNode = null;
    }
    this.isRunning = false;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

/**
 * Schedules the exact trimmed, looped, volume-scaled, faded background audio onto a
 * MediaStreamAudioDestinationNode for Video Export muxing.
 */
export function scheduleExportAudio(
  audioCtx: AudioContext,
  track: AudioTrackState,
  totalVideoDuration: number
): { stream: MediaStream; stop: () => void } {
  const dest = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  const gain = audioCtx.createGain();

  source.buffer = track.buffer;
  const trimStart = Math.max(0, Math.min(track.buffer.duration - 0.1, track.trimStart));
  const trimEnd = Math.max(trimStart + 0.1, Math.min(track.buffer.duration, track.trimEnd));
  const clipDuration = trimEnd - trimStart;

  source.loop = track.loop;
  source.loopStart = trimStart;
  source.loopEnd = trimEnd;

  const now = audioCtx.currentTime;
  const targetVol = track.muted ? 0 : track.volume;
  const playDuration = track.loop ? totalVideoDuration : Math.min(totalVideoDuration, clipDuration);

  // Fade-in & fade-out shaping
  const fadeInDur = track.fadeIn ? Math.min(0.8, playDuration * 0.25) : 0;
  const fadeOutDur = track.fadeOut ? Math.min(1.0, playDuration * 0.25) : 0;

  if (fadeInDur > 0 && targetVol > 0) {
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVol, now + fadeInDur);
  } else {
    gain.gain.setValueAtTime(targetVol, now);
  }

  if (fadeOutDur > 0 && targetVol > 0 && playDuration > fadeOutDur) {
    gain.gain.setValueAtTime(targetVol, now + playDuration - fadeOutDur);
    gain.gain.linearRampToValueAtTime(0.0001, now + playDuration);
  }

  source.connect(gain);
  gain.connect(dest);

  if (track.loop) {
    source.start(now, trimStart, playDuration);
  } else {
    source.start(now, trimStart, playDuration);
  }

  return {
    stream: dest.stream,
    stop: () => {
      try {
        source.stop();
        source.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    },
  };
}
