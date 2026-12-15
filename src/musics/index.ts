import { decodeAudioUrl } from '../lib/audio';
import type { DecodedAudioResult, MusicLibraryTrack } from '../lib/types';
import { ascensoCinematicoTrack } from './ascenso-cinematico';
import { horizonteAmbientalTrack, type GeneratedMusicModule } from './horizonte-ambiental';
import { pulsoLofiChillTrack } from './pulso-lofi-chill';

export interface LoadedMusicTrack extends DecodedAudioResult {
	trackId		: string;
	fileName	: string;
}

interface AudioFileEntry {
	meta	: MusicLibraryTrack;
	url		: string;
}

const GENERATED_MODULES: GeneratedMusicModule[] = [
	horizonteAmbientalTrack,
	pulsoLofiChillTrack,
	ascensoCinematicoTrack,
];

// Automatically discovers any real audio file placed in src/musics/
const rawAudioFiles: Record<string, string> = import.meta.glob<string>(
	'./*.{mp3,wav,ogg,m4a,opus,aac,flac,webm,MP3,WAV,OGG,M4A,OPUS,AAC,FLAC,WEBM}',
	{
		eager	: true,
		query	: '?url',
		import	: 'default',
	}
);

function formatTrackLabel( fileName: string ): string {
	const withoutExt: string = fileName.replace( /\.[^.]+$/, '' );
	return withoutExt
		.replace( /([a-z])([A-Z])/g, '$1 $2' )
		.replace( /[-_]+/g, ' ' )
		.replace( /\s+/g, ' ' )
		.trim()
		.replace( /\b\w/g, ( char: string ): string => char.toUpperCase() );
}

function getFileExtensionUpper( fileName: string ): string {
	const match: RegExpMatchArray | null = fileName.match( /\.([^.]+)$/ );
	return match ? match[ 1 ].toUpperCase() : 'AUDIO';
}

const FILE_ENTRIES: AudioFileEntry[] = Object.entries( rawAudioFiles )
	.sort( ( [ pathA ], [ pathB ] ): number => pathA.localeCompare( pathB ) )
	.map( ( [ relativePath, assetUrl ] ): AudioFileEntry => {
		const fileName: string = relativePath.replace( /^\.\//, '' );
		const ext: string = getFileExtensionUpper( fileName );
		const id: string = `file:${fileName}`;
		return {
			url		: assetUrl,
			meta	: {
				id			: id,
				label		: formatTrackLabel( fileName ),
				shortDesc	: `Archivo de audio (${ext})`,
				fileName	: fileName,
				kind		: 'file',
			},
		};
	} );

// Unified music library: real audio files + generated .ts tracks treated identically
export const MUSIC_LIBRARY: MusicLibraryTrack[] = [
	...FILE_ENTRIES.map( ( entry: AudioFileEntry ): MusicLibraryTrack => entry.meta ),
	...GENERATED_MODULES.map( ( mod: GeneratedMusicModule ): MusicLibraryTrack => mod.meta ),
];

export async function loadMusicLibraryTrack( trackId: string ): Promise<LoadedMusicTrack> {
	const fileEntry: AudioFileEntry | undefined = FILE_ENTRIES.find(
		( entry: AudioFileEntry ): boolean => entry.meta.id === trackId
	);
	if ( fileEntry ) {
		const decoded: DecodedAudioResult = await decodeAudioUrl( fileEntry.url );
		return {
			trackId		: fileEntry.meta.id,
			fileName	: fileEntry.meta.fileName,
			buffer		: decoded.buffer,
			peaks		: decoded.peaks,
			duration	: decoded.duration,
		};
	}

	const generatedMod: GeneratedMusicModule =
		GENERATED_MODULES.find( ( mod: GeneratedMusicModule ): boolean => mod.meta.id === trackId ) ??
		GENERATED_MODULES[ 0 ];

	const decoded: DecodedAudioResult = await generatedMod.generate();
	return {
		trackId		: generatedMod.meta.id,
		fileName	: generatedMod.meta.fileName,
		buffer		: decoded.buffer,
		peaks		: decoded.peaks,
		duration	: decoded.duration,
	};
}
