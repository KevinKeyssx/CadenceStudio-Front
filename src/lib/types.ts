export type AnimationId =
  | 'fade'
  | 'slide-left'
  | 'slide-up'
  | 'zoom-in'
  | 'zoom-out'
  | 'wipe-left'
  | 'circle-reveal'
  | 'rotate-scale'
  | 'split-blinds'
  | 'blur-dissolve';

export interface AnimationMeta {
  id: AnimationId;
  label: string;
  shortDesc: string;
  previewClass: string;
}

export type SequenceMode = 'ordered' | 'random';
export type AspectRatioId = '16:9' | '1:1' | '9:16' | '4:3';
export type FitMode = 'cover' | 'contain';
export type ExportFormat = 'video' | 'gif';
export type ExportResolution = '1080p' | '720p' | '480p';
export type MusicSourceKind = 'generated' | 'file';
export type AudioSourceMode = 'single' | 'playlist';
export type AudioTransitionId = 'crossfade' | 'fade-silence' | 'cut' | 'lowpass-sweep';

export interface AudioTransitionMeta {
	id			: AudioTransitionId;
	label		: string;
	shortDesc	: string;
}

export interface PlaylistTrackItem {
	id				: string;
	fileName		: string;
	buffer			: AudioBuffer;
	duration		: number;
	libraryTrackId?	: string;
	blobKey?		: string;
	sourceBlob?		: Blob;
}

export interface AudioPlaylistConfig {
	tracks				: PlaylistTrackItem[];
	orderMode			: SequenceMode;
	randomSeed			: number;
	transitionMode		: SequenceMode;
	selectedTransitions	: AudioTransitionId[];
	transitionDuration	: number;
	playAllFull			: boolean;
	volume				: number;
	muted				: boolean;
	loop				: boolean;
}

export interface PlaylistTimelineEntry {
	track			: PlaylistTrackItem;
	startOffset		: number;
	endOffset		: number;
	outTransition	: AudioTransitionId;
	overlapOut		: number;
	overlapIn		: number;
	inTransition	: AudioTransitionId | null;
}

export interface PlaylistTimeline {
	entries			: PlaylistTimelineEntry[];
	totalDuration	: number;
}

export interface MusicLibraryTrack {
	id			: string;
	label		: string;
	shortDesc	: string;
	fileName	: string;
	kind		: MusicSourceKind;
}

export interface DecodedAudioResult {
	buffer		: AudioBuffer;
	peaks		: number[];
	duration	: number;
}

export interface SlideItem {
  id: string;
  name: string;
  url: string;
  img: HTMLImageElement | null;
  width: number;
  height: number;
  loaded: boolean;
  error: boolean;
  isDefault?: boolean;
  blobKey?: string;
  sourceBlob?: Blob;
}

export interface AudioTrackState {
  fileName: string;
  buffer: AudioBuffer;
  peaks: number[];
  duration: number;
  trimStart: number;
  trimEnd: number;
  volume: number; // 0 to 1.5
  muted: boolean;
  loop: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
  lockToDuration: boolean;
  libraryTrackId?: string;
  blobKey?: string;
  sourceBlob?: Blob;
}

export interface RenderConfig {
  slideDuration: number; // seconds per slide
  transitionDuration: number; // seconds for transition
  selectedAnimations: AnimationId[];
  sequenceMode: SequenceMode;
  randomSeed: number;
  aspectRatio: AspectRatioId;
  fitMode: FitMode;
  ambientMotion: boolean;
  loopSlideshow: boolean;
  repeatSlidesToAudio: boolean;
  bgColor: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  filename: string;
  format: ExportFormat;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
}

export interface SerializedSlideItem {
	id			: string;
	name		: string;
	url?		: string;
	isDefault	: boolean;
	blobKey?	: string;
}

export interface SerializedAudioTrack {
	fileName		: string;
	trimStart		: number;
	trimEnd			: number;
	volume			: number;
	muted			: boolean;
	loop			: boolean;
	fadeIn			: boolean;
	fadeOut			: boolean;
	lockToDuration	: boolean;
	libraryTrackId?	: string;
	blobKey?		: string;
}

