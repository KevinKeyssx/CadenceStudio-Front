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

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds - Math.floor(seconds)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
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
