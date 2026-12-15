<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import logoUrl from './assets/logo/cadence-studio-right.avif';
  import AudioTrimEditor from './components/AudioTrimEditor.svelte';
  import Icon from './components/Icon.svelte';
  import InspectorPanel, { type InspectorTab } from './components/InspectorPanel.svelte';
  import PreviewStage from './components/PreviewStage.svelte';
  import SlideTray from './components/SlideTray.svelte';
  import {
    AudioPreviewEngine,
    decodeAudioFile,
  } from './lib/audio';
  import { loadMusicLibraryTrack } from './musics';
  import { exportSlideshowGif, exportSlideshowVideo } from './lib/exporter';
  import { getTotalDuration } from './lib/renderer';
  import {
    ANIMATIONS,
    buildTransitionSequence,
    formatTime,
    STARTER_SLIDES_DATA,
    type AnimationId,
    type AudioTrackState,
    type ExportFormat,
    type ExportResolution,
    type ExportResult,
    type RenderConfig,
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
  let audioTrack = $state<AudioTrackState | null>(null);
  let isLoadingAudio = $state(false);
  let audioError = $state<string | null>(null);
  let isAuditioningAudio = $state(false);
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

  const validSlides = $derived(slides.filter((s) => s.loaded && !s.error && s.img));
  const totalDuration = $derived(getTotalDuration(validSlides.length, config.slideDuration));
  const selectedAudioDuration = $derived(
    audioTrack ? Math.max( 0.1, audioTrack.trimEnd - audioTrack.trimStart ) : 0
  );
  const isAudioLongerThanSlides = $derived(
    audioTrack !== null &&
      !audioTrack.muted &&
      audioTrack.volume > 0 &&
      totalDuration > 0 &&
      selectedAudioDuration > totalDuration + 0.15
  );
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
  $effect(() => {
    if (audioTrack) {
      audioEngine.updateVolume(audioTrack.volume, audioTrack.muted);
    }
  });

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
    const initialTrack = untrack(() => audioTrack);
    const startPos = untrack(() => currentTime);
    if (initialTrack) {
      audioEngine.start(initialTrack, startPos);
    }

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
          if (audioTrack) {
            audioEngine.start(audioTrack, currentTime);
          }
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

  function createSlideFromUrl(name: string, url: string, isDefault = false): SlideItem {
    const id = `slide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const item: SlideItem = {
      id,
      name,
      url,
      img: null,
      width: 0,
      height: 0,
      loaded: false,
      error: false,
      isDefault,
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
      return createSlideFromUrl(file.name, objectUrl, false);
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
    const dup = createSlideFromUrl(`${target.name.replace(/\.[^.]+$/, '')} (copia)`, target.url, target.isDefault);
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
    if (isPlaying && audioTrack) {
      audioEngine.start(audioTrack, clamped);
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

  async function handleUploadAudio(file: File) {
    isLoadingAudio = true;
    audioError = null;
    try {
      const { buffer, peaks, duration } = await decodeAudioFile(file);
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
      };
      if (isPlaying) {
        audioEngine.start(audioTrack, currentTime);
      }
    } catch {
      audioError = 'No se pudo leer este archivo de audio. Prueba con MP3, WAV u OGG.';
    } finally {
      isLoadingAudio = false;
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
    audioEngine.stop();
    audioTrack = null;
    audioError = null;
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
              audioTrack,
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

  function handleGlobalKeydown(e: KeyboardEvent) {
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
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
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

  <!-- Top Bar Contract: Exactly 3 Zones -->
  <header
    class="aurora-header sticky top-0 z-30 h-14 transition-colors duration-200"
  >
    <div class="max-w-[1440px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
      <!-- Zone 1: Brand Logo -->
      <a
        href="#top"
        onclick={(e) => {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        aria-label="Cadence Studio — Ir al inicio"
        class="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
      >
        <img
          src={logoUrl}
          alt="Cadence Studio"
          class="h-8 sm:h-9 w-auto object-contain select-none"
        />
      </a>

      <!-- Zone 2: Clean Single-Line Nav Links -->
      <nav
        class="hidden md:flex items-center gap-7 text-sm font-medium text-slate-500 dark:text-slate-400"
        aria-label="Navegación del estudio"
      >
        <button
          type="button"
          onclick={() => navigateToSection('slides')}
          class="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Diapositivas
        </button>
        <button
          type="button"
          onclick={() => navigateToSection('animations')}
          class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'animations'
            ? 'text-indigo-600 dark:text-indigo-300 font-semibold'
            : 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
        >
          Animaciones
        </button>
        <button
          type="button"
          onclick={() => navigateToSection('audio')}
          class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'audio'
            ? 'text-indigo-600 dark:text-indigo-300 font-semibold'
            : 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
        >
          Música
        </button>
        <button
          type="button"
          onclick={() => navigateToSection('export')}
          class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'export'
            ? 'text-indigo-600 dark:text-indigo-300 font-semibold'
            : 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
        >
          Video y GIF
        </button>
      </nav>

      <!-- Zone 3: Theme Toggle -->
      <div class="shrink-0">
        <button
          type="button"
          onclick={toggleTheme}
          aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
          class="aurora-control inline-flex items-center gap-2 px-3.5 py-2 rounded-xl hover:border-indigo-400/50 dark:hover:border-indigo-400/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span class="inline-flex transition-transform duration-300 {isDark ? 'rotate-0' : 'rotate-180'}">
            <Icon name={isDark ? 'sun' : 'moon'} size={15} class={isDark ? 'text-amber-300' : 'text-indigo-600'} />
          </span>
          <span>{isDark ? 'Tema claro' : 'Tema oscuro'}</span>
        </button>
      </div>
    </div>
  </header>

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
          hasAudio={audioTrack !== null}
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
            {audioTrack}
            totalVideoDuration={totalDuration}
            {isCoveringAudio}
            {currentTime}
            {isPlaying}
            {isAuditioningAudio}
            {isDark}
            {isLoadingAudio}
            {audioError}
            onUploadAudio={handleUploadAudio}
            onLoadSampleAudio={handleLoadLibraryAudio}
            onUpdateAudio={handleUpdateAudio}
            onMatchExactDuration={handleMatchExactDuration}
            onToggleAudition={handleToggleAuditionAudio}
            onRemoveAudio={handleRemoveAudio}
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
          {audioTrack}
          {isLoadingAudio}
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