export interface SerializedPlaylistTrack {
	id				: string;
	fileName		: string;
	libraryTrackId?	: string;
	blobKey?		: string;
}

export interface SerializedAudioPlaylist {
	tracks				: SerializedPlaylistTrack[];
	orderMode			: SequenceMode;
	randomSeed			: number;
	transitionMode		: SequenceMode;
	selectedTransitions	: AudioTransitionId[];
	transitionDuration	: number;
	playAllFull			: boolean;
	volume				: number;
	muted				: boolean;
	loop				: boolean;
}

export interface SavedProjectRecord {
	id					: string;
	name				: string;
	createdAt			: number;
	updatedAt			: number;
	slideCount			: number;
	audioSummary		: string;
	config				: RenderConfig;
	slides				: SerializedSlideItem[];
	audioMode			: AudioSourceMode;
	audioTrack			: SerializedAudioTrack | null;
	audioPlaylist		: SerializedAudioPlaylist;
	exportFormat		: ExportFormat;
	exportResolution	: ExportResolution;
	exportFps			: number;
}

export interface SavedProjectSummary {
	id				: string;
	name			: string;
	createdAt		: number;
	updatedAt		: number;
	slideCount		: number;
	audioSummary	: string;
}

export const ANIMATIONS: AnimationMeta[] = [
  {
    id: 'fade',
    label: 'Fundido suave',
    shortDesc: 'Disolución limpia entre fotogramas',
    previewClass: 'anim-preview-fade',
  },
  {
    id: 'slide-left',
    label: 'Deslizar lateral',
    shortDesc: 'Empuje cinematográfico con paralaje',
    previewClass: 'anim-preview-slide-left',
  },
  {
    id: 'slide-up',
    label: 'Elevación vertical',
    shortDesc: 'Entrada ascendente fluida',
    previewClass: 'anim-preview-slide-up',
  },
  {
    id: 'zoom-in',
    label: 'Zoom inmersivo',
    shortDesc: 'Acercamiento óptico Ken Burns',
    previewClass: 'anim-preview-zoom-in',
  },
  {
    id: 'zoom-out',
    label: 'Apertura panorámica',
    shortDesc: 'Alejamiento progresivo de cámara',
    previewClass: 'anim-preview-zoom-out',
  },
  {
    id: 'wipe-left',
    label: 'Barrido cortina',
    shortDesc: 'Corte direccional de borde nítido',
    previewClass: 'anim-preview-wipe-left',
  },
  {
    id: 'circle-reveal',
    label: 'Apertura iris',
    shortDesc: 'Revelado circular desde el centro',
    previewClass: 'anim-preview-circle-reveal',
  },
  {
    id: 'rotate-scale',
    label: 'Giro dinámico',
    shortDesc: 'Rotación sutil con escala progresiva',
    previewClass: 'anim-preview-rotate-scale',
  },
  {
    id: 'split-blinds',
    label: 'Persianas editoriales',
    shortDesc: 'Seis franjas verticales sincronizadas',
    previewClass: 'anim-preview-split-blinds',
  },
  {
    id: 'blur-dissolve',
    label: 'Enfoque óptico',
    shortDesc: 'Transición con desenfoque de lente',
    previewClass: 'anim-preview-blur-dissolve',
  },
];

export const AUDIO_TRANSITIONS: AudioTransitionMeta[] = [
	{
		id			: 'crossfade',
		label		: 'Crossfade suave',
		shortDesc	: 'Mezcla superpuesta fluida entre canciones',
	},
	{
		id			: 'fade-silence',
		label		: 'Fade a silencio',
		shortDesc	: 'Baja a silencio y entra la siguiente',
	},
	{
		id			: 'cut',
		label		: 'Corte directo',
		shortDesc	: 'Cambio limpio sin solapamiento',
	},
	{
		id			: 'lowpass-sweep',
		label		: 'Barrido DJ',
		shortDesc	: 'Transición con filtro suave de frecuencias',
	},
];

