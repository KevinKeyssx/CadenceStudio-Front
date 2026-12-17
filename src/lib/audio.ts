import {
	getPlaylistTimeline,
	type AudioPlaylistConfig,
	type AudioTrackState,
	type DecodedAudioResult,
	type PlaylistTimeline,
	type PlaylistTimelineEntry,
} from './types';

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

export async function decodePlaylistAudioFile(
	file: File,
	sharedCtx: AudioContext
): Promise<{ buffer: AudioBuffer; duration: number }> {
	const arrayBuffer: ArrayBuffer = await file.arrayBuffer();
	const decoded: AudioBuffer = await sharedCtx.decodeAudioData( arrayBuffer );
	return {
		buffer		: decoded,
		duration	: decoded.duration,
	};
}

export function createAudioContext(): AudioContext {
	const AudioCtx =
		window.AudioContext ||
		( window as unknown as { webkitAudioContext: typeof AudioContext } ).webkitAudioContext;
	return new AudioCtx();
}

export async function decodeAudioUrl( url: string ): Promise<DecodedAudioResult> {
	const response: Response = await fetch( url );
	if ( !response.ok ) {
		throw new Error( `No se pudo cargar el audio: ${response.statusText}` );
	}
	const arrayBuffer: ArrayBuffer = await response.arrayBuffer();
	return decodeAudioBuffer( arrayBuffer );
}

interface ScheduledPlaylistHandle {
	stop	: () => void;
}

function schedulePlaylistWindow(
	ctx: AudioContext,
	masterGain: GainNode,
	playlist: AudioPlaylistConfig,
	offsetInCycle: number,
	maxDurationSec: number | null,
	onCycleEnd?: () => void
): ScheduledPlaylistHandle {
	const timeline: PlaylistTimeline = getPlaylistTimeline( playlist );
	if ( timeline.entries.length === 0 || timeline.totalDuration <= 0 ) {
		return { stop: (): void => {} };
	}

	const now: number = ctx.currentTime;
	const activeSources: AudioBufferSourceNode[] = [];
	const activeNodes: AudioNode[] = [];
	const baseTransDur: number = Math.max( 0.3, Math.min( 6, playlist.transitionDuration ) );
	let cancelled: boolean = false;
	let lastSource: AudioBufferSourceNode | null = null;

	const scheduleEntry = ( entry: PlaylistTimelineEntry, cycleOffset: number ): void => {
		const entryStart: number = cycleOffset + entry.startOffset;
		const entryEnd: number = cycleOffset + entry.endOffset;

		if ( entryEnd <= offsetInCycle + 0.02 ) return;
		if ( maxDurationSec !== null && entryStart >= offsetInCycle + maxDurationSec ) return;

		const bufferOffset: number = Math.max( 0, offsetInCycle - entryStart );
		const when: number = now + Math.max( 0, entryStart - offsetInCycle );
		const remainingInTrack: number = Math.max( 0.02, entry.track.duration - bufferOffset );
		const playLen: number =
			maxDurationSec !== null
				? Math.min( remainingInTrack, Math.max( 0.02, offsetInCycle + maxDurationSec - ( entryStart + bufferOffset ) ) )
				: remainingInTrack;

		const source: AudioBufferSourceNode = ctx.createBufferSource();
		source.buffer = entry.track.buffer;

		const trackGain: GainNode = ctx.createGain();
		const needsFilter: boolean =
			entry.inTransition === 'lowpass-sweep' || entry.outTransition === 'lowpass-sweep';
		const filterNode: BiquadFilterNode | null = needsFilter ? ctx.createBiquadFilter() : null;

		if ( filterNode ) {
			filterNode.type = 'lowpass';
			filterNode.Q.setValueAtTime( 1.2, when );
			filterNode.frequency.setValueAtTime( 18000, when );
		}

		// Fade-in shaping
		const fadeInDur: number =
			entry.inTransition === 'crossfade' || entry.inTransition === 'lowpass-sweep'
				? entry.overlapIn
				: entry.inTransition === 'fade-silence'
					? Math.min( baseTransDur * 0.5, entry.track.duration * 0.25 )
					: 0;

		if ( fadeInDur > 0.05 && bufferOffset < fadeInDur ) {
			const remainingIn: number = fadeInDur - bufferOffset;
			const startLevel: number = Math.max( 0.001, bufferOffset / fadeInDur );
			trackGain.gain.setValueAtTime( startLevel, when );
			trackGain.gain.linearRampToValueAtTime( 1, when + remainingIn );

			if ( filterNode && entry.inTransition === 'lowpass-sweep' ) {
				const startFreq: number = 320 + ( bufferOffset / fadeInDur ) * ( 18000 - 320 );
				filterNode.frequency.setValueAtTime( startFreq, when );
				filterNode.frequency.exponentialRampToValueAtTime( 18000, when + remainingIn );
			}
		} else {
			trackGain.gain.setValueAtTime( 1, when );
		}

		// Fade-out shaping
		const isLastWithoutLoop: boolean =
			!playlist.loop &&
			entry === timeline.entries[ timeline.entries.length - 1 ] &&
			cycleOffset === 0;
		const fadeOutDur: number = isLastWithoutLoop
			? 0
			: entry.outTransition === 'crossfade' || entry.outTransition === 'lowpass-sweep'
				? entry.overlapOut
				: entry.outTransition === 'fade-silence'
					? Math.min( baseTransDur * 0.5, entry.track.duration * 0.25 )
					: 0;

		if ( fadeOutDur > 0.05 && playLen > 0.05 ) {
			const trackEndWhen: number = when + remainingInTrack;
			const fadeOutStartWhen: number = Math.max( when, trackEndWhen - fadeOutDur );
			if ( fadeOutStartWhen < when + playLen ) {
				trackGain.gain.setValueAtTime( 1, fadeOutStartWhen );
				trackGain.gain.linearRampToValueAtTime( 0.0001, trackEndWhen );

				if ( filterNode && entry.outTransition === 'lowpass-sweep' ) {
					filterNode.frequency.setValueAtTime( 18000, fadeOutStartWhen );
					filterNode.frequency.exponentialRampToValueAtTime( 280, trackEndWhen );
				}
			}
		}

		if ( filterNode ) {
			source.connect( filterNode );
			filterNode.connect( trackGain );
			activeNodes.push( filterNode );
		} else {
			source.connect( trackGain );
		}
		trackGain.connect( masterGain );
		activeNodes.push( trackGain );

		source.start( when, bufferOffset, playLen );
		activeSources.push( source );
		lastSource = source;
	};

	if ( maxDurationSec !== null ) {
		const cyclesNeeded: number = playlist.loop
			? Math.ceil( ( offsetInCycle + maxDurationSec ) / timeline.totalDuration ) + 1
			: 1;
		for ( let c = 0; c < cyclesNeeded; c++ ) {
			const cycleOffset: number = c * timeline.totalDuration;
			for ( const entry of timeline.entries ) {
				scheduleEntry( entry, cycleOffset );
			}
		}
	} else {
		for ( const entry of timeline.entries ) {
			scheduleEntry( entry, 0 );
		}
		if ( lastSource ) {
			( lastSource as AudioBufferSourceNode ).onended = (): void => {
				if ( !cancelled ) {
					onCycleEnd?.();
				}
			};
		}
	}

	return {
		stop	: (): void => {
			cancelled = true;
			for ( const src of activeSources ) {
				try {
					src.onended = null;
					src.stop();
					src.disconnect();
				} catch {
					// Already stopped
				}
			}
			for ( const node of activeNodes ) {
				try {
					node.disconnect();
				} catch {
					// Ignore
				}
			}
		},
	};
}

