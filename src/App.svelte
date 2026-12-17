<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import AudioLoadingOverlay, { type AudioLoadingProgress } from './components/AudioLoadingOverlay.svelte';
  import AudioTrimEditor from './components/AudioTrimEditor.svelte';
  import Footer from './components/home/Footer.svelte';
  import Header from './components/home/Header.svelte';
  import Icon from './components/Icon.svelte';
  import InspectorPanel, { type InspectorTab } from './components/InspectorPanel.svelte';
  import PreviewStage from './components/PreviewStage.svelte';
  import ProjectsModal, { type ProjectsModalMode } from './components/ProjectsModal.svelte';
  import SlideTray from './components/SlideTray.svelte';
  import {
    AudioPreviewEngine,
    createAudioContext,
    decodeAudioBuffer,
    decodeAudioFile,
    decodePlaylistAudioFile,
  } from './lib/audio';
  import { loadMusicLibraryTrack } from './musics';
  import { exportSlideshowGif, exportSlideshowVideo } from './lib/exporter';
  import { getTotalDuration } from './lib/renderer';
  import {
    deleteProjectRecord,
    getLocalStorageCompressedBytes,
    getMediaBlob,
    listSavedProjects,
    loadProjectRecord,
    renameProjectRecord,
    saveMediaBlob,
    saveProjectRecord,
  } from './lib/storage';
  import {
    ANIMATIONS,
    buildTransitionSequence,
    formatTime,
    getPlaylistTimeline,
    STARTER_SLIDES_DATA,
    type AnimationId,
    type AudioPlaylistConfig,
    type AudioSourceMode,
    type AudioTrackState,
    type AudioTransitionId,
    type ExportFormat,
    type ExportResolution,
    type ExportResult,
    type PlaylistTrackItem,
    type RenderConfig,
    type SavedProjectRecord,
    type SavedProjectSummary,
    type SerializedSlideItem,
    type SlideItem,
  } from './lib/types';

  // Theme state synced with <html class="dark"> and localStorage
  let isDark = $state(
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  // Slideshow slides & config
  let slides = $state<SlideItem[]>([]);
  let config = $state<RenderConfig>({
    slideDuration: 3.0,
    transitionDuration: 0.9,
    selectedAnimations: ['fade', 'zoom-in', 'slide-left', 'circle-reveal'],
    sequenceMode: 'ordered',
    randomSeed: 4219,
    aspectRatio: '16:9',
    fitMode: 'cover',
    ambientMotion: true,
    loopSlideshow: true,
    repeatSlidesToAudio: true,
    bgColor: '#09090B',
  });

  // Playback state
  let isPlaying = $state(false);
  let currentTime = $state(0);

  // Audio state
  let audioMode = $state<AudioSourceMode>( 'single' );
  let audioTrack = $state<AudioTrackState | null>(null);
  let audioPlaylist = $state<AudioPlaylistConfig>( {
    tracks				: [],
    orderMode			: 'ordered',
    randomSeed			: 7319,
    transitionMode		: 'ordered',
    selectedTransitions	: [ 'crossfade' ],
    transitionDuration	: 2.5,
    playAllFull			: true,
    volume				: 0.85,
    muted				: false,
    loop				: true,
  } );
  let isLoadingAudio = $state(false);
  let audioError = $state<string | null>(null);
  let isAuditioningAudio = $state(false);
  let audioLoadCancelled = false;
  let audioLoadingProgress = $state<AudioLoadingProgress>( {
    active			: false,
    total			: 0,
    completed		: 0,
    failed			: 0,
    totalBytes		: 0,
    currentFileName	: '',
    canCancel		: false,
    cancelling		: false,
  } );
  const audioEngine = new AudioPreviewEngine();

  // Inspector & Navigation state
  let activeTab = $state<InspectorTab>('animations');
  let slideTrayRef: SlideTray | undefined = $state();
  let inspectorSectionEl: HTMLDivElement | undefined = $state();
  let audioSectionEl: HTMLDivElement | undefined = $state();
  let slidesSectionEl: HTMLDivElement | undefined = $state();

  // Export state
  let exportFormat = $state<ExportFormat>('video');
  let exportResolution = $state<ExportResolution>('720p');
  let exportFps = $state(30);
  let isExporting = $state(false);
  let exportProgress = $state(0);
  let exportStatus = $state('');
  let exportError = $state<string | null>(null);
  let exportResult = $state<ExportResult | null>(null);
  let showExportAudioWarning = $state(false);
  let exportAbort: AbortController | null = null;

  // Project persistence state (localStorage compressed via lz-string + IndexedDB for local media blobs)
  let savedProjects = $state<SavedProjectSummary[]>( [] );
  let currentProjectId = $state<string | null>( null );
  let currentProjectName = $state<string>( '' );
  let currentProjectCreatedAt = $state<number>( 0 );
  let autoSaveEnabled = $state<boolean>( false );
  let hasUnsavedChanges = $state<boolean>( false );
  let isSavingProject = $state<boolean>( false );
  let isRestoringProject = $state<boolean>( false );
  let projectSaveError = $state<string | null>( null );
  let projectsModalOpen = $state<boolean>( false );
  let projectsModalMode = $state<ProjectsModalMode>( 'list' );
  let storageBytes = $state<number>( 0 );
  let lastSavedSignature = $state<string>( '' );
  const persistedBlobKeys: Set<string> = new Set<string>();
  let autoSaveTimer: number | null = null;

  const validSlides = $derived(slides.filter((s) => s.loaded && !s.error && s.img));
  const totalDuration = $derived(getTotalDuration(validSlides.length, config.slideDuration));
  const playlistTimeline = $derived( getPlaylistTimeline( audioPlaylist ) );
  const hasActiveAudio = $derived(
    audioMode === 'playlist' ? audioPlaylist.tracks.length > 0 : audioTrack !== null
  );
  const selectedAudioDuration = $derived(
    audioMode === 'playlist'
      ? playlistTimeline.totalDuration
      : audioTrack
        ? Math.max( 0.1, audioTrack.trimEnd - audioTrack.trimStart )
        : 0
  );
  const isAudioLongerThanSlides = $derived.by( (): boolean => {
    if ( totalDuration <= 0 ) return false;
    if ( audioMode === 'playlist' ) {
      return (
        audioPlaylist.tracks.length > 0 &&
        !audioPlaylist.muted &&
        audioPlaylist.volume > 0 &&
        playlistTimeline.totalDuration > totalDuration + 0.15
      );
    }
    return (
      audioTrack !== null &&
      !audioTrack.muted &&
      audioTrack.volume > 0 &&
      selectedAudioDuration > totalDuration + 0.15
    );
  } );
  const isCoveringAudio = $derived( config.repeatSlidesToAudio && isAudioLongerThanSlides );
  const playbackDuration = $derived( isCoveringAudio ? selectedAudioDuration : totalDuration );

  const activeSlideIndex = $derived.by( (): number => {
    if ( validSlides.length === 0 || totalDuration <= 0 ) return 0;
    const effectiveTime: number = isCoveringAudio
      ? ( ( currentTime % totalDuration ) + totalDuration ) % totalDuration
      : Math.min( Math.max( 0, currentTime ), Math.max( 0, totalDuration - 0.001 ) );
    return Math.min( validSlides.length - 1, Math.floor( effectiveTime / config.slideDuration ) );
  } );

  const transitionSequence = $derived(
    buildTransitionSequence(
      Math.max(1, slides.length),
      config.selectedAnimations,
      config.sequenceMode,
      config.randomSeed
    )
  );

  const projectStateSignature = $derived.by( (): string => {
    return JSON.stringify( {
      config				: config,
      slides				: slides.map( ( s: SlideItem ) => ( { id: s.id, name: s.name, blobKey: s.blobKey, isDefault: s.isDefault } ) ),
      audioMode				: audioMode,
      audioTrack			: audioTrack
        ? {
            fileName		: audioTrack.fileName,
            trimStart		: audioTrack.trimStart,
            trimEnd			: audioTrack.trimEnd,
            volume			: audioTrack.volume,
            muted			: audioTrack.muted,
            loop			: audioTrack.loop,
            fadeIn			: audioTrack.fadeIn,
            fadeOut			: audioTrack.fadeOut,
            lockToDuration	: audioTrack.lockToDuration,
            libraryTrackId	: audioTrack.libraryTrackId,
            blobKey			: audioTrack.blobKey,
          }
        : null,
      audioPlaylist			: {
        orderMode			: audioPlaylist.orderMode,
        randomSeed			: audioPlaylist.randomSeed,
        transitionMode		: audioPlaylist.transitionMode,
        selectedTransitions	: audioPlaylist.selectedTransitions,
        transitionDuration	: audioPlaylist.transitionDuration,
        playAllFull			: audioPlaylist.playAllFull,
        volume				: audioPlaylist.volume,
        muted				: audioPlaylist.muted,
        loop				: audioPlaylist.loop,
        tracks				: audioPlaylist.tracks.map( ( t: PlaylistTrackItem ) => ( { id: t.id, fileName: t.fileName, libraryTrackId: t.libraryTrackId, blobKey: t.blobKey } ) ),
      },
      exportFormat			: exportFormat,
      exportResolution		: exportResolution,
      exportFps				: exportFps,
    } );
  } );

  // Track unsaved changes & trigger debounced auto-save ONLY when switch is enabled after 1st save
  $effect( (): (() => void) | void => {
    const sig: string = projectStateSignature;
    const projId: string | null = currentProjectId;
    const autoOn: boolean = autoSaveEnabled;
    const restoring: boolean = isRestoringProject;
    const loading: boolean = isLoadingAudio;

    if ( !projId || restoring ) return;

    if ( sig !== lastSavedSignature ) {
      hasUnsavedChanges = true;
      if ( autoOn && !loading ) {
        if ( autoSaveTimer !== null ) {
          window.clearTimeout( autoSaveTimer );
        }
        autoSaveTimer = window.setTimeout( (): void => {
          autoSaveTimer = null;
          void persistCurrentProject();
        }, 1200 );
      }
    }

    return (): void => {
      if ( autoSaveTimer !== null ) {
        window.clearTimeout( autoSaveTimer );
        autoSaveTimer = null;
      }
    };
  } );

  // Keep locked audio trim automatically synced when totalDuration changes
  $effect(() => {
    const dur = totalDuration;
    const isLocked = audioTrack?.lockToDuration ?? false;
    if (!isLocked || dur <= 0) return;

    untrack(() => {
      if (!audioTrack) return;
      const targetSpan = Math.min(audioTrack.duration, dur);
      const currentSpan = audioTrack.trimEnd - audioTrack.trimStart;
      if (Math.abs(currentSpan - targetSpan) > 0.05) {
        let nextStart = audioTrack.trimStart;
        let nextEnd = nextStart + targetSpan;
        if (nextEnd > audioTrack.duration) {
          nextEnd = audioTrack.duration;
          nextStart = Math.max(0, nextEnd - targetSpan);
        }
        audioTrack = {
          ...audioTrack,
          trimStart: Number(nextStart.toFixed(2)),
          trimEnd: Number(nextEnd.toFixed(2)),
        };
      }
    });
  });

  // Update live audio volume without restarting playback
  $effect( (): void => {
    if ( audioMode === 'playlist' ) {
      if ( audioPlaylist.tracks.length > 0 ) {
        audioEngine.updateVolume( audioPlaylist.volume, audioPlaylist.muted );
      }
    } else if ( audioTrack ) {
      audioEngine.updateVolume( audioTrack.volume, audioTrack.muted );
    }
  } );

  function startActiveAudioEngine( positionSec: number, onEnded?: () => void ): void {
    if ( audioMode === 'playlist' ) {
      if ( audioPlaylist.tracks.length > 0 ) {
        audioEngine.startPlaylist( audioPlaylist, positionSec, onEnded );
      } else {
        audioEngine.stop();
      }
    } else if ( audioTrack ) {
      audioEngine.start( audioTrack, positionSec, onEnded );
    } else {
      audioEngine.stop();
    }
  }

  // Main requestAnimationFrame playback loop (only re-runs when isPlaying toggles)
  let rafId = 0;
  let lastFrameTs = 0;

  $effect(() => {
    if (!isPlaying) {
      if (rafId) cancelAnimationFrame(rafId);
      if (!untrack(() => isAuditioningAudio)) {
        audioEngine.stop();
      }
      return;
    }

    const durAtStart = untrack( () => playbackDuration );
    if (durAtStart <= 0) {
      isPlaying = false;
      return;
    }

    isAuditioningAudio = false;
    const startPos = untrack(() => currentTime);
    untrack( (): void => {
      startActiveAudioEngine( startPos );
    } );

    lastFrameTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTs) / 1000);
      lastFrameTs = now;

      const dur = playbackDuration;
      if (dur <= 0) {
        isPlaying = false;
        audioEngine.stop();
        return;
      }

      const next = currentTime + dt;
      if (next >= dur) {
        if (config.loopSlideshow) {
          currentTime = next % dur;
          startActiveAudioEngine( currentTime );
        } else {
          currentTime = dur;
          isPlaying = false;
          audioEngine.stop();
          return;
        }
      } else {
        currentTime = next;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  });

  function toggleTheme() {
    isDark = !isDark;
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('cadencia-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('cadencia-theme', 'light');
    }
  }

  function createSlideFromUrl(
    name: string,
    url: string,
    isDefault = false,
    blobKey?: string,
    sourceBlob?: Blob
  ): SlideItem {
    const id = `slide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const item: SlideItem = {
      id			: id,
      name			: name,
      url			: url,
      img			: null,
      width			: 0,
      height		: 0,
      loaded		: false,
      error			: false,
      isDefault		: isDefault,
      blobKey		: blobKey,
      sourceBlob	: sourceBlob,
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      slides = slides.map((s) =>
        s.id === id
          ? {
              ...s,
              img,
              width: img.naturalWidth,
              height: img.naturalHeight,
              loaded: true,
              error: false,
            }
          : s
      );
    };
    img.onerror = () => {
      slides = slides.map((s) => (s.id === id ? { ...s, loaded: false, error: true } : s));
    };
    img.src = url;

    return item;
  }

  function loadStarterGallery() {
    // Revoke previous object URLs
    slides.forEach((s) => {
      if (!s.isDefault && s.url.startsWith('blob:')) {
        URL.revokeObjectURL(s.url);
      }
    });
    currentTime = 0;
    isPlaying = false;
    slides = STARTER_SLIDES_DATA.map((d) => createSlideFromUrl(d.name, d.url, true));
  }

  function handleAddFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const newItems = files.map((file) => {
      const objectUrl = URL.createObjectURL(file);
      const blobKey: string = `img-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 8 )}`;
      return createSlideFromUrl( file.name, objectUrl, false, blobKey, file );
    });

    slides = [...slides, ...newItems];
  }

  function handleMoveSlide(fromIdx: number, toIdx: number) {
    if (toIdx < 0 || toIdx >= slides.length || fromIdx === toIdx) return;
    const copy = [...slides];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    slides = copy;
  }

  function handleDuplicateSlide(idx: number) {
    const target = slides[idx];
    if (!target) return;
    const dup = createSlideFromUrl(
      `${target.name.replace(/\.[^.]+$/, '')} (copia)`,
      target.url,
      target.isDefault,
      target.blobKey,
      target.sourceBlob
    );
    const copy = [...slides];
    copy.splice(idx + 1, 0, dup);
    slides = copy;
  }

  function handleRemoveSlide(id: string) {
    const target = slides.find((s) => s.id === id);
    if (target && !target.isDefault && target.url.startsWith('blob:')) {
      // Only revoke if not duplicated elsewhere
      const stillUsed = slides.filter((s) => s.id !== id && s.url === target.url).length > 0;
      if (!stillUsed) URL.revokeObjectURL(target.url);
    }
    slides = slides.filter((s) => s.id !== id);
    if (currentTime > slides.length * config.slideDuration) {
      currentTime = 0;
    }
    if (slides.length === 0) {
      isPlaying = false;
    }
  }

  function handleClearAllSlides() {
    isPlaying = false;
    currentTime = 0;
    slides.forEach((s) => {
      if (!s.isDefault && s.url.startsWith('blob:')) {
        URL.revokeObjectURL(s.url);
      }
    });
    slides = [];
  }

  function handleSeek(timeSec: number) {
    const clamped = Math.max( 0, Math.min( playbackDuration, timeSec ) );
    currentTime = clamped;
    if ( isPlaying ) {
      startActiveAudioEngine( clamped );
    }
  }

  function handleTogglePlay() {
    if (validSlides.length === 0) return;
    if ( !isPlaying && currentTime >= playbackDuration - 0.05 ) {
      currentTime = 0;
    }
    isPlaying = !isPlaying;
  }

  function handleSelectSlide(idx: number) {
    handleSeek(idx * config.slideDuration + 0.01);
  }

  function handlePrevSlide() {
    if (validSlides.length === 0) return;
    const target = activeSlideIndex > 0 ? activeSlideIndex - 1 : validSlides.length - 1;
    handleSeek(target * config.slideDuration + 0.01);
  }

  function handleNextSlide() {
    if (validSlides.length === 0) return;
    const target = (activeSlideIndex + 1) % validSlides.length;
    handleSeek(target * config.slideDuration + 0.01);
  }

  function handleToggleAnimation(id: AnimationId) {
    const exists = config.selectedAnimations.includes(id);
    if (exists) {
      if (config.selectedAnimations.length === 1) return; // Keep at least 1 active
      config = {
        ...config,
        selectedAnimations: config.selectedAnimations.filter((a) => a !== id),
      };
    } else {
      config = {
        ...config,
        selectedAnimations: [...config.selectedAnimations, id],
      };
    }
  }

  function handleSelectAllAnimations() {
    config = {
      ...config,
      selectedAnimations: ANIMATIONS.map((a) => a.id),
    };
  }

  function handleResetAnimations() {
    config = {
      ...config,
      selectedAnimations: ['fade'],
    };
  }

  function handleUpdateConfig(patch: Partial<RenderConfig>) {
    config = { ...config, ...patch };
  }

  function handleRerollRandom() {
    config = {
      ...config,
      randomSeed: Math.floor(Math.random() * 1_000_000),
    };
  }

  function handleCancelAudioLoad(): void {
    audioLoadCancelled = true;
    audioLoadingProgress = {
      ...audioLoadingProgress,
      cancelling	: true,
    };
  }

  async function handleUploadAudio( file: File ): Promise<void> {
    isLoadingAudio = true;
    audioError = null;
    audioLoadingProgress = {
      active			: true,
      total			: 1,
      completed		: 0,
      failed			: 0,
      totalBytes		: file.size,
      currentFileName	: file.name,
      canCancel		: false,
      cancelling		: false,
    };
    try {
      const { buffer, peaks, duration } = await decodeAudioFile( file );
      const blobKey: string = `aud-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 8 )}`;
      audioTrack = {
        fileName		: file.name,
        buffer			: buffer,
        peaks			: peaks,
        duration		: duration,
        trimStart		: 0,
        trimEnd			: Number( duration.toFixed( 2 ) ),
        volume			: audioTrack ? audioTrack.volume : 0.85,
        muted			: audioTrack ? audioTrack.muted : false,
        loop			: audioTrack ? audioTrack.loop : true,
        fadeIn			: audioTrack ? audioTrack.fadeIn : true,
        fadeOut			: audioTrack ? audioTrack.fadeOut : true,
        lockToDuration	: false,
        blobKey			: blobKey,
        sourceBlob		: file,
      };
      if ( isPlaying ) {
        audioEngine.start( audioTrack, currentTime );
      }
    } catch {
      audioError = 'No se pudo leer este archivo de audio. Prueba con MP3, WAV u OGG.';
    } finally {
      isLoadingAudio = false;
      audioLoadingProgress = {
        ...audioLoadingProgress,
        active	: false,
      };
    }
  }

  async function handleLoadLibraryAudio( trackId: string ): Promise<void> {
    isLoadingAudio = true;
    audioError = null;
    try {
      const loaded = await loadMusicLibraryTrack( trackId );
      audioTrack = {
        fileName		: loaded.fileName,
        buffer			: loaded.buffer,
        peaks			: loaded.peaks,
        duration		: loaded.duration,
        trimStart		: 0,
        trimEnd			: Number( loaded.duration.toFixed( 2 ) ),
        volume			: audioTrack ? audioTrack.volume : 0.85,
        muted			: audioTrack ? audioTrack.muted : false,
        loop			: audioTrack ? audioTrack.loop : true,
        fadeIn			: audioTrack ? audioTrack.fadeIn : true,
        fadeOut			: audioTrack ? audioTrack.fadeOut : true,
        lockToDuration	: false,
        libraryTrackId	: loaded.trackId,
      };
      if ( isPlaying ) {
        audioEngine.start( audioTrack, currentTime );
      } else if ( isAuditioningAudio ) {
        audioEngine.start( audioTrack, 0, (): void => {
          isAuditioningAudio = false;
        } );
      }
    } catch {
      audioError = 'No se pudo cargar esta pista de la biblioteca.';
    } finally {
      isLoadingAudio = false;
    }
  }

  function handleUpdateAudio(patch: Partial<AudioTrackState>) {
    if (!audioTrack) return;
    const trimChanged =
      (patch.trimStart !== undefined && patch.trimStart !== audioTrack.trimStart) ||
      (patch.trimEnd !== undefined && patch.trimEnd !== audioTrack.trimEnd) ||
      (patch.loop !== undefined && patch.loop !== audioTrack.loop);

    audioTrack = { ...audioTrack, ...patch };

    if (isPlaying && trimChanged) {
      audioEngine.start(audioTrack, currentTime);
    } else if (isAuditioningAudio && trimChanged) {
      audioEngine.start(audioTrack, 0, () => {
        isAuditioningAudio = false;
      });
    }
  }

  function handleToggleAuditionAudio() {
    if (!audioTrack) return;
    if (isAuditioningAudio) {
      isAuditioningAudio = false;
      audioEngine.stop();
    } else {
      isPlaying = false;
      isAuditioningAudio = true;
      audioEngine.start(audioTrack, 0, () => {
        isAuditioningAudio = false;
      });
    }
  }

  function handleMatchExactDuration() {
    if (!audioTrack || totalDuration <= 0) return;
    const span = Math.min(audioTrack.duration, totalDuration);
    let nextStart = audioTrack.trimStart;
    let nextEnd = nextStart + span;
    if (nextEnd > audioTrack.duration) {
      nextEnd = audioTrack.duration;
      nextStart = Math.max(0, nextEnd - span);
    }
    handleUpdateAudio({
      trimStart: Number(nextStart.toFixed(2)),
      trimEnd: Number(nextEnd.toFixed(2)),
      lockToDuration: true,
    });
  }

  function handleRemoveAudio() {
    isAuditioningAudio = false;
    if ( audioMode === 'single' ) {
      audioEngine.stop();
    }
    audioTrack = null;
    audioError = null;
  }

  function handleChangeAudioMode( mode: AudioSourceMode ): void {
    if ( audioMode === mode ) return;
    isAuditioningAudio = false;
    audioMode = mode;
    audioError = null;
    if ( isPlaying ) {
      currentTime = Math.min( currentTime, Math.max( 0, playbackDuration - 0.01 ) );
      startActiveAudioEngine( currentTime );
    } else {
      audioEngine.stop();
    }
  }

  async function handleUploadPlaylistFiles( fileList: FileList | File[] ): Promise<void> {
    const files: File[] = Array.from( fileList ).filter(
      ( f: File ): boolean => f.type.startsWith( 'audio/' ) || /\.(mp3|wav|ogg|m4a|opus|aac|flac|webm)$/i.test( f.name )
    );
    if ( files.length === 0 ) return;

    const totalBytes: number = files.reduce( ( sum: number, f: File ): number => sum + f.size, 0 );
    audioLoadCancelled = false;
    isLoadingAudio = true;
    audioError = null;
    audioLoadingProgress = {
      active			: true,
      total			: files.length,
      completed		: 0,
      failed			: 0,
      totalBytes		: totalBytes,
      currentFileName	: files[ 0 ].name,
      canCancel		: files.length > 1,
      cancelling		: false,
    };

    const sharedCtx: AudioContext = createAudioContext();
    const added: PlaylistTrackItem[] = [];
    const batchSize: number = 3;
    let completedCount: number = 0;
    let failedCount: number = 0;

    try {
      // Yield once so the loading overlay renders immediately before heavy decoding begins
      await new Promise<void>( ( resolve ) => window.setTimeout( resolve, 20 ) );

      for ( let i = 0; i < files.length; i += batchSize ) {
        if ( audioLoadCancelled ) break;

        const batch: File[] = files.slice( i, i + batchSize );
        audioLoadingProgress = {
          ...audioLoadingProgress,
          currentFileName	: batch[ 0 ].name,
        };

        const batchResults: ( PlaylistTrackItem | null )[] = await Promise.all(
          batch.map( async ( file: File ): Promise<PlaylistTrackItem | null> => {
            try {
              const decoded = await decodePlaylistAudioFile( file, sharedCtx );
              const blobKey: string = `pl-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 8 )}`;
              return {
                id			: `pl-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 8 )}`,
                fileName	: file.name,
                buffer		: decoded.buffer,
                duration	: decoded.duration,
                blobKey		: blobKey,
                sourceBlob	: file,
              };
            } catch {
              failedCount++;
              return null;
            } finally {
              completedCount++;
              audioLoadingProgress = {
                ...audioLoadingProgress,
                completed		: completedCount,
                failed			: failedCount,
                currentFileName	: file.name,
              };
            }
          } )
        );

        for ( const item of batchResults ) {
          if ( item ) {
            added.push( item );
          }
        }

        // Yield to keep equalizer animation, progress bar, and Cancel button responsive
        await new Promise<void>( ( resolve ) => window.setTimeout( resolve, 16 ) );
      }

      if ( added.length > 0 ) {
        audioPlaylist = {
          ...audioPlaylist,
          tracks	: [ ...audioPlaylist.tracks, ...added ],
        };
        if ( isPlaying && audioMode === 'playlist' ) {
          startActiveAudioEngine( currentTime );
        }
      }

      if ( failedCount > 0 ) {
        audioError =
          added.length > 0
            ? `Se cargaron ${added.length} canciones y se omitieron ${failedCount} archivo(s) no compatibles.`
            : 'No se pudo leer ninguno de los archivos seleccionados. Prueba con MP3, WAV, OGG u OPUS.';
      }
    } finally {
      if ( sharedCtx.state !== 'closed' ) {
        void sharedCtx.close();
      }
      isLoadingAudio = false;
      audioLoadingProgress = {
        ...audioLoadingProgress,
        active		: false,
        cancelling	: false,
      };
    }
  }

  async function handleAddLibraryTrackToPlaylist( trackId: string ): Promise<void> {
    isLoadingAudio = true;
    audioError = null;
    try {
      const loaded = await loadMusicLibraryTrack( trackId );
      const item: PlaylistTrackItem = {
        id				: `pl-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 8 )}`,
        fileName		: loaded.fileName,
        buffer			: loaded.buffer,
        duration		: loaded.duration,
        libraryTrackId	: loaded.trackId,
      };
      audioPlaylist = {
        ...audioPlaylist,
        tracks	: [ ...audioPlaylist.tracks, item ],
      };
      if ( isPlaying && audioMode === 'playlist' ) {
        startActiveAudioEngine( currentTime );
      }
    } catch {
      audioError = 'No se pudo añadir esta pista de la biblioteca a la lista.';
    } finally {
      isLoadingAudio = false;
    }
  }

  function handleMovePlaylistTrack( fromIdx: number, toIdx: number ): void {
    if ( toIdx < 0 || toIdx >= audioPlaylist.tracks.length || fromIdx === toIdx ) return;
    const copy: PlaylistTrackItem[] = [ ...audioPlaylist.tracks ];
    const [ moved ] = copy.splice( fromIdx, 1 );
    copy.splice( toIdx, 0, moved );
    audioPlaylist = {
      ...audioPlaylist,
      tracks	: copy,
    };
    if ( isPlaying && audioMode === 'playlist' ) {
      startActiveAudioEngine( currentTime );
    }
  }

  function handleRemovePlaylistTrack( id: string ): void {
    audioPlaylist = {
      ...audioPlaylist,
      tracks	: audioPlaylist.tracks.filter( ( t: PlaylistTrackItem ): boolean => t.id !== id ),
    };
    if ( audioPlaylist.tracks.length === 0 ) {
      isAuditioningAudio = false;
      if ( audioMode === 'playlist' ) {
        audioEngine.stop();
      }
    } else if ( isPlaying && audioMode === 'playlist' ) {
      startActiveAudioEngine( currentTime );
    }
  }

  function handleClearPlaylist(): void {
    isAuditioningAudio = false;
    if ( audioMode === 'playlist' ) {
      audioEngine.stop();
    }
    audioPlaylist = {
      ...audioPlaylist,
      tracks	: [],
    };
    audioError = null;
  }

  function handleUpdatePlaylist( patch: Partial<AudioPlaylistConfig> ): void {
    const needsRestart: boolean =
      patch.orderMode !== undefined ||
      patch.randomSeed !== undefined ||
      patch.transitionMode !== undefined ||
      patch.selectedTransitions !== undefined ||
      patch.transitionDuration !== undefined ||
      patch.loop !== undefined;

    audioPlaylist = {
      ...audioPlaylist,
      ...patch,
    };

    if ( audioMode === 'playlist' && needsRestart ) {
      if ( isPlaying ) {
        startActiveAudioEngine( currentTime );
      } else if ( isAuditioningAudio ) {
        audioEngine.startPlaylist( audioPlaylist, 0, (): void => {
          isAuditioningAudio = false;
        } );
      }
    }
  }

  function handleTogglePlaylistTransition( id: AudioTransitionId ): void {
    const exists: boolean = audioPlaylist.selectedTransitions.includes( id );
    if ( exists ) {
      if ( audioPlaylist.selectedTransitions.length === 1 ) return;
      handleUpdatePlaylist( {
        selectedTransitions	: audioPlaylist.selectedTransitions.filter( ( t: AudioTransitionId ): boolean => t !== id ),
      } );
    } else {
      handleUpdatePlaylist( {
        selectedTransitions	: [ ...audioPlaylist.selectedTransitions, id ],
      } );
    }
  }

  function handleRerollPlaylistOrder(): void {
    handleUpdatePlaylist( {
      randomSeed	: Math.floor( Math.random() * 1_000_000 ),
    } );
  }

  function handleToggleAuditionPlaylist(): void {
    if ( audioPlaylist.tracks.length === 0 ) return;
    if ( isAuditioningAudio ) {
      isAuditioningAudio = false;
      audioEngine.stop();
    } else {
      isPlaying = false;
      isAuditioningAudio = true;
      const startPos: number =
        playlistTimeline.totalDuration > 0
          ? Math.max( 0, Math.min( currentTime, playlistTimeline.totalDuration - 0.05 ) )
          : 0;
      audioEngine.startPlaylist( audioPlaylist, startPos, (): void => {
        isAuditioningAudio = false;
      } );
    }
  }

  function getCurrentPlaylistEntryIndex(): number {
    const entries = playlistTimeline.entries;
    if ( entries.length === 0 || playlistTimeline.totalDuration <= 0 ) return 0;
    const pos: number = audioPlaylist.loop
      ? ( ( currentTime % playlistTimeline.totalDuration ) + playlistTimeline.totalDuration ) % playlistTimeline.totalDuration
      : Math.min( Math.max( 0, currentTime ), playlistTimeline.totalDuration );
    const idx: number = entries.findIndex(
      ( entry ): boolean => pos >= entry.startOffset && pos < entry.endOffset
    );
    return idx >= 0 ? idx : 0;
  }

  function handleSelectPlaylistTrack( entryIndex: number ): void {
    const entries = playlistTimeline.entries;
    if ( entries.length === 0 ) return;
    const safeIdx: number = ( ( entryIndex % entries.length ) + entries.length ) % entries.length;
    const targetOffset: number = entries[ safeIdx ].startOffset;
    currentTime = targetOffset;

    if ( isPlaying && audioMode === 'playlist' ) {
      startActiveAudioEngine( targetOffset );
    } else if ( isAuditioningAudio && audioMode === 'playlist' ) {
      audioEngine.startPlaylist( audioPlaylist, targetOffset, (): void => {
        isAuditioningAudio = false;
      } );
    }
  }

  function handlePrevPlaylistTrack(): void {
    const entries = playlistTimeline.entries;
    if ( entries.length === 0 ) return;
    const currentIdx: number = getCurrentPlaylistEntryIndex();
    const targetIdx: number = currentIdx > 0 ? currentIdx - 1 : entries.length - 1;
    handleSelectPlaylistTrack( targetIdx );
  }

  function handleNextPlaylistTrack(): void {
    const entries = playlistTimeline.entries;
    if ( entries.length === 0 ) return;
    const currentIdx: number = getCurrentPlaylistEntryIndex();
    const targetIdx: number = ( currentIdx + 1 ) % entries.length;
    handleSelectPlaylistTrack( targetIdx );
  }

  function handleChangeExportFormat(fmt: ExportFormat) {
    exportFormat = fmt;
    exportFps = fmt === 'video' ? 30 : 12;
  }

  function handleStartExport(): void {
    if ( validSlides.length === 0 || isExporting ) return;
    if ( exportFormat === 'video' && isAudioLongerThanSlides ) {
      showExportAudioWarning = true;
      return;
    }
    void executeExport();
  }

  function handleConfirmExportAnyway(): void {
    showExportAudioWarning = false;
    void executeExport();
  }

  async function executeExport(): Promise<void> {
    if ( validSlides.length === 0 || isExporting ) return;

    // Pause live preview while rendering
    isPlaying = false;
    isAuditioningAudio = false;
    audioEngine.stop();

    if (exportResult?.url) {
      URL.revokeObjectURL(exportResult.url);
      exportResult = null;
    }

    exportError = null;
    isExporting = true;
    exportProgress = 0;
    exportStatus = 'Preparando lienzo...';
    exportAbort = new AbortController();

    try {
      const result =
        exportFormat === 'video'
          ? await exportSlideshowVideo({
              slides: validSlides,
              config,
              audioMode,
              audioTrack,
              audioPlaylist,
              resolution: exportResolution,
              fps: exportFps,
              onProgress: (pct, status) => {
                exportProgress = pct;
                exportStatus = status;
              },
              signal: exportAbort.signal,
            })
          : await exportSlideshowGif({
              slides: validSlides,
              config,
              resolution: exportResolution,
              fps: exportFps,
              onProgress: (pct, status) => {
                exportProgress = pct;
                exportStatus = status;
              },
              signal: exportAbort.signal,
            });

      exportResult = result;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        exportError = null;
      } else {
        exportError =
          err instanceof Error ? err.message : 'Ocurrió un error al exportar el archivo.';
      }
    } finally {
      isExporting = false;
      exportAbort = null;
    }
  }

  function handleCancelExport() {
    exportAbort?.abort();
  }

  function handleDownloadExport() {
    if (!exportResult) return;
    const a = document.createElement('a');
    a.href = exportResult.url;
    a.download = exportResult.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function navigateToSection(target: 'slides' | 'animations' | 'audio' | 'export') {
    if (target === 'slides') {
      slidesSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (target === 'animations') {
      activeTab = 'animations';
      inspectorSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (target === 'audio') {
      activeTab = 'audio';
      audioSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (target === 'export') {
      activeTab = 'export';
      inspectorSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function buildAudioSummaryText(): string {
    if ( audioMode === 'playlist' && audioPlaylist.tracks.length > 0 ) {
      return `Lista (${audioPlaylist.tracks.length} · ${formatTime( playlistTimeline.totalDuration )})`;
    }
    if ( audioMode === 'single' && audioTrack ) {
      return audioTrack.fileName.replace( /\.[^.]+$/, '' );
    }
    return 'Sin música';
  }

  async function persistProjectRecord(
    id: string,
    name: string,
    createdAt: number
  ): Promise<void> {
    if ( isSavingProject ) return;
    isSavingProject = true;
    projectSaveError = null;
    try {
      // Save any new local binary files into IndexedDB (skip already-persisted keys for instant auto-save)
      for ( const slide of slides ) {
        if ( !slide.isDefault && slide.blobKey && slide.sourceBlob && !persistedBlobKeys.has( slide.blobKey ) ) {
          await saveMediaBlob( slide.blobKey, slide.sourceBlob );
          persistedBlobKeys.add( slide.blobKey );
        }
      }

      if ( audioTrack && audioTrack.blobKey && audioTrack.sourceBlob && !persistedBlobKeys.has( audioTrack.blobKey ) ) {
        await saveMediaBlob( audioTrack.blobKey, audioTrack.sourceBlob );
        persistedBlobKeys.add( audioTrack.blobKey );
      }

      for ( const track of audioPlaylist.tracks ) {
        if ( track.blobKey && track.sourceBlob && !persistedBlobKeys.has( track.blobKey ) ) {
          await saveMediaBlob( track.blobKey, track.sourceBlob );
          persistedBlobKeys.add( track.blobKey );
        }
      }

      const serializedSlides: SerializedSlideItem[] = slides.map( ( s: SlideItem ): SerializedSlideItem => ( {
        id			: s.id,
        name		: s.name,
        url			: s.isDefault ? s.url : undefined,
        isDefault	: Boolean( s.isDefault ),
        blobKey		: s.isDefault ? undefined : s.blobKey,
      } ) );

      const record: SavedProjectRecord = {
        id					: id,
        name				: name,
        createdAt			: createdAt,
        updatedAt			: Date.now(),
        slideCount			: slides.length,
        audioSummary		: buildAudioSummaryText(),
        config				: { ...config, selectedAnimations: [ ...config.selectedAnimations ] },
        slides				: serializedSlides,
        audioMode			: audioMode,
        audioTrack			: audioTrack
          ? {
              fileName			: audioTrack.fileName,
              trimStart			: audioTrack.trimStart,
              trimEnd			: audioTrack.trimEnd,
              volume			: audioTrack.volume,
              muted				: audioTrack.muted,
              loop				: audioTrack.loop,
              fadeIn			: audioTrack.fadeIn,
              fadeOut			: audioTrack.fadeOut,
              lockToDuration	: audioTrack.lockToDuration,
              libraryTrackId	: audioTrack.libraryTrackId,
              blobKey			: audioTrack.blobKey,
            }
          : null,
        audioPlaylist		: {
          orderMode				: audioPlaylist.orderMode,
          randomSeed			: audioPlaylist.randomSeed,
          transitionMode		: audioPlaylist.transitionMode,
          selectedTransitions	: [ ...audioPlaylist.selectedTransitions ],
          transitionDuration	: audioPlaylist.transitionDuration,
          playAllFull			: audioPlaylist.playAllFull,
          volume				: audioPlaylist.volume,
          muted					: audioPlaylist.muted,
          loop					: audioPlaylist.loop,
          tracks				: audioPlaylist.tracks.map( ( t: PlaylistTrackItem ) => ( {
            id				: t.id,
            fileName		: t.fileName,
            libraryTrackId	: t.libraryTrackId,
            blobKey			: t.blobKey,
          } ) ),
        },
        exportFormat		: exportFormat,
        exportResolution	: exportResolution,
        exportFps			: exportFps,
      };

      savedProjects = saveProjectRecord( record );
      storageBytes = getLocalStorageCompressedBytes();
      currentProjectId = id;
      currentProjectName = name;
      currentProjectCreatedAt = createdAt;
      lastSavedSignature = projectStateSignature;
      hasUnsavedChanges = false;
    } catch {
      projectSaveError = 'No se pudo guardar el proyecto. Verifica el espacio disponible en el navegador.';
    } finally {
      isSavingProject = false;
    }
  }

  async function persistCurrentProject(): Promise<void> {
    if ( !currentProjectId ) return;
    await persistProjectRecord( currentProjectId, currentProjectName, currentProjectCreatedAt || Date.now() );
  }

  function handleHeaderSaveClick(): void {
    projectSaveError = null;
    if ( !currentProjectId ) {
      projectsModalMode = 'save-as';
      projectsModalOpen = true;
      return;
    }
    void persistCurrentProject();
  }

  function handleOpenProjectsModal(): void {
    projectSaveError = null;
    savedProjects = listSavedProjects();
    storageBytes = getLocalStorageCompressedBytes();
    projectsModalMode = 'list';
    projectsModalOpen = true;
  }

  async function handleSaveNewProject( name: string ): Promise<void> {
    const id: string = `proj-${Date.now()}-${Math.random().toString( 36 ).slice( 2, 7 )}`;
    const now: number = Date.now();
    await persistProjectRecord( id, name, now );
    if ( !projectSaveError ) {
      projectsModalOpen = false;
    }
  }

  function handleRenameSavedProject( id: string, newName: string ): void {
    savedProjects = renameProjectRecord( id, newName );
    storageBytes = getLocalStorageCompressedBytes();
    if ( currentProjectId === id ) {
      currentProjectName = newName;
    }
  }

  async function handleDeleteSavedProject( id: string ): Promise<void> {
    savedProjects = await deleteProjectRecord( id );
    storageBytes = getLocalStorageCompressedBytes();
    if ( currentProjectId === id ) {
      currentProjectId = null;
      currentProjectName = '';
      currentProjectCreatedAt = 0;
      autoSaveEnabled = false;
      hasUnsavedChanges = false;
      lastSavedSignature = '';
    }
  }

  async function handleOpenSavedProject( id: string ): Promise<void> {
    const record: SavedProjectRecord | null = loadProjectRecord( id );
    if ( !record ) {
      projectSaveError = 'No se encontró este proyecto guardado.';
      return;
    }

    projectsModalOpen = false;
    isPlaying = false;
    isAuditioningAudio = false;
    audioEngine.stop();
    currentTime = 0;
    isRestoringProject = true;
    audioError = null;

    try {
      // 1. Revoke previous blob URLs from slides
      slides.forEach( ( s: SlideItem ): void => {
        if ( !s.isDefault && s.url.startsWith( 'blob:' ) ) {
          URL.revokeObjectURL( s.url );
        }
      } );

      // 2. Restore config & export settings
      config = {
        ...config,
        ...record.config,
      };
      exportFormat = record.exportFormat;
      exportResolution = record.exportResolution;
      exportFps = record.exportFps;
      audioMode = record.audioMode;

      // 3. Restore slides (default + IndexedDB blobs)
      const restoredSlides: SlideItem[] = [];
      for ( const item of record.slides ) {
        if ( item.isDefault && item.url ) {
          restoredSlides.push( createSlideFromUrl( item.name, item.url, true ) );
        } else if ( item.blobKey ) {
          const blob: Blob | null = await getMediaBlob( item.blobKey );
          if ( blob ) {
            persistedBlobKeys.add( item.blobKey );
            const objUrl: string = URL.createObjectURL( blob );
            restoredSlides.push( createSlideFromUrl( item.name, objUrl, false, item.blobKey, blob ) );
          }
        }
      }
      slides = restoredSlides;

      // 4. Restore single audio track
      if ( record.audioTrack ) {
        const savedSingle = record.audioTrack;
        if ( savedSingle.libraryTrackId ) {
          const loaded = await loadMusicLibraryTrack( savedSingle.libraryTrackId );
          audioTrack = {
            fileName		: loaded.fileName,
            buffer			: loaded.buffer,
            peaks			: loaded.peaks,
            duration		: loaded.duration,
            trimStart		: savedSingle.trimStart,
            trimEnd			: Math.min( loaded.duration, savedSingle.trimEnd ),
            volume			: savedSingle.volume,
            muted			: savedSingle.muted,
            loop			: savedSingle.loop,
            fadeIn			: savedSingle.fadeIn,
            fadeOut			: savedSingle.fadeOut,
            lockToDuration	: savedSingle.lockToDuration,
            libraryTrackId	: savedSingle.libraryTrackId,
          };
        } else if ( savedSingle.blobKey ) {
          const blob: Blob | null = await getMediaBlob( savedSingle.blobKey );
          if ( blob ) {
            persistedBlobKeys.add( savedSingle.blobKey );
            const decoded = await decodeAudioBuffer( await blob.arrayBuffer() );
            audioTrack = {
              fileName		: savedSingle.fileName,
              buffer		: decoded.buffer,
              peaks			: decoded.peaks,
              duration		: decoded.duration,
              trimStart		: savedSingle.trimStart,
              trimEnd		: Math.min( decoded.duration, savedSingle.trimEnd ),
              volume		: savedSingle.volume,
              muted			: savedSingle.muted,
              loop			: savedSingle.loop,
              fadeIn		: savedSingle.fadeIn,
              fadeOut		: savedSingle.fadeOut,
              lockToDuration: savedSingle.lockToDuration,
              blobKey		: savedSingle.blobKey,
              sourceBlob	: blob,
            };
          } else {
            audioTrack = null;
          }
        } else {
          audioTrack = null;
        }
      } else {
        audioTrack = null;
      }

      // 5. Restore playlist tracks (with live AudioLoadingOverlay if there are tracks)
      const savedPlTracks = record.audioPlaylist.tracks;
      const restoredPlaylistTracks: PlaylistTrackItem[] = [];

      if ( savedPlTracks.length > 0 ) {
        isLoadingAudio = true;
        audioLoadCancelled = false;
        audioLoadingProgress = {
          active			: true,
          total				: savedPlTracks.length,
          completed			: 0,
          failed			: 0,
          totalBytes		: 0,
          currentFileName	: savedPlTracks[ 0 ].fileName,
          canCancel			: false,
          cancelling		: false,
        };

        const sharedCtx: AudioContext = createAudioContext();
        let doneCount: number = 0;
        let failCount: number = 0;

        try {
          await new Promise<void>( ( resolve ) => window.setTimeout( resolve, 16 ) );
          for ( let i = 0; i < savedPlTracks.length; i += 3 ) {
            const batch = savedPlTracks.slice( i, i + 3 );
            const results: ( PlaylistTrackItem | null )[] = await Promise.all(
              batch.map( async ( item ): Promise<PlaylistTrackItem | null> => {
                try {
                  if ( item.libraryTrackId ) {
                    const loaded = await loadMusicLibraryTrack( item.libraryTrackId );
                    return {
                      id				: item.id,
                      fileName			: loaded.fileName,
                      buffer			: loaded.buffer,
                      duration			: loaded.duration,
                      libraryTrackId	: item.libraryTrackId,
                    };
                  }
                  if ( item.blobKey ) {
                    const blob: Blob | null = await getMediaBlob( item.blobKey );
                    if ( blob ) {
                      persistedBlobKeys.add( item.blobKey );
                      const buffer: AudioBuffer = await sharedCtx.decodeAudioData( await blob.arrayBuffer() );
                      return {
                        id			: item.id,
                        fileName	: item.fileName,
                        buffer		: buffer,
                        duration	: buffer.duration,
                        blobKey		: item.blobKey,
                        sourceBlob	: blob,
                      };
                    }
                  }
                  failCount++;
                  return null;
                } catch {
                  failCount++;
                  return null;
                } finally {
                  doneCount++;
                  audioLoadingProgress = {
                    ...audioLoadingProgress,
                    completed		: doneCount,
                    failed			: failCount,
                    currentFileName	: item.fileName,
                  };
                }
              } )
            );

            for ( const r of results ) {
              if ( r ) restoredPlaylistTracks.push( r );
            }
            await new Promise<void>( ( resolve ) => window.setTimeout( resolve, 12 ) );
          }
        } finally {
          if ( sharedCtx.state !== 'closed' ) {
            void sharedCtx.close();
          }
          isLoadingAudio = false;
          audioLoadingProgress = {
            ...audioLoadingProgress,
            active	: false,
          };
        }
      }

      audioPlaylist = {
        ...record.audioPlaylist,
        tracks	: restoredPlaylistTracks,
      };

      currentProjectId = record.id;
      currentProjectName = record.name;
      currentProjectCreatedAt = record.createdAt;
      hasUnsavedChanges = false;
      // Snapshot signature on next microtask after reactive state settles
      await Promise.resolve();
      lastSavedSignature = projectStateSignature;
    } finally {
      isRestoringProject = false;
    }
  }

  function handleGlobalKeydown(e: KeyboardEvent) {
    if ( e.key === 'Escape' && projectsModalOpen ) {
      projectsModalOpen = false;
      return;
    }
    if ( e.key === 'Escape' && showExportAudioWarning ) {
      showExportAudioWarning = false;
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    if (e.code === 'Space') {
      e.preventDefault();
      handleTogglePlay();
    }
  }

  onMount(() => {
    loadStarterGallery();
    savedProjects = listSavedProjects();
    storageBytes = getLocalStorageCompressedBytes();
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if ( autoSaveTimer !== null ) window.clearTimeout( autoSaveTimer );
    audioEngine.dispose();
    exportAbort?.abort();
    if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    slides.forEach((s) => {
      if (!s.isDefault && s.url.startsWith('blob:')) {
        URL.revokeObjectURL(s.url);
      }
    });
  });
</script>

<svelte:window onkeydown={handleGlobalKeydown} />

<div class="relative min-h-screen flex flex-col bg-[#F2F4FB] dark:bg-[#070913] text-slate-900 dark:text-slate-100 transition-colors duration-300 overflow-x-clip">
  <!-- Ambient Aurora Backdrop Mesh (enhances glassmorphism blur depth) -->
  <div class="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
    <div
      class="absolute -top-32 -left-24 w-[520px] h-[520px] rounded-full bg-indigo-400/22 dark:bg-indigo-600/22 blur-[120px]"
    ></div>
    <div
      class="absolute -top-24 right-[-6%] w-[460px] h-[460px] rounded-full bg-cyan-400/20 dark:bg-cyan-500/16 blur-[120px]"
    ></div>
    <div
      class="absolute bottom-[-18%] left-[28%] w-[560px] h-[420px] rounded-full bg-violet-400/18 dark:bg-violet-600/16 blur-[130px]"
    ></div>
  </div>

  <Header
    {activeTab}
    {isDark}
    {currentProjectId}
    {currentProjectName}
    savedProjectsCount={savedProjects.length}
    {autoSaveEnabled}
    {hasUnsavedChanges}
    {isSavingProject}
    onNavigate={navigateToSection}
    onToggleTheme={toggleTheme}
    onOpenProjects={handleOpenProjectsModal}
    onSaveProject={handleHeaderSaveClick}
    onToggleAutoSave={() => ( autoSaveEnabled = !autoSaveEnabled )}
  />

  <!-- Main Studio Workspace -->
  <main id="top" class="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
    <!-- Workspace Sub-Toolbar: Project Metadata + Inspector Tabs -->
    <div
      class="flex flex-wrap items-center justify-between gap-4 pb-1"
      in:fade={{ duration: 200 }}
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 class="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-950 dark:text-white">
          Estudio de diapositivas
        </h1>
        <div class="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span class="tabular-nums">{validSlides.length} fotos</span>
          <span aria-hidden="true">·</span>
          <span class="font-mono tabular-nums">{formatTime(totalDuration)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {config.sequenceMode === 'random' ? 'Aleatorio' : 'En orden'} ({config.selectedAnimations.length} {config.selectedAnimations.length === 1 ? 'efecto' : 'efectos'})
          </span>
        </div>
      </div>

      <!-- Segmented Inspector Tabs aligned with Right Column -->
      <div
        class="aurora-control w-full xl:w-[380px] grid grid-cols-3 gap-1 p-1 rounded-xl"
        role="tablist"
        aria-label="Secciones de configuración"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'animations'}
          onclick={() => (activeTab = 'animations')}
          class="px-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap {activeTab === 'animations'
            ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs ring-1 ring-indigo-500/25'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}"
        >
          Animaciones
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'audio'}
          onclick={() => (activeTab = 'audio')}
          class="px-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap {activeTab === 'audio'
            ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs ring-1 ring-indigo-500/25'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}"
        >
          Audio
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'export'}
          onclick={() => (activeTab = 'export')}
          class="px-2.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap {activeTab === 'export'
            ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs ring-1 ring-indigo-500/25'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}"
        >
          Exportar
        </button>
      </div>
    </div>

    <!-- Primary 2-Column Studio Grid -->
    <div class="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
      <!-- Left Primary Column: Stage + Slide Filmstrip + Audio Waveform Trimmer -->
      <div class="space-y-5 min-w-0">
        <PreviewStage
          {slides}
          {config}
          {currentTime}
          totalDuration={playbackDuration}
          slidesDuration={totalDuration}
          {isCoveringAudio}
          hasAudio={hasActiveAudio}
          {isPlaying}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onPrevSlide={handlePrevSlide}
          onNextSlide={handleNextSlide}
          onToggleLoop={() => handleUpdateConfig({ loopSlideshow: !config.loopSlideshow })}
          onToggleCoverAudio={() => handleUpdateConfig({ repeatSlidesToAudio: !config.repeatSlidesToAudio })}
          onUploadClick={() => slideTrayRef?.triggerUpload()}
        />

        <div bind:this={slidesSectionEl}>
          <SlideTray
            bind:this={slideTrayRef}
            {slides}
            {activeSlideIndex}
            slideDuration={config.slideDuration}
            {transitionSequence}
            onAddFiles={handleAddFiles}
            onSelectSlide={handleSelectSlide}
            onMoveSlide={handleMoveSlide}
            onDuplicateSlide={handleDuplicateSlide}
            onRemoveSlide={handleRemoveSlide}
            onClearAll={handleClearAllSlides}
            onRestoreSamples={loadStarterGallery}
          />
        </div>

        <div bind:this={audioSectionEl}>
          <AudioTrimEditor
            {audioMode}
            {audioTrack}
            {audioPlaylist}
            {playlistTimeline}
            totalVideoDuration={totalDuration}
            {isCoveringAudio}
            {currentTime}
            {isPlaying}
            {isAuditioningAudio}
            {isDark}
            {isLoadingAudio}
            {audioError}
            onChangeAudioMode={handleChangeAudioMode}
            onUploadAudio={handleUploadAudio}
            onLoadSampleAudio={handleLoadLibraryAudio}
            onUpdateAudio={handleUpdateAudio}
            onMatchExactDuration={handleMatchExactDuration}
            onToggleAudition={handleToggleAuditionAudio}
            onRemoveAudio={handleRemoveAudio}
            onUploadPlaylistFiles={handleUploadPlaylistFiles}
            onAddLibraryTrackToPlaylist={handleAddLibraryTrackToPlaylist}
            onMovePlaylistTrack={handleMovePlaylistTrack}
            onRemovePlaylistTrack={handleRemovePlaylistTrack}
            onClearPlaylist={handleClearPlaylist}
            onUpdatePlaylist={handleUpdatePlaylist}
            onTogglePlaylistTransition={handleTogglePlaylistTransition}
            onRerollPlaylistOrder={handleRerollPlaylistOrder}
            onToggleAuditionPlaylist={handleToggleAuditionPlaylist}
            onSelectPlaylistTrack={handleSelectPlaylistTrack}
            onPrevPlaylistTrack={handlePrevPlaylistTrack}
            onNextPlaylistTrack={handleNextPlaylistTrack}
          />
        </div>
      </div>

      <!-- Right Studio Inspector Column -->
      <div bind:this={inspectorSectionEl} class="min-w-0">
        <InspectorPanel
          {activeTab}
          {config}
          slideCount={validSlides.length}
          {totalDuration}
          {audioMode}
          {audioTrack}
          {audioPlaylist}
          playlistDuration={playlistTimeline.totalDuration}
          {isLoadingAudio}
          onChangeAudioMode={handleChangeAudioMode}
          {exportFormat}
          {exportResolution}
          {exportFps}
          {isExporting}
          {exportProgress}
          {exportStatus}
          {exportError}
          {exportResult}
          onToggleAnimation={handleToggleAnimation}
          onSelectAllAnimations={handleSelectAllAnimations}
          onResetAnimations={handleResetAnimations}
          onUpdateConfig={handleUpdateConfig}
          onRerollRandom={handleRerollRandom}
          onUploadAudioFile={handleUploadAudio}
          onLoadSampleAudio={handleLoadLibraryAudio}
          onUpdateAudio={handleUpdateAudio}
          onMatchExactDuration={handleMatchExactDuration}
          onRemoveAudio={handleRemoveAudio}
          onChangeExportFormat={handleChangeExportFormat}
          onChangeExportResolution={(res) => (exportResolution = res)}
          onChangeExportFps={(fps) => (exportFps = fps)}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
          onDownloadExport={handleDownloadExport}
        />
      </div>
    </div>
  </main>

  <Footer />

  <AudioLoadingOverlay
    progress={audioLoadingProgress}
    onCancel={handleCancelAudioLoad}
  />

  <ProjectsModal
    open={projectsModalOpen}
    mode={projectsModalMode}
    projects={savedProjects}
    {currentProjectId}
    {storageBytes}
    isSaving={isSavingProject}
    saveError={projectSaveError}
    onClose={() => ( projectsModalOpen = false )}
    onChangeMode={( m ) => ( projectsModalMode = m )}
    onSaveNew={handleSaveNewProject}
    onOpenProject={handleOpenSavedProject}
    onRenameProject={handleRenameSavedProject}
    onDeleteProject={handleDeleteSavedProject}
  />

  <!-- Export Warning Modal when Audio Exceeds Slides Duration -->
  {#if showExportAudioWarning}
    <div
      class="fixed inset-0 z-50 bg-[#050711]/75 backdrop-blur-md flex items-center justify-center p-4"
      transition:fade={{ duration: 150 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-audio-warning-title"
    >
      <div
        class="aurora-panel w-full max-w-md rounded-2xl p-5 sm:p-6 space-y-4"
        in:scale={{ start: 0.96, duration: 180 }}
      >
        <div class="flex items-start gap-3">
          <div
            class="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 dark:text-amber-300 shrink-0"
          >
            <Icon name="music" size={18} />
          </div>
          <div class="space-y-1">
            <h2
              id="export-audio-warning-title"
              class="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              Las imágenes no cubren todo el audio
            </h2>
            <p class="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              La repetición automática de fotos solo aplica en la vista previa. Al exportar a video se usará únicamente una pasada de tus fotografías y la música se cortará al terminar la última imagen.
            </p>
          </div>
        </div>

        <div
          class="rounded-xl bg-white/55 dark:bg-slate-950/50 border border-indigo-500/15 dark:border-white/10 p-3.5 space-y-1.5 text-xs"
        >
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Duración del video (fotos)</span>
            <span class="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {formatTime(totalDuration)}
            </span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Duración del audio seleccionado</span>
            <span class="font-mono tabular-nums font-semibold text-amber-600 dark:text-amber-300">
              {formatTime(selectedAudioDuration)}
            </span>
          </div>
        </div>

        <p class="text-xs text-slate-500 dark:text-slate-400">
          ¿Estás seguro de que quieres crear el video de todas formas?
        </p>

        <div class="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onclick={() => (showExportAudioWarning = false)}
            class="px-4 py-2 rounded-xl border border-indigo-500/20 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 hover:bg-indigo-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onclick={handleConfirmExportAnyway}
            class="aurora-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Icon name="download" size={14} />
            <span>Crear video de todas formas</span>
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>
