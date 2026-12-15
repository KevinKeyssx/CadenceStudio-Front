import { extractWaveformPeaks } from '../lib/audio';
import type { DecodedAudioResult } from '../lib/types';
import type { GeneratedMusicModule } from './horizonte-ambiental';

async function synthesizeAscensoCinematico(): Promise<DecodedAudioResult> {
	const duration: number = 24;
	const sampleRate: number = 44100;
	const offline: OfflineAudioContext = new OfflineAudioContext( 2, duration * sampleRate, sampleRate );

	const masterGain: GainNode = offline.createGain();
	masterGain.gain.setValueAtTime( 0.62, 0 );
	masterGain.connect( offline.destination );

	const stringFilter: BiquadFilterNode = offline.createBiquadFilter();
	stringFilter.type = 'lowpass';
	stringFilter.frequency.setValueAtTime( 650, 0 );
	stringFilter.frequency.linearRampToValueAtTime( 2400, duration * 0.78 );
	stringFilter.frequency.linearRampToValueAtTime( 1100, duration );
	stringFilter.Q.setValueAtTime( 1.1, 0 );
	stringFilter.connect( masterGain );

	// Epic cinematic progression: Am -> F -> C -> G
	const chords: number[][] = [
		[ 110.0, 220.0, 261.63, 329.63, 440.0 ],
		[ 87.31, 174.61, 220.0, 261.63, 349.23 ],
		[ 130.81, 196.0, 261.63, 329.63, 392.0 ],
		[ 98.0, 196.0, 246.94, 293.66, 392.0 ],
	];

	const chordLen: number = 3.0;
	const totalChords: number = Math.floor( duration / chordLen );

	for ( let c = 0; c < totalChords; c++ ) {
		const startT: number = c * chordLen;
		const notes: number[] = chords[ c % chords.length ];
		const intensity: number = 0.72 + ( c / Math.max( 1, totalChords - 1 ) ) * 0.35;

		const sub: OscillatorNode = offline.createOscillator();
		const subGain: GainNode = offline.createGain();
		sub.type = 'sine';
		sub.frequency.setValueAtTime( notes[ 0 ] * 0.5, startT );
		subGain.gain.setValueAtTime( 0.0001, startT );
		subGain.gain.linearRampToValueAtTime( 0.22 * intensity, startT + 0.35 );
		subGain.gain.setValueAtTime( 0.19 * intensity, startT + chordLen - 0.4 );
		subGain.gain.linearRampToValueAtTime( 0.0001, startT + chordLen + 0.1 );
		sub.connect( subGain );
		subGain.connect( masterGain );
		sub.start( startT );
		sub.stop( startT + chordLen + 0.15 );

		notes.forEach( ( freq: number, idx: number ): void => {
			const detunes: number[] = [ -7, 7 ];
			detunes.forEach( ( detuneVal: number ): void => {
				const osc: OscillatorNode = offline.createOscillator();
				const g: GainNode = offline.createGain();
				osc.type = 'sawtooth';
				osc.frequency.setValueAtTime( freq, startT );
				osc.detune.setValueAtTime( detuneVal, startT );

				const amp: number = ( idx === 0 ? 0.055 : 0.036 ) * intensity;
				g.gain.setValueAtTime( 0.0001, startT );
				g.gain.linearRampToValueAtTime( amp, startT + 0.65 );
				g.gain.setValueAtTime( amp * 0.9, startT + chordLen - 0.5 );
				g.gain.linearRampToValueAtTime( 0.0001, startT + chordLen + 0.2 );

				osc.connect( g );
				g.connect( stringFilter );
				osc.start( startT );
				osc.stop( startT + chordLen + 0.25 );
			} );
		} );

		const steps: number = 8;
		const stepDur: number = chordLen / steps;
		for ( let s = 0; s < steps; s++ ) {
			const t: number = startT + s * stepDur;
			const noteFreq: number = notes[ s % notes.length ] * 2;
			const osc: OscillatorNode = offline.createOscillator();
			const g: GainNode = offline.createGain();
			osc.type = 'triangle';
			osc.frequency.setValueAtTime( noteFreq, t );

			g.gain.setValueAtTime( 0.0001, t );
			g.gain.linearRampToValueAtTime( 0.068 * intensity, t + 0.02 );
			g.gain.exponentialRampToValueAtTime( 0.0008, t + stepDur * 0.92 );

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

export const ascensoCinematicoTrack: GeneratedMusicModule = {
	meta		: {
		id			: 'ascenso-cinematico',
		label		: 'Ascenso Cinemático',
		shortDesc	: 'Bajos profundos y cuerdas amplias',
		fileName	: 'Ascenso Cinemático.wav',
		kind		: 'generated',
	},
	generate	: synthesizeAscensoCinematico,
};
