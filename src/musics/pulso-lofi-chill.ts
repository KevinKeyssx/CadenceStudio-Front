import { extractWaveformPeaks } from '../lib/audio';
import type { DecodedAudioResult } from '../lib/types';
import type { GeneratedMusicModule } from './horizonte-ambiental';

async function synthesizePulsoLofiChill(): Promise<DecodedAudioResult> {
	const duration: number = 24;
	const sampleRate: number = 44100;
	const offline: OfflineAudioContext = new OfflineAudioContext( 2, duration * sampleRate, sampleRate );

	const masterGain: GainNode = offline.createGain();
	masterGain.gain.setValueAtTime( 0.68, 0 );
	masterGain.connect( offline.destination );

	const warmFilter: BiquadFilterNode = offline.createBiquadFilter();
	warmFilter.type = 'lowpass';
	warmFilter.frequency.setValueAtTime( 1450, 0 );
	warmFilter.Q.setValueAtTime( 0.7, 0 );
	warmFilter.connect( masterGain );

	const noiseBuffer: AudioBuffer = offline.createBuffer( 1, Math.floor( sampleRate * 0.12 ), sampleRate );
	const noiseData: Float32Array = noiseBuffer.getChannelData( 0 );
	for ( let i = 0; i < noiseData.length; i++ ) {
		noiseData[ i ] = Math.random() * 2 - 1;
	}

	// Jazzy Lo-Fi progression: Cmaj7 -> Am7 -> Dm9 -> G13
	const chords: number[][] = [
		[ 130.81, 196.0, 246.94, 293.66, 329.63 ],
		[ 110.0, 196.0, 261.63, 329.63, 392.0 ],
		[ 146.83, 220.0, 261.63, 329.63, 349.23 ],
		[ 98.0, 196.0, 246.94, 329.63, 349.23 ],
	];

	const bpm: number = 80;
	const beatDur: number = 60 / bpm;
	const barDur: number = beatDur * 4;
	const totalBars: number = Math.floor( duration / barDur );

	for ( let bar = 0; bar < totalBars; bar++ ) {
		const barStart: number = bar * barDur;
		const notes: number[] = chords[ bar % chords.length ];

		const hitOffsets: number[] = [ 0, beatDur * 2.5 ];
		hitOffsets.forEach( ( offset: number, hitIdx: number ): void => {
			const t: number = barStart + offset;
			const chordDur: number = hitIdx === 0 ? beatDur * 2.3 : beatDur * 1.45;
			notes.forEach( ( freq: number, idx: number ): void => {
				const osc: OscillatorNode = offline.createOscillator();
				const g: GainNode = offline.createGain();
				osc.type = idx === 0 ? 'triangle' : 'sine';
				osc.frequency.setValueAtTime( freq, t );
				osc.detune.setValueAtTime( ( idx - 2 ) * 5, t );

				const peak: number = idx === 0 ? 0.14 : 0.075;
				g.gain.setValueAtTime( 0.0001, t );
				g.gain.linearRampToValueAtTime( peak, t + 0.03 );
				g.gain.exponentialRampToValueAtTime( 0.001, t + chordDur );

				osc.connect( g );
				g.connect( warmFilter );
				osc.start( t );
				osc.stop( t + chordDur + 0.04 );
			} );
		} );

		const bassOsc: OscillatorNode = offline.createOscillator();
		const bassGain: GainNode = offline.createGain();
		bassOsc.type = 'sine';
		bassOsc.frequency.setValueAtTime( notes[ 0 ] * 0.5, barStart );
		bassGain.gain.setValueAtTime( 0.0001, barStart );
		bassGain.gain.linearRampToValueAtTime( 0.2, barStart + 0.04 );
		bassGain.gain.exponentialRampToValueAtTime( 0.001, barStart + barDur * 0.92 );
		bassOsc.connect( bassGain );
		bassGain.connect( masterGain );
		bassOsc.start( barStart );
		bassOsc.stop( barStart + barDur );

		for ( let step = 0; step < 8; step++ ) {
			const swing: number = step % 2 === 1 ? 0.025 : 0;
			const t: number = barStart + step * ( beatDur / 2 ) + swing;

			if ( step === 0 || step === 5 ) {
				const kickOsc: OscillatorNode = offline.createOscillator();
				const kickGain: GainNode = offline.createGain();
				kickOsc.type = 'sine';
				kickOsc.frequency.setValueAtTime( 115, t );
				kickOsc.frequency.exponentialRampToValueAtTime( 42, t + 0.14 );
				kickGain.gain.setValueAtTime( 0.26, t );
				kickGain.gain.exponentialRampToValueAtTime( 0.001, t + 0.2 );
				kickOsc.connect( kickGain );
				kickGain.connect( masterGain );
				kickOsc.start( t );
				kickOsc.stop( t + 0.22 );
			}

			if ( step === 2 || step === 6 ) {
				const snare: AudioBufferSourceNode = offline.createBufferSource();
				snare.buffer = noiseBuffer;
				const bp: BiquadFilterNode = offline.createBiquadFilter();
				bp.type = 'bandpass';
				bp.frequency.setValueAtTime( 1600, t );
				bp.Q.setValueAtTime( 0.9, t );
				const sg: GainNode = offline.createGain();
				sg.gain.setValueAtTime( 0.09, t );
				sg.gain.exponentialRampToValueAtTime( 0.001, t + 0.11 );
				snare.connect( bp );
				bp.connect( sg );
				sg.connect( masterGain );
				snare.start( t );
			}

			const hat: AudioBufferSourceNode = offline.createBufferSource();
			hat.buffer = noiseBuffer;
			const hp: BiquadFilterNode = offline.createBiquadFilter();
			hp.type = 'highpass';
			hp.frequency.setValueAtTime( 6500, t );
			const hg: GainNode = offline.createGain();
			const hatAmp: number = step % 2 === 0 ? 0.032 : 0.018;
			hg.gain.setValueAtTime( hatAmp, t );
			hg.gain.exponentialRampToValueAtTime( 0.0005, t + 0.045 );
			hat.connect( hp );
			hp.connect( hg );
			hg.connect( masterGain );
			hat.start( t );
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

export const pulsoLofiChillTrack: GeneratedMusicModule = {
	meta		: {
		id			: 'pulso-lofi-chill',
		label		: 'Pulso Lo-Fi Chill',
		shortDesc	: 'Acordes jazzy con ritmo relajado',
		fileName	: 'Pulso Lo-Fi Chill.wav',
		kind		: 'generated',
	},
	generate	: synthesizePulsoLofiChill,
};
