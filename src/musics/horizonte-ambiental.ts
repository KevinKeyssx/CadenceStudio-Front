import { extractWaveformPeaks } from '../lib/audio';
import type { DecodedAudioResult, MusicLibraryTrack } from '../lib/types';

export interface GeneratedMusicModule {
	meta		: MusicLibraryTrack;
	generate	: () => Promise<DecodedAudioResult>;
}

async function synthesizeHorizonteAmbiental(): Promise<DecodedAudioResult> {
	const duration: number = 24;
	const sampleRate: number = 44100;
	const offline: OfflineAudioContext = new OfflineAudioContext( 2, duration * sampleRate, sampleRate );

	const masterGain: GainNode = offline.createGain();
	masterGain.gain.setValueAtTime( 0.65, 0 );
	masterGain.connect( offline.destination );

	const filter: BiquadFilterNode = offline.createBiquadFilter();
	filter.type = 'lowpass';
	filter.frequency.setValueAtTime( 1650, 0 );
	filter.Q.setValueAtTime( 0.8, 0 );
	filter.connect( masterGain );

	// Warm cinema chords (Dmaj9 -> Bm9 -> Gmaj7 -> Asus4)
	const chords: number[][] = [
		[ 146.83, 220.0, 277.18, 329.63, 369.99 ],
		[ 123.47, 185.0, 246.94, 293.66, 369.99 ],
		[ 98.0, 196.0, 246.94, 293.66, 369.99 ],
		[ 110.0, 220.0, 293.66, 329.63, 440.0 ],
	];

	const chordLen: number = 3.0;
	const totalChords: number = Math.floor( duration / chordLen );

	for ( let c = 0; c < totalChords; c++ ) {
		const startT: number = c * chordLen;
		const notes: number[] = chords[ c % chords.length ];

		notes.forEach( ( freq: number, idx: number ): void => {
			const osc: OscillatorNode = offline.createOscillator();
			const g: GainNode = offline.createGain();
			osc.type = idx === 0 ? 'triangle' : 'sine';
			osc.frequency.setValueAtTime( freq, startT );
			osc.detune.setValueAtTime( ( idx - 2 ) * 4, startT );

			const peakAmp: number = idx === 0 ? 0.14 : 0.085;
			g.gain.setValueAtTime( 0.0001, startT );
			g.gain.linearRampToValueAtTime( peakAmp, startT + 0.45 );
			g.gain.setValueAtTime( peakAmp * 0.85, startT + chordLen - 0.55 );
			g.gain.linearRampToValueAtTime( 0.0001, startT + chordLen + 0.15 );

			osc.connect( g );
			g.connect( filter );
			osc.start( startT );
			osc.stop( startT + chordLen + 0.2 );
		} );

		const steps: number = 6;
		const stepDur: number = chordLen / steps;
		for ( let s = 0; s < steps; s++ ) {
			const t: number = startT + s * stepDur;
			const noteFreq: number = notes[ ( s + 1 ) % notes.length ] * 2;
			const osc: OscillatorNode = offline.createOscillator();
			const g: GainNode = offline.createGain();
			osc.type = 'sine';
			osc.frequency.setValueAtTime( noteFreq, t );

			g.gain.setValueAtTime( 0.0001, t );
			g.gain.linearRampToValueAtTime( 0.075, t + 0.025 );
			g.gain.exponentialRampToValueAtTime( 0.0008, t + stepDur * 0.9 );

			osc.connect( g );
			g.connect( masterGain );
			osc.start( t );
			osc.stop( t + stepDur );
		}
	}

	const rendered: AudioBuffer = await offline.startRendering();
	const peaks: number[] = extractWaveformPeaks( rendered, 220 );

	return {
		buffer		: rendered,
		peaks		: peaks,
		duration	: rendered.duration,
	};
}

export const horizonteAmbientalTrack: GeneratedMusicModule = {
	meta		: {
		id			: 'horizonte-ambiental',
		label		: 'Horizonte Ambiental',
		shortDesc	: 'Pad cálido y arpegio suave',
		fileName	: 'Horizonte Ambiental.wav',
		kind		: 'generated',
	},
	generate	: synthesizeHorizonteAmbiental,
};
