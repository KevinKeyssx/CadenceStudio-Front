<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fade, scale } from 'svelte/transition';
  import Icon from './Icon.svelte';
  import { renderSlideshowFrame, type FrameStateInfo } from '../lib/renderer';
  import {
    ANIMATIONS,
    formatTime,
    getDimensions,
    type RenderConfig,
    type SlideItem,
  } from '../lib/types';

  let {
    slides,
    config,
    currentTime,
    totalDuration,
    slidesDuration,
    isCoveringAudio,
    hasAudio,
    isPlaying,
    onTogglePlay,
    onSeek,
    onPrevSlide,
    onNextSlide,
    onToggleLoop,
    onToggleCoverAudio,
    onUploadClick,
  }: {
    slides: SlideItem[];
    config: RenderConfig;
    currentTime: number;
    totalDuration: number;
    slidesDuration: number;
    isCoveringAudio: boolean;
    hasAudio: boolean;
    isPlaying: boolean;
    onTogglePlay: () => void;
    onSeek: (timeSec: number) => void;
    onPrevSlide: () => void;
    onNextSlide: () => void;
    onToggleLoop: () => void;
    onToggleCoverAudio: () => void;
    onUploadClick: () => void;
  } = $props();

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let fullscreenCanvasEl: HTMLCanvasElement | undefined = $state();
  let immersiveContainerEl: HTMLDivElement | undefined = $state();
  let immersiveCanvasEl: HTMLCanvasElement | undefined = $state();
  let scrubberEl: HTMLDivElement | undefined = $state();
  let isScrubbing = $state(false);
  let fullscreenOpen = $state(false);
  let immersiveOpen = $state(false);
  let immersiveUiVisible = $state(false);
  let hideUiTimer: number | null = null;
  let frameInfo = $state<FrameStateInfo>({
    currentSlideIndex: 0,
    nextSlideIndex: 0,
    inTransition: false,
    transitionProgress: 0,
    activeAnimation: null,
  });

  const canvasDims = $derived(getDimensions(config.aspectRatio, '720p', false));
  const immersiveDims = $derived( getDimensions( config.aspectRatio, '1080p', false ) );
  const validSlides = $derived(slides.filter((s) => s.loaded && !s.error && s.img));
  const progressPct = $derived(totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0);

  const cycleDividerPcts = $derived.by( (): number[] => {
    if ( validSlides.length <= 1 || totalDuration <= 0 ) return [];
    if ( isCoveringAudio && slidesDuration > 0 && totalDuration > slidesDuration ) {
      const markers: number[] = [];
      for ( let t = slidesDuration; t < totalDuration - 0.1; t += slidesDuration ) {
        markers.push( ( t / totalDuration ) * 100 );
      }
      return markers;
    }
    return validSlides.slice( 1 ).map( ( _, idx: number ): number => ( ( idx + 1 ) / validSlides.length ) * 100 );
  } );

  const activeAnimLabel = $derived.by(() => {
    if (!frameInfo.activeAnimation) return null;
    return ANIMATIONS.find((a) => a.id === frameInfo.activeAnimation)?.label ?? null;
  });

  $effect(() => {
    // Track all reactive dependencies explicitly
    const _slides = slides;
    const _time = currentTime;
    const _wrap: boolean = isCoveringAudio;
    const _cfg = {
      slideDuration: config.slideDuration,
      transitionDuration: config.transitionDuration,
      selectedAnimations: config.selectedAnimations,
      sequenceMode: config.sequenceMode,
      randomSeed: config.randomSeed,
      aspectRatio: config.aspectRatio,
      fitMode: config.fitMode,
      ambientMotion: config.ambientMotion,
      loopSlideshow: config.loopSlideshow,
      repeatSlidesToAudio: config.repeatSlidesToAudio,
      bgColor: config.bgColor,
    };
    const { width, height } = canvasDims;

    if (canvasEl) {
      if (canvasEl.width !== width || canvasEl.height !== height) {
        canvasEl.width = width;
        canvasEl.height = height;
      }
      const ctx = canvasEl.getContext('2d');
      if (ctx) {
        frameInfo = renderSlideshowFrame( ctx, width, height, _slides, _time, _cfg, { wrapSlides: _wrap } );
      }
    }

    if (fullscreenOpen && fullscreenCanvasEl) {
      if (fullscreenCanvasEl.width !== width || fullscreenCanvasEl.height !== height) {
        fullscreenCanvasEl.width = width;
        fullscreenCanvasEl.height = height;
      }
      const fctx = fullscreenCanvasEl.getContext('2d');
      if (fctx) {
        renderSlideshowFrame( fctx, width, height, _slides, _time, _cfg, { wrapSlides: _wrap } );
      }
    }

    if ( immersiveOpen && immersiveCanvasEl ) {
      const { width: immW, height: immH } = immersiveDims;
      if ( immersiveCanvasEl.width !== immW || immersiveCanvasEl.height !== immH ) {
        immersiveCanvasEl.width = immW;
        immersiveCanvasEl.height = immH;
      }
      const ictx: CanvasRenderingContext2D | null = immersiveCanvasEl.getContext( '2d' );
      if ( ictx ) {
        renderSlideshowFrame( ictx, immW, immH, _slides, _time, _cfg, { wrapSlides: _wrap } );
      }
    }
  });

  function seekFromPointer(clientX: number) {
    if (!scrubberEl || totalDuration <= 0) return;
    const rect = scrubberEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * totalDuration);
  }

  function handlePointerDown(e: PointerEvent) {
    if (totalDuration <= 0) return;
    isScrubbing = true;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    seekFromPointer(e.clientX);
  }

  function handlePointerMove(e: PointerEvent) {
    if (!isScrubbing) return;
    seekFromPointer(e.clientX);
  }

  function handlePointerUp(e: PointerEvent) {
    if (!isScrubbing) return;
    isScrubbing = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  }

  function clearHideUiTimer(): void {
    if ( hideUiTimer !== null ) {
      window.clearTimeout( hideUiTimer );
      hideUiTimer = null;
    }
  }

  function revealImmersiveUiBriefly(): void {
    immersiveUiVisible = true;
    clearHideUiTimer();
    hideUiTimer = window.setTimeout( (): void => {
      immersiveUiVisible = false;
      hideUiTimer = null;
    }, 2000 );
  }

  function openImmersiveMode(): void {
    fullscreenOpen = false;
    immersiveOpen = true;
    immersiveUiVisible = false;
    clearHideUiTimer();

    if ( !isPlaying && validSlides.length > 0 ) {
      onTogglePlay();
    }

    if ( immersiveContainerEl && immersiveContainerEl.requestFullscreen ) {
      void immersiveContainerEl.requestFullscreen().catch( (): void => {
        // Fallback: fixed 100vw x 100vh overlay remains active even if native fullscreen is blocked
      } );
    }
  }

  function closeImmersiveMode(): void {
    immersiveOpen = false;
    immersiveUiVisible = false;
    clearHideUiTimer();

    if ( document.fullscreenElement === immersiveContainerEl && document.exitFullscreen ) {
      void document.exitFullscreen().catch( (): void => {
        // Ignore
      } );
    }
  }

  function handleFullscreenChange(): void {
    if ( !document.fullscreenElement && immersiveOpen ) {
      immersiveOpen = false;
      immersiveUiVisible = false;
      clearHideUiTimer();
    }
  }

  function handleKeydown( e: KeyboardEvent ): void {
    if ( e.key === 'Escape' ) {
      if ( immersiveOpen ) {
        closeImmersiveMode();
        return;
      }
      if ( fullscreenOpen ) {
        fullscreenOpen = false;
      }
      return;
    }
    if ( immersiveOpen ) {
      if ( e.key === 'ArrowLeft' ) {
        e.preventDefault();
        onPrevSlide();
      } else if ( e.key === 'ArrowRight' ) {
        e.preventDefault();
        onNextSlide();
      }
    }
  }

  onMount( (): (() => void) => {
    document.addEventListener( 'fullscreenchange', handleFullscreenChange );
    return (): void => {
      document.removeEventListener( 'fullscreenchange', handleFullscreenChange );
    };
  } );

  onDestroy( (): void => {
    clearHideUiTimer();
  } );