/**
 * Real-time Web Audio preview player synchronized with the slideshow timeline.
 */
export class AudioPreviewEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private playlistHandle: ScheduledPlaylistHandle | null = null;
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

  public startPlaylist(
    playlist: AudioPlaylistConfig,
    timelineTimeSec: number,
    onEnded?: () => void
  ): void {
    this.stop();

    const timeline: PlaylistTimeline = getPlaylistTimeline( playlist );
    if ( timeline.entries.length === 0 || timeline.totalDuration <= 0 ) {
      onEnded?.();
      return;
    }

    if ( !playlist.loop && timelineTimeSec >= timeline.totalDuration ) {
      onEnded?.();
      return;
    }

    const ctx: AudioContext = this.ensureContext();
    const masterGain: GainNode = ctx.createGain();
    const effectiveVol: number = playlist.muted ? 0 : playlist.volume;
    masterGain.gain.setValueAtTime( effectiveVol, ctx.currentTime );
    masterGain.connect( ctx.destination );

    const startOffset: number = playlist.loop
      ? ( ( timelineTimeSec % timeline.totalDuration ) + timeline.totalDuration ) % timeline.totalDuration
      : Math.max( 0, Math.min( timeline.totalDuration, timelineTimeSec ) );

    const launchCycle = ( offset: number ): void => {
      if ( !this.isRunning ) return;
      this.playlistHandle = schedulePlaylistWindow(
        ctx,
        masterGain,
        playlist,
        offset,
        null,
        (): void => {
          if ( !this.isRunning ) return;
          if ( playlist.loop ) {
            launchCycle( 0 );
          } else {
            this.isRunning = false;
            this.playlistHandle = null;
            onEnded?.();
          }
        }
      );
    };

    this.gainNode = masterGain;
    this.isRunning = true;
    launchCycle( startOffset );
  }

  public updateVolume(volume: number, muted: boolean): void {
    if (!this.ctx || !this.gainNode || !this.isRunning) return;
    const target = muted ? 0 : volume;
    this.gainNode.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public stop(): void {
    this.isRunning = false;
    if ( this.playlistHandle ) {
      this.playlistHandle.stop();
      this.playlistHandle = null;
    }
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

/**
 * Schedules a multi-track playlist with its configured audio transitions onto a
 * MediaStreamAudioDestinationNode for Video Export muxing.
 */
export function scheduleExportPlaylistAudio(
	audioCtx: AudioContext,
	playlist: AudioPlaylistConfig,
	totalVideoDuration: number
): { stream: MediaStream; stop: () => void } {
	const dest: MediaStreamAudioDestinationNode = audioCtx.createMediaStreamDestination();
	const masterGain: GainNode = audioCtx.createGain();
	const now: number = audioCtx.currentTime;
	const targetVol: number = playlist.muted ? 0 : playlist.volume;

	masterGain.gain.setValueAtTime( targetVol, now );
	if ( targetVol > 0 && totalVideoDuration > 1.2 ) {
		const fadeOutDur: number = Math.min( 1.0, totalVideoDuration * 0.15 );
		masterGain.gain.setValueAtTime( targetVol, now + totalVideoDuration - fadeOutDur );
		masterGain.gain.linearRampToValueAtTime( 0.0001, now + totalVideoDuration );
	}
	masterGain.connect( dest );

	const handle: ScheduledPlaylistHandle = schedulePlaylistWindow(
		audioCtx,
		masterGain,
		playlist,
		0,
		totalVideoDuration
	);

	return {
		stream	: dest.stream,
		stop	: (): void => {
			handle.stop();
			try {
				masterGain.disconnect();
			} catch {
				// Ignore
			}
		},
	};
}