export const ASPECT_RATIOS: { id: AspectRatioId; label: string; ratio: number }[] = [
  { id: '16:9', label: '16:9 Cine', ratio: 16 / 9 },
  { id: '1:1', label: '1:1 Cuadrado', ratio: 1 },
  { id: '9:16', label: '9:16 Vertical', ratio: 9 / 16 },
  { id: '4:3', label: '4:3 Clásico', ratio: 4 / 3 },
];

export const STARTER_SLIDES_DATA = [
  {
    name: 'Alba Alpina.jpg',
    url: '/src/assets/images/alpine.avif',
  },
  {
    name: 'Crepúsculo en Kioto.jpg',
    url: '/src/assets/images/kyoto.avif',
  },
  {
    name: 'Acantilados de Basalto.jpg',
    url: '/src/assets/images/coastal.avif',
  },
  {
    name: 'Pabellón de Hormigón.jpg',
    url: '/src/assets/images/modern.avif',
  },
];

export function formatTime( seconds: number ): string {
	if ( !Number.isFinite( seconds ) || seconds < 0 ) return '00:00.0';
	const totalSecs: number = Math.floor( seconds );
	const hours: number = Math.floor( totalSecs / 3600 );
	const mins: number = Math.floor( ( totalSecs % 3600 ) / 60 );
	const secs: number = totalSecs % 60;
	const tenths: number = Math.floor( ( seconds - totalSecs ) * 10 );
	if ( hours > 0 ) {
		return `${String( hours ).padStart( 2, '0' )}:${String( mins ).padStart( 2, '0' )}:${String( secs ).padStart( 2, '0' )}`;
	}
	return `${String( mins ).padStart( 2, '0' )}:${String( secs ).padStart( 2, '0' )}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getDimensions(
  aspect: AspectRatioId,
  resolution: ExportResolution,
  forGif = false
): { width: number; height: number } {
  const baseMap: Record<ExportResolution, number> = forGif
    ? { '1080p': 720, '720p': 540, '480p': 380 }
    : { '1080p': 1080, '720p': 720, '480p': 480 };

  const base = baseMap[aspect === '9:16' ? resolution : resolution];
  const makeEven = (n: number) => Math.max(2, Math.round(n / 2) * 2);

  switch (aspect) {
    case '16:9':
      return { width: makeEven((base * 16) / 9), height: makeEven(base) };
    case '9:16':
      return { width: makeEven((base * 9) / 16), height: makeEven(base) };
    case '4:3':
      return { width: makeEven((base * 4) / 3), height: makeEven(base) };
    case '1:1':
    default:
      return { width: makeEven(base), height: makeEven(base) };
  }
}

/** Deterministic PRNG (Mulberry32) so random sequence is stable across preview & export until re-rolled */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTransitionSequence(
  slideCount: number,
  selected: AnimationId[],
  mode: SequenceMode,
  seed: number
): AnimationId[] {
  const pool: AnimationId[] = selected.length > 0 ? selected : ['fade'];
  const count = Math.max(1, slideCount);
  const result: AnimationId[] = [];

  if (mode === 'ordered') {
    for (let i = 0; i < count; i++) {
      result.push(pool[i % pool.length]);
    }
    return result;
  }

  const rand = mulberry32(seed);
  let prev: AnimationId | null = null;
  for (let i = 0; i < count; i++) {
    let pick: AnimationId = pool[Math.floor(rand() * pool.length)];
    // Avoid immediate repeats if pool has > 1 item
    if (pool.length > 1 && pick === prev) {
      const idx: number = (pool.indexOf(pick) + 1 + Math.floor(rand() * (pool.length - 1))) % pool.length;
      pick = pool[idx];
    }
    result.push(pick);
    prev = pick;
  }
  return result;
}

export function buildPlaylistOrder(
	tracks: PlaylistTrackItem[],
	mode: SequenceMode,
	seed: number
): PlaylistTrackItem[] {
	if ( tracks.length <= 1 || mode === 'ordered' ) {
		return [ ...tracks ];
	}
	const copy: PlaylistTrackItem[] = [ ...tracks ];
	const rand: () => number = mulberry32( seed );
	for ( let i = copy.length - 1; i > 0; i-- ) {
		const j: number = Math.floor( rand() * ( i + 1 ) );
		const tmp: PlaylistTrackItem = copy[ i ];
		copy[ i ] = copy[ j ];
		copy[ j ] = tmp;
	}
	return copy;
}

export function buildAudioTransitionSequence(
	count: number,
	selected: AudioTransitionId[],
	mode: SequenceMode,
	seed: number
): AudioTransitionId[] {
	const pool: AudioTransitionId[] = selected.length > 0 ? selected : [ 'crossfade' ];
	const total: number = Math.max( 1, count );
	const result: AudioTransitionId[] = [];

	if ( mode === 'ordered' ) {
		for ( let i = 0; i < total; i++ ) {
			result.push( pool[ i % pool.length ] );
		}
		return result;
	}

	const rand: () => number = mulberry32( seed + 9173 );
	let prev: AudioTransitionId | null = null;
	for ( let i = 0; i < total; i++ ) {
		let pick: AudioTransitionId = pool[ Math.floor( rand() * pool.length ) ];
		if ( pool.length > 1 && pick === prev ) {
			const idx: number = ( pool.indexOf( pick ) + 1 + Math.floor( rand() * ( pool.length - 1 ) ) ) % pool.length;
			pick = pool[ idx ];
		}
		result.push( pick );
		prev = pick;
	}
	return result;
}

export function getPlaylistTimeline( playlist: AudioPlaylistConfig ): PlaylistTimeline {
	const ordered: PlaylistTrackItem[] = buildPlaylistOrder(
		playlist.tracks,
		playlist.orderMode,
		playlist.randomSeed
	);
	if ( ordered.length === 0 ) {
		return {
			entries			: [],
			totalDuration	: 0,
		};
	}

	const transitions: AudioTransitionId[] = buildAudioTransitionSequence(
		ordered.length,
		playlist.selectedTransitions,
		playlist.transitionMode,
		playlist.randomSeed
	);
	const baseTransDur: number = Math.max( 0.3, Math.min( 6, playlist.transitionDuration ) );
	const entries: PlaylistTimelineEntry[] = [];
	let cursor: number = 0;

	for ( let i = 0; i < ordered.length; i++ ) {
		const track: PlaylistTrackItem = ordered[ i ];
		const nextTrack: PlaylistTrackItem | undefined = ordered[ i + 1 ];
		const outTransition: AudioTransitionId = transitions[ i ] ?? 'crossfade';
		const prevEntry: PlaylistTimelineEntry | undefined = entries[ i - 1 ];
		const prevOverlap: number = prevEntry ? prevEntry.overlapOut : 0;
		const inTransition: AudioTransitionId | null = prevEntry ? prevEntry.outTransition : null;

		let overlapOut: number = 0;
		if ( nextTrack && ( outTransition === 'crossfade' || outTransition === 'lowpass-sweep' ) ) {
			overlapOut = Math.min( baseTransDur, track.duration * 0.35, nextTrack.duration * 0.35 );
		}

		const startOffset: number = cursor;
		const endOffset: number = startOffset + track.duration;

		entries.push( {
			track			: track,
			startOffset		: startOffset,
			endOffset		: endOffset,
			outTransition	: outTransition,
			overlapOut		: overlapOut,
			overlapIn		: prevOverlap,
			inTransition	: inTransition,
		} );

		cursor = endOffset - overlapOut;
	}

	const totalDuration: number = entries.length > 0 ? entries[ entries.length - 1 ].endOffset : 0;
	return {
		entries			: entries,
		totalDuration	: totalDuration,
	};
}