</script>

<svelte:window onkeydown={handleKeydown} />

<section
  class="aurora-panel flex flex-col rounded-2xl overflow-hidden transition-colors duration-200"
  aria-label="Escenario de vista previa"
>
  <!-- Stage Viewport -->
  <div
    class="relative flex items-center justify-center bg-[#080B18] dark:bg-[#050711] bg-[radial-gradient(ellipse_at_center,rgba(99,102,241,0.16),transparent_70%)] min-h-[300px] sm:min-h-[390px] lg:min-h-[430px] p-4 sm:p-6 overflow-hidden"
  >
    {#if validSlides.length > 0}
      <div
        class="relative flex items-center justify-center max-h-[400px] w-full transition-all duration-300 ease-out"
      >
        <canvas
          bind:this={canvasEl}
          onclick={onTogglePlay}
          class="max-h-[390px] max-w-full rounded-xl shadow-[0_20px_50px_rgba(0,0,0,0.55)] cursor-pointer object-contain ring-1 ring-white/15"
          style:aspect-ratio={`${canvasDims.width} / ${canvasDims.height}`}
        ></canvas>

        <!-- Minimal floating actions: Lightbox & True Immersive Mode (F11) -->
        <div class="absolute top-3 right-3 flex flex-col gap-2">
          <button
            type="button"
            onclick={() => (fullscreenOpen = true)}
            title="Vista pantalla completa"
            aria-label="Abrir vista previa en pantalla completa"
            class="p-2 rounded-xl bg-slate-950/55 hover:bg-indigo-600/80 border border-white/15 text-white/90 hover:text-white backdrop-blur-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <Icon name="maximize" size={16} />
          </button>

          <button
            type="button"
            onclick={openImmersiveMode}
            title="Modo inmersivo (pantalla completa real)"
            aria-label="Abrir modo inmersivo a pantalla completa real"
            class="p-2 rounded-xl bg-slate-950/55 hover:bg-cyan-600/85 border border-white/15 text-white/90 hover:text-white backdrop-blur-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
          >
            <Icon name="expand" size={16} />
          </button>
        </div>

        <!-- Subtle gradient scrim at bottom-left showing current slide & active transition -->
        <div
          class="pointer-events-none absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-slate-950/60 border border-white/12 backdrop-blur-md text-xs text-white/90 flex items-center gap-2 shadow-lg"
        >
          <span class="font-mono tabular-nums font-medium text-indigo-200">
            {String(frameInfo.currentSlideIndex + 1).padStart(2, '0')} / {String(validSlides.length).padStart(2, '0')}
          </span>
          {#if activeAnimLabel}
            <span class="text-white/35" aria-hidden="true">·</span>
            <span class="text-cyan-300 font-medium" transition:fade={{ duration: 120 }}>
              {activeAnimLabel}
            </span>
          {:else if validSlides[frameInfo.currentSlideIndex]}
            <span class="text-white/35" aria-hidden="true">·</span>
            <span class="truncate max-w-[200px] text-white/85">
              {validSlides[frameInfo.currentSlideIndex].name.replace(/\.[^.]+$/, '')}
            </span>
          {/if}
        </div>
      </div>
    {:else}
      <!-- Empty Stage State -->
      <div
        class="flex flex-col items-center justify-center text-center py-14 px-6 max-w-md"
        in:fade={{ duration: 180 }}
      >
        <div
          class="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 backdrop-blur-md flex items-center justify-center text-indigo-300 mb-4"
        >
          <Icon name="image" size={26} />
        </div>
        <h2 class="font-display text-lg font-semibold text-white mb-1.5">
          Tu lienzo está listo para animar
        </h2>
        <p class="text-sm text-slate-400 mb-6 leading-relaxed">
          Sube todas las fotos que quieras combinar en tu secuencia animada y configura sus transiciones.
        </p>
        <button
          type="button"
          onclick={onUploadClick}
          class="aurora-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium cursor-pointer whitespace-nowrap"
        >
          <Icon name="upload" size={16} />
          Subir fotografías
        </button>
      </div>
    {/if}
  </div>

  <!-- Scrubber + Cinema Transport Controls -->
  <div class="px-4 sm:px-5 py-3.5 border-t border-indigo-500/10 dark:border-white/[0.07] space-y-3">
    <!-- Timeline Scrubber Bar -->
    <div
      bind:this={scrubberEl}
      role="slider"
      tabindex="0"
      aria-label="Línea de tiempo de la animación"
      aria-valuemin={0}
      aria-valuemax={totalDuration}
      aria-valuenow={Number(currentTime.toFixed(2))}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerUp}
      onkeydown={(e) => {
        if (e.key === 'ArrowRight') onSeek(Math.min(totalDuration, currentTime + 0.5));
        if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 0.5));
      }}
      class="group relative h-6 flex items-center cursor-pointer select-none touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
    >
      <!-- Track background with slide segment notches -->
      <div class="relative w-full h-2 rounded-full bg-slate-200/90 dark:bg-slate-800/90 overflow-hidden">
        <!-- Played fill -->
        <div
          class="absolute inset-y-0 left-0 bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 rounded-full"
          style:width={`${progressPct}%`}
        ></div>

        <!-- Slide / Cycle boundary dividers -->
        {#if cycleDividerPcts.length > 0}
          {#each cycleDividerPcts as pct}
            <div
              class="absolute inset-y-0 w-px bg-white/80 dark:bg-slate-950/80"
              style:left={`${pct}%`}
            ></div>
          {/each}
        {/if}
      </div>

      <!-- Playhead Thumb -->
      <div
        class="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-indigo-600 dark:bg-cyan-400 border-2 border-white dark:border-slate-950 shadow-[0_0_10px_rgba(99,102,241,0.5)] transition-transform duration-150 group-hover:scale-125"
        style:left={`${progressPct}%`}
      ></div>
    </div>

    <!-- Transport Row -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          onclick={onPrevSlide}
          disabled={validSlides.length === 0}
          aria-label="Diapositiva anterior"
          class="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:bg-indigo-500/10 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Icon name="skip-back" size={16} />
        </button>

        <button
          type="button"
          onclick={onTogglePlay}
          disabled={validSlides.length === 0}
          aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir animación'}
          class="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-xs font-semibold shadow-sm disabled:opacity-40 transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Icon name={isPlaying ? 'pause' : 'play'} size={14} />
          <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
        </button>

        <button
          type="button"
          onclick={onNextSlide}
          disabled={validSlides.length === 0}
          aria-label="Siguiente diapositiva"
          class="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-indigo-700 dark:hover:text-indigo-200 hover:bg-indigo-500/10 disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Icon name="skip-forward" size={16} />
        </button>

        <button
          type="button"
          onclick={onToggleLoop}
          aria-pressed={config.loopSlideshow}
          title={config.loopSlideshow ? 'Bucle activado' : 'Bucle desactivado'}
          class="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap {config.loopSlideshow
            ? 'bg-indigo-500/14 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-500/25'
            : 'text-slate-500 dark:text-slate-400 hover:bg-indigo-500/8'}"
        >
          <Icon name="repeat" size={14} />
          <span class="hidden sm:inline">Bucle</span>
        </button>

        {#if hasAudio}
          <button
            type="button"
            onclick={onToggleCoverAudio}
            aria-pressed={config.repeatSlidesToAudio}
            title="Repetir fotos cíclicamente en vista previa hasta cubrir todo el audio (no aplica al exportar a video)"
            class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap {config.repeatSlidesToAudio
              ? 'bg-cyan-500/14 text-cyan-700 dark:text-cyan-300 ring-1 ring-cyan-500/25'
              : 'text-slate-500 dark:text-slate-400 hover:bg-indigo-500/8'}"
          >
            <Icon name="music" size={13} />
            <span class="hidden sm:inline">Cubrir audio</span>
          </button>
        {/if}
      </div>

      <!-- Clean Unboxed Timecode & Technical Metadata -->
      <div class="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
        <span class="font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium">
          {formatTime(currentTime)}
        </span>
        <span aria-hidden="true">/</span>
        <span class="font-mono tabular-nums">
          {formatTime(totalDuration)}
        </span>
        <span class="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
        <span class="hidden sm:inline font-mono tabular-nums">
          {config.aspectRatio}
        </span>
      </div>
    </div>
  </div>
</section>

<!-- Fullscreen Lightbox Modal -->
{#if fullscreenOpen}
  <div
    class="fixed inset-0 z-50 bg-[#050711]/90 backdrop-blur-2xl flex flex-col items-center justify-center p-6"
    transition:fade={{ duration: 160 }}
    role="dialog"
    aria-modal="true"
    aria-label="Vista previa en pantalla completa"
  >
    <div class="w-full max-w-6xl flex items-center justify-between mb-4">
      <div class="flex items-center gap-3 text-sm text-slate-300">
        <span class="font-display font-semibold text-white">Vista previa</span>
        <span class="text-slate-600" aria-hidden="true">·</span>
        <span class="font-mono tabular-nums text-xs text-slate-400">
          {formatTime(currentTime)} / {formatTime(totalDuration)}
        </span>
      </div>
      <button
        type="button"
        onclick={() => (fullscreenOpen = false)}
        aria-label="Cerrar pantalla completa"
        class="p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 backdrop-blur-md text-slate-200 transition-colors cursor-pointer"
      >
        <Icon name="x" size={18} />
      </button>
    </div>

    <div
      class="flex-1 w-full flex items-center justify-center min-h-0"
      in:scale={{ start: 0.96, duration: 200 }}
    >
      <canvas
        bind:this={fullscreenCanvasEl}
        onclick={onTogglePlay}
        class="max-h-[78vh] max-w-full rounded-xl shadow-2xl cursor-pointer ring-1 ring-white/15"
        style:aspect-ratio={`${canvasDims.width} / ${canvasDims.height}`}
      ></canvas>
    </div>

    <div class="mt-5 flex items-center gap-3">
      <button
        type="button"
        onclick={onPrevSlide}
        class="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 backdrop-blur-md text-slate-200 transition-colors cursor-pointer"
        aria-label="Anterior"
      >
        <Icon name="skip-back" size={18} />
      </button>
      <button
        type="button"
        onclick={onTogglePlay}
        class="aurora-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium cursor-pointer"
      >
        <Icon name={isPlaying ? 'pause' : 'play'} size={16} />
        <span>{isPlaying ? 'Pausar' : 'Reproducir'}</span>
      </button>
      <button
        type="button"
        onclick={onNextSlide}
        class="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 backdrop-blur-md text-slate-200 transition-colors cursor-pointer"
        aria-label="Siguiente"
      >
        <Icon name="skip-forward" size={18} />
      </button>
    </div>
  </div>
{/if}

<!-- True Immersive Mode (Native Fullscreen / F11 edge-to-edge, zero chrome) -->
<div
  bind:this={immersiveContainerEl}
  onmousemove={revealImmersiveUiBriefly}
  role="dialog"
  tabindex="-1"
  aria-modal="true"
  aria-label="Modo inmersivo"
  class={immersiveOpen
    ? `fixed inset-0 z-[100] w-screen h-screen bg-black flex items-center justify-center overflow-hidden select-none ${immersiveUiVisible ? '' : 'cursor-none'}`
    : 'hidden'}
>
  <canvas
    bind:this={immersiveCanvasEl}
    onclick={onTogglePlay}
    class="w-full h-full object-contain block"
  ></canvas>

  <button
    type="button"
    onclick={closeImmersiveMode}
    aria-label="Salir del modo inmersivo"
    title="Salir del modo inmersivo (Esc)"
    class="fixed top-4 right-4 p-2.5 rounded-full bg-black/50 hover:bg-black/80 border border-white/15 text-white/85 hover:text-white backdrop-blur-md transition-opacity duration-300 cursor-pointer {immersiveUiVisible
      ? 'opacity-100'
      : 'opacity-0 pointer-events-none'}"
  >
    <Icon name="x" size={18} />
  </button>
</div>
