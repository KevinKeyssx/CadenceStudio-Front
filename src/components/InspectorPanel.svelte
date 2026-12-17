<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import Icon from './Icon.svelte';
  import {
    ANIMATIONS,
    ASPECT_RATIOS,
    formatBytes,
    formatTime,
    getDimensions,
    type AnimationId,
    type AspectRatioId,
    type AudioPlaylistConfig,
    type AudioSourceMode,
    type AudioTrackState,
    type ExportFormat,
    type ExportResolution,
    type ExportResult,
    type FitMode,
    type RenderConfig,
    type SequenceMode,
  } from '../lib/types';
  import { MUSIC_LIBRARY } from '../musics';

  export type InspectorTab = 'animations' | 'audio' | 'export';

  let {
    activeTab,
    config,
    slideCount,
    totalDuration,
    audioMode,
    audioTrack,
    audioPlaylist,
    playlistDuration,
    isLoadingAudio,
    onChangeAudioMode,
    exportFormat,
    exportResolution,
    exportFps,
    isExporting,
    exportProgress,
    exportStatus,
    exportError,
    exportResult,
    onToggleAnimation,
    onSelectAllAnimations,
    onResetAnimations,
    onUpdateConfig,
    onRerollRandom,
    onUploadAudioFile,
    onLoadSampleAudio,
    onUpdateAudio,
    onMatchExactDuration,
    onRemoveAudio,
    onChangeExportFormat,
    onChangeExportResolution,
    onChangeExportFps,
    onStartExport,
    onCancelExport,
    onDownloadExport,
  }: {
    activeTab: InspectorTab;
    config: RenderConfig;
    slideCount: number;
    totalDuration: number;
    audioMode: AudioSourceMode;
    audioTrack: AudioTrackState | null;
    audioPlaylist: AudioPlaylistConfig;
    playlistDuration: number;
    isLoadingAudio: boolean;
    onChangeAudioMode: ( mode: AudioSourceMode ) => void;
    exportFormat: ExportFormat;
    exportResolution: ExportResolution;
    exportFps: number;
    isExporting: boolean;
    exportProgress: number;
    exportStatus: string;
    exportError: string | null;
    exportResult: ExportResult | null;
    onToggleAnimation: (id: AnimationId) => void;
    onSelectAllAnimations: () => void;
    onResetAnimations: () => void;
    onUpdateConfig: (patch: Partial<RenderConfig>) => void;
    onRerollRandom: () => void;
    onUploadAudioFile: (file: File) => void;
    onLoadSampleAudio: (trackId: string) => void;
    onUpdateAudio: (patch: Partial<AudioTrackState>) => void;
    onMatchExactDuration: () => void;
    onRemoveAudio: () => void;
    onChangeExportFormat: (fmt: ExportFormat) => void;
    onChangeExportResolution: (res: ExportResolution) => void;
    onChangeExportFps: (fps: number) => void;
    onStartExport: () => void;
    onCancelExport: () => void;
    onDownloadExport: () => void;
  } = $props();

  let inspectorAudioInput: HTMLInputElement | undefined = $state();

  const targetDims = $derived(
    getDimensions(config.aspectRatio, exportResolution, exportFormat === 'gif')
  );

  const selectedAudioLen = $derived(
    audioTrack ? Math.max(0.1, audioTrack.trimEnd - audioTrack.trimStart) : 0
  );

  const maxTransition = $derived(Math.max(0.3, Number((config.slideDuration * 0.45).toFixed(1))));

  function handleInspectorAudioChange(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (input.files && input.files[0]) {
      onUploadAudioFile(input.files[0]);
      input.value = '';
    }
  }
</script>

<aside
  class="aurora-panel rounded-2xl flex flex-col overflow-hidden transition-colors duration-200 xl:sticky xl:top-20 xl:max-h-[calc(100vh-6.25rem)]"
  aria-label="Panel de configuración del estudio"
>
  <!-- Tab Body -->
  <div class="flex-1 overflow-y-auto p-4 sm:p-5 studio-scroll">
    {#if activeTab === 'animations'}
      <div class="space-y-6" in:fly={{ y: 8, duration: 180 }}>
        <!-- Sequence Mode: En Orden vs Aleatorio -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
              Orden de animaciones
            </h3>
            {#if config.sequenceMode === 'random'}
              <button
                type="button"
                onclick={onRerollRandom}
                class="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-300 hover:text-indigo-500 transition-colors cursor-pointer"
              >
                <Icon name="refresh" size={12} />
                Mezclar de nuevo
              </button>
            {/if}
          </div>

          <div class="grid grid-cols-2 gap-2">
            {#each [
              { id: 'ordered', label: 'En orden', icon: 'ordered', desc: 'Secuencia cíclica' },
              { id: 'random', label: 'Aleatorio', icon: 'shuffle', desc: 'Mezcla automática' },
            ] as const as mode}
              <button
                type="button"
                onclick={() => onUpdateConfig({ sequenceMode: mode.id as SequenceMode })}
                aria-pressed={config.sequenceMode === mode.id}
                class="flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all duration-150 cursor-pointer backdrop-blur-sm {config.sequenceMode === mode.id
                  ? 'border-indigo-500/75 dark:border-indigo-400/70 bg-indigo-500/[0.08] dark:bg-indigo-500/[0.14] text-slate-900 dark:text-slate-100 shadow-[0_6px_18px_-8px_rgba(99,102,241,0.35)]'
                  : 'border-slate-200/75 dark:border-white/[0.08] hover:border-indigo-300/70 dark:hover:border-indigo-400/35 bg-white/45 dark:bg-slate-900/35 text-slate-600 dark:text-slate-300'}"
              >
                <div
                  class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 {config.sequenceMode === mode.id
                    ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/30'
                    : 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'}"
                >
                  <Icon name={mode.icon} size={15} />
                </div>
                <div class="min-w-0">
                  <div class="text-xs font-semibold leading-tight">{mode.label}</div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {mode.desc}
                  </div>
                </div>
              </button>
            {/each}
          </div>
        </div>

        <!-- Multi-Select Transition Grid -->
        <div class="space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-baseline gap-2">
              <h3 class="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                Efectos seleccionados
              </h3>
              <span class="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-300 font-medium">
                {config.selectedAnimations.length}/{ANIMATIONS.length}
              </span>
            </div>
            <div class="flex items-center gap-2.5 text-xs">
              <button
                type="button"
                onclick={onSelectAllAnimations}
                class="font-medium text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer"
              >
                Todas
              </button>
              <span class="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
              <button
                type="button"
                onclick={onResetAnimations}
                class="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                Restablecer
              </button>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            {#each ANIMATIONS as anim (anim.id)}
              {@const isSelected = config.selectedAnimations.includes(anim.id)}
              <button
                type="button"
                onclick={() => onToggleAnimation(anim.id)}
                aria-pressed={isSelected}
                class="group relative flex flex-col gap-2 p-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer backdrop-blur-sm {isSelected
                  ? 'border-indigo-500/75 dark:border-indigo-400/70 bg-indigo-500/[0.08] dark:bg-indigo-500/[0.14] shadow-[0_6px_18px_-8px_rgba(99,102,241,0.32)]'
                  : 'border-slate-200/75 dark:border-white/[0.08] hover:border-indigo-300/70 dark:hover:border-indigo-400/35 bg-white/45 dark:bg-slate-900/35'}"
              >
                <!-- Live CSS Motion Thumbnail -->
                <div
                  class="relative w-full h-11 rounded-lg bg-slate-200/70 dark:bg-[#080C19]/85 border border-indigo-500/10 dark:border-white/[0.05] overflow-hidden flex items-center justify-center"
                >
                  <div
                    class="w-10 h-6 rounded-[4px] shadow-sm {isSelected
                      ? 'bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400'
                      : 'bg-gradient-to-br from-slate-500 to-slate-700 dark:from-slate-300 dark:to-slate-500'} {anim.previewClass} {isSelected
                      ? ''
                      : 'anim-thumb-idle'}"
                  ></div>
                  <div
                    class="absolute top-1.5 right-1.5 w-4 h-4 rounded-md flex items-center justify-center transition-colors {isSelected
                      ? 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/30'
                      : 'border border-slate-400/60 dark:border-slate-600 bg-white/75 dark:bg-slate-900/75'}"
                  >
                    {#if isSelected}
                      <Icon name="check" size={11} strokeWidth={2.5} />
                    {/if}
                  </div>
                </div>

                <div class="min-w-0">
                  <div class="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {anim.label}
                  </div>
                  <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {anim.shortDesc}
                  </div>
                </div>
              </button>
            {/each}
          </div>
        </div>

        <hr class="border-indigo-500/10 dark:border-white/[0.07]" />

        <!-- Timing & Framing Controls -->
        <div class="space-y-4">
          <h3 class="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Ritmo y encuadre
          </h3>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <label for="slide-dur-range" class="text-slate-600 dark:text-slate-300">
                Duración por foto
              </label>
              <span class="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {config.slideDuration.toFixed(1)} s
              </span>
            </div>
            <input
              id="slide-dur-range"
              type="range"
              min="1.0"
              max="8.0"
              step="0.2"
              value={config.slideDuration}
              oninput={(e) => {
                const nextDur = parseFloat((e.currentTarget as HTMLInputElement).value);
                onUpdateConfig({
                  slideDuration: nextDur,
                  transitionDuration: Math.min(config.transitionDuration, Number((nextDur * 0.45).toFixed(1))),
                });
              }}
              class="studio-slider w-full"
            />
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <label for="trans-dur-range" class="text-slate-600 dark:text-slate-300">
                Duración de transición
              </label>
              <span class="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {config.transitionDuration.toFixed(1)} s
              </span>
            </div>
            <input
              id="trans-dur-range"
              type="range"
              min="0.3"
              max={maxTransition}
              step="0.1"
              value={Math.min(config.transitionDuration, maxTransition)}
              oninput={(e) =>
                onUpdateConfig({
                  transitionDuration: parseFloat((e.currentTarget as HTMLInputElement).value),
                })}
              class="studio-slider w-full"
            />
          </div>

          <!-- Aspect Ratio -->
          <div class="space-y-1.5">
            <span class="block text-xs text-slate-600 dark:text-slate-300">Formato del lienzo</span>
            <div class="grid grid-cols-4 gap-1.5">
              {#each ASPECT_RATIOS as ar}
                <button
                  type="button"
                  onclick={() => onUpdateConfig({ aspectRatio: ar.id as AspectRatioId })}
                  class="py-1.5 px-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer border {config.aspectRatio === ar.id
                    ? 'border-indigo-500/65 bg-indigo-600/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
                    : 'bg-white/55 dark:bg-slate-900/45 border-slate-200/75 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-400/40'}"
                >
                  {ar.id}
                </button>
              {/each}
            </div>
          </div>

          <!-- Fit Mode & Ambient Motion -->
          <div class="grid grid-cols-2 gap-2">
            <div class="space-y-1.5">
              <span class="block text-xs text-slate-600 dark:text-slate-300">Ajuste de foto</span>
              <div class="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/60 dark:bg-slate-950/60 border border-indigo-500/10 dark:border-white/[0.06]">
                {#each [
                  { id: 'cover', label: 'Cubrir' },
                  { id: 'contain', label: 'Ajustar' },
                ] as const as fit}
                  <button
                    type="button"
                    onclick={() => onUpdateConfig({ fitMode: fit.id as FitMode })}
                    class="py-1 rounded-md text-xs font-medium transition-colors cursor-pointer {config.fitMode === fit.id
                      ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'}"
                  >
                    {fit.label}
                  </button>
                {/each}
              </div>
            </div>

            <div class="space-y-1.5">
              <span class="block text-xs text-slate-600 dark:text-slate-300">Zoom continuo</span>
              <button
                type="button"
                onclick={() => onUpdateConfig({ ambientMotion: !config.ambientMotion })}
                aria-pressed={config.ambientMotion}
                class="w-full py-1.5 px-3 rounded-lg text-xs font-medium transition-all cursor-pointer border {config.ambientMotion
                  ? 'border-indigo-500/65 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200 shadow-xs'
                  : 'border-slate-200/80 dark:border-white/[0.08] text-slate-500 dark:text-slate-400'}"
              >
                {config.ambientMotion ? 'Ken Burns activo' : 'Estático'}
              </button>
            </div>
          </div>
        </div>
      </div>

    {:else if activeTab === 'audio'}
      <div class="space-y-5" in:fly={{ y: 8, duration: 180 }}>
        <input
          bind:this={inspectorAudioInput}
          type="file"
          accept="audio/*"
          class="hidden"
          onchange={handleInspectorAudioChange}
        />

        <!-- Mode Indicator / Quick Switch -->
        <div
          class="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-950/60 border border-indigo-500/10 dark:border-white/6"
        >
          <button
            type="button"
            onclick={() => onChangeAudioMode( 'single' )}
            class="py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {audioMode === 'single'
              ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}"
          >
            Pista única
          </button>
          <button
            type="button"
            onclick={() => onChangeAudioMode( 'playlist' )}
            class="py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer {audioMode === 'playlist'
              ? 'bg-white/95 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}"
          >
            Lista ({audioPlaylist.tracks.length})
          </button>
        </div>

        {#if audioMode === 'playlist'}
          <div class="p-3.5 rounded-xl bg-white/55 dark:bg-slate-950/45 border border-indigo-500/15 dark:border-white/8 space-y-2 text-xs">
            <p class="font-semibold text-slate-900 dark:text-slate-100">
              Modo Lista de canciones activo
            </p>
            <p class="text-slate-500 dark:text-slate-400 leading-relaxed">
              Gestiona tus canciones, el orden (en orden o aleatorio) y las transiciones de audio desde la pestaña <strong>Lista de canciones</strong> en el editor inferior.
            </p>
            <div class="flex items-center justify-between pt-1 border-t border-indigo-500/10 dark:border-white/6">
              <span class="text-slate-500 dark:text-slate-400">Canciones en lista</span>
              <span class="font-mono tabular-nums font-semibold text-indigo-600 dark:text-cyan-300">
                {audioPlaylist.tracks.length} · {formatTime( playlistDuration )}
              </span>
            </div>
          </div>
        {:else if !audioTrack}
          <div class="py-6 text-center space-y-4">
            <div
              class="mx-auto w-12 h-12 rounded-2xl bg-indigo-500/12 dark:bg-indigo-500/18 border border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-300"
            >
              <Icon name="music" size={22} />
            </div>
            <div class="space-y-1">
              <h3 class="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Añade música a tus slides
              </h3>
              <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Sube cualquier pista de audio para recortarla al segundo exacto de tu video, controlar volumen y activar bucle.
              </p>
            </div>
            <div class="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onclick={() => inspectorAudioInput?.click()}
                disabled={isLoadingAudio}
                class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <Icon name="upload" size={14} />
                Subir archivo de audio
              </button>

              <div class="pt-2 space-y-1.5 text-left">
                <span class="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isLoadingAudio ? 'Cargando pista...' : 'Biblioteca de música:'}
                </span>
                {#each MUSIC_LIBRARY as track (track.id)}
                  <button
                    type="button"
                    onclick={() => onLoadSampleAudio(track.id)}
                    disabled={isLoadingAudio}
                    class="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-xl border border-indigo-500/20 dark:border-white/[0.1] bg-white/50 dark:bg-slate-900/40 hover:border-indigo-400/60 hover:bg-indigo-500/10 text-left transition-all cursor-pointer disabled:opacity-50"
                  >
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {track.label}
                      </div>
                      <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {track.shortDesc}
                      </div>
                    </div>
                    <Icon name="play" size={13} class="text-indigo-500 dark:text-cyan-300 shrink-0" />
                  </button>
                {/each}
              </div>
            </div>
          </div>
        {:else}
          <!-- Loaded Track Details -->
          <div class="space-y-4">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {audioTrack.fileName}
                </p>
                <p class="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  Original {formatTime(audioTrack.duration)} · Recorte {formatTime(selectedAudioLen)}
                </p>
              </div>
              <button
                type="button"
                onclick={onRemoveAudio}
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                aria-label="Eliminar audio"
              >
                <Icon name="trash" size={14} />
              </button>
            </div>

            <!-- Exact Duration Sync Callout -->
            <div class="p-3.5 rounded-xl bg-white/55 dark:bg-slate-950/45 backdrop-blur-sm border border-indigo-500/15 dark:border-white/[0.08] space-y-2.5">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-600 dark:text-slate-400">Duración del video / GIF</span>
                <span class="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {formatTime(totalDuration)}
                </span>
              </div>
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-600 dark:text-slate-400">Duración del recorte musical</span>
                <span class="font-mono tabular-nums font-semibold text-indigo-600 dark:text-cyan-300">
                  {formatTime(selectedAudioLen)}
                </span>
              </div>
              <button
                type="button"
                onclick={onMatchExactDuration}
                disabled={totalDuration <= 0}
                class="aurora-btn-primary w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Icon name="scissors" size={13} />
                Igualar exactamente al video
              </button>
            </div>

            <!-- Precision Trim Sliders -->
            <div class="space-y-3">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <label for="trim-start-input" class="text-slate-600 dark:text-slate-300">
                    Punto de inicio
                  </label>
                  <span class="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatTime(audioTrack.trimStart)}
                  </span>
                </div>
                <input
                  id="trim-start-input"
                  type="range"
                  min="0"
                  max={Math.max(0, audioTrack.duration - 0.5)}
                  step="0.1"
                  value={audioTrack.trimStart}
                  oninput={(e) => {
                    const nextStart = parseFloat((e.currentTarget as HTMLInputElement).value);
                    if (audioTrack.lockToDuration && totalDuration > 0) {
                      const span = Math.min(audioTrack.duration, totalDuration);
                      const clampedStart = Math.min(audioTrack.duration - span, nextStart);
                      onUpdateAudio({
                        trimStart: Number(clampedStart.toFixed(2)),
                        trimEnd: Number((clampedStart + span).toFixed(2)),
                      });
                    } else {
                      onUpdateAudio({
                        trimStart: Number(Math.min(nextStart, audioTrack.trimEnd - 0.5).toFixed(2)),
                      });
                    }
                  }}
                  class="studio-slider w-full"
                />
              </div>

              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <label for="trim-end-input" class="text-slate-600 dark:text-slate-300">
                    Punto de fin
                  </label>
                  <span class="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatTime(audioTrack.trimEnd)}
                  </span>
                </div>
                <input
                  id="trim-end-input"
                  type="range"
                  min="0.5"
                  max={audioTrack.duration}
                  step="0.1"
                  value={audioTrack.trimEnd}
                  oninput={(e) => {
                    const nextEnd = parseFloat((e.currentTarget as HTMLInputElement).value);
                    if (audioTrack.lockToDuration && totalDuration > 0) {
                      const span = Math.min(audioTrack.duration, totalDuration);
                      const clampedEnd = Math.max(span, nextEnd);
                      onUpdateAudio({
                        trimStart: Number((clampedEnd - span).toFixed(2)),
                        trimEnd: Number(clampedEnd.toFixed(2)),
                      });
                    } else {
                      onUpdateAudio({
                        trimEnd: Number(Math.max(nextEnd, audioTrack.trimStart + 0.5).toFixed(2)),
                      });
                    }
                  }}
                  class="studio-slider w-full"
                />
              </div>
            </div>

            <hr class="border-indigo-500/10 dark:border-white/[0.07]" />

            <!-- Volume, Loop & Fades -->
            <div class="space-y-3.5">
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-xs">
                  <label for="inspector-vol" class="text-slate-600 dark:text-slate-300">Volumen</label>
                  <span class="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {audioTrack.muted ? 'Silenciado' : `${Math.round(audioTrack.volume * 100)}%`}
                  </span>
                </div>
                <input
                  id="inspector-vol"
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.05"
                  value={audioTrack.muted ? 0 : audioTrack.volume}
                  oninput={(e) => {
                    const v = parseFloat((e.currentTarget as HTMLInputElement).value);
                    onUpdateAudio({ volume: v, muted: v === 0 });
                  }}
                  class="studio-slider w-full"
                />
              </div>

              <div class="space-y-2">
                <label class="flex items-center justify-between text-xs cursor-pointer py-1">
                  <span class="text-slate-700 dark:text-slate-300">Reproducir canción en bucle (Loop)</span>
                  <input
                    type="checkbox"
                    checked={audioTrack.loop}
                    onchange={() => onUpdateAudio({ loop: !audioTrack.loop })}
                    class="accent-indigo-600 w-4 h-4 rounded cursor-pointer"
                  />
                </label>

                <label class="flex items-center justify-between text-xs cursor-pointer py-1">
                  <span class="text-slate-700 dark:text-slate-300">Bloquear tamaño del recorte al video</span>
                  <input
                    type="checkbox"
                    checked={audioTrack.lockToDuration}
                    onchange={() => onUpdateAudio({ lockToDuration: !audioTrack.lockToDuration })}
                    class="accent-indigo-600 w-4 h-4 rounded cursor-pointer"
                  />
                </label>

                <label class="flex items-center justify-between text-xs cursor-pointer py-1">
                  <span class="text-slate-700 dark:text-slate-300">Fundido de entrada suave (Fade In)</span>
                  <input
                    type="checkbox"
                    checked={audioTrack.fadeIn}
                    onchange={() => onUpdateAudio({ fadeIn: !audioTrack.fadeIn })}
                    class="accent-indigo-600 w-4 h-4 rounded cursor-pointer"
                  />
                </label>

                <label class="flex items-center justify-between text-xs cursor-pointer py-1">
                  <span class="text-slate-700 dark:text-slate-300">Fundido de salida suave (Fade Out)</span>
                  <input
                    type="checkbox"
                    checked={audioTrack.fadeOut}
                    onchange={() => onUpdateAudio({ fadeOut: !audioTrack.fadeOut })}
                    class="accent-indigo-600 w-4 h-4 rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div class="space-y-2 pt-1">
              <span class="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {isLoadingAudio ? 'Cargando pista...' : 'Biblioteca de música'}
              </span>
              <div class="space-y-1.5">
                {#each MUSIC_LIBRARY as track (track.id)}
                  {@const isCurrentTrack = audioTrack.libraryTrackId === track.id}
                  <button
                    type="button"
                    onclick={() => onLoadSampleAudio(track.id)}
                    disabled={isLoadingAudio}
                    aria-pressed={isCurrentTrack}
                    class="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 {isCurrentTrack
                      ? 'border-indigo-500/70 bg-indigo-600/12 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 shadow-xs'
                      : 'border-slate-200/75 dark:border-white/[0.08] bg-white/45 dark:bg-slate-900/35 hover:border-indigo-400/50 text-slate-700 dark:text-slate-200'}"
                  >
                    <div class="min-w-0">
                      <div class="text-xs font-semibold truncate">{track.label}</div>
                      <div class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {track.shortDesc}
                      </div>
                    </div>
                    {#if isCurrentTrack}
                      <Icon name="check" size={14} class="text-indigo-600 dark:text-cyan-300 shrink-0" />
                    {:else}
                      <Icon name="music" size={13} class="text-slate-400 shrink-0" />
                    {/if}
                  </button>
                {/each}
              </div>
            </div>

            <button
              type="button"
              onclick={() => inspectorAudioInput?.click()}
              class="w-full py-2 px-3 rounded-xl border border-indigo-500/20 dark:border-white/[0.1] bg-white/50 dark:bg-slate-900/40 hover:bg-indigo-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              Reemplazar archivo de audio
            </button>
          </div>
        {/if}
      </div>

    {:else}
      <!-- EXPORT TAB -->
      <div class="space-y-5" in:fly={{ y: 8, duration: 180 }}>
        <!-- Format Selector -->
        <div class="space-y-2">
          <h3 class="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
            Formato de salida
          </h3>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              onclick={() => onChangeExportFormat('video')}
              aria-pressed={exportFormat === 'video'}
              class="flex flex-col gap-1.5 p-3 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-sm {exportFormat === 'video'
                ? 'border-indigo-500/75 dark:border-indigo-400/70 bg-indigo-500/[0.08] dark:bg-indigo-500/[0.14] text-slate-900 dark:text-slate-100 shadow-[0_6px_18px_-8px_rgba(99,102,241,0.32)]'
                : 'border-slate-200/75 dark:border-white/[0.08] hover:border-indigo-300/70 dark:hover:border-indigo-400/35 bg-white/45 dark:bg-slate-900/35 text-slate-600 dark:text-slate-300'}"
            >
              <Icon name="film" size={18} class={exportFormat === 'video' ? 'text-indigo-600 dark:text-cyan-300' : ''} />
              <div class="text-xs font-semibold">Video HD</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400">
                WebM / MP4 con música
              </div>
            </button>

            <button
              type="button"
              onclick={() => onChangeExportFormat('gif')}
              aria-pressed={exportFormat === 'gif'}
              class="flex flex-col gap-1.5 p-3 rounded-xl border text-left transition-all cursor-pointer backdrop-blur-sm {exportFormat === 'gif'
                ? 'border-indigo-500/75 dark:border-indigo-400/70 bg-indigo-500/[0.08] dark:bg-indigo-500/[0.14] text-slate-900 dark:text-slate-100 shadow-[0_6px_18px_-8px_rgba(99,102,241,0.32)]'
                : 'border-slate-200/75 dark:border-white/[0.08] hover:border-indigo-300/70 dark:hover:border-indigo-400/35 bg-white/45 dark:bg-slate-900/35 text-slate-600 dark:text-slate-300'}"
            >
              <Icon name="image" size={18} class={exportFormat === 'gif' ? 'text-indigo-600 dark:text-cyan-300' : ''} />
              <div class="text-xs font-semibold">GIF Animado</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400">
                Bucle ligero sin audio
              </div>
            </button>
          </div>
        </div>

        <!-- Resolution Selector -->
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs">
            <span class="text-slate-600 dark:text-slate-300 font-medium">Resolución</span>
            <span class="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {targetDims.width} × {targetDims.height} px
            </span>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            {#each ['1080p', '720p', '480p'] as const as res}
              <button
                type="button"
                onclick={() => onChangeExportResolution(res)}
                class="py-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer border {exportResolution === res
                  ? 'border-indigo-500/65 bg-indigo-600/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
                  : 'bg-white/55 dark:bg-slate-900/45 border-slate-200/75 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-400/40'}"
              >
                {res === '1080p' && exportFormat === 'gif' ? 'Alta' : res === '720p' && exportFormat === 'gif' ? 'Media' : res === '480p' && exportFormat === 'gif' ? 'Ligera' : res}
              </button>
            {/each}
          </div>
        </div>

        <!-- Frame Rate Selector -->
        <div class="space-y-2">
          <span class="block text-xs text-slate-600 dark:text-slate-300 font-medium">
            Fluidez (Fotogramas por segundo)
          </span>
          <div class="grid grid-cols-3 gap-1.5">
            {#each exportFormat === 'video' ? [24, 30, 60] : [10, 12, 15] as fpsOption}
              <button
                type="button"
                onclick={() => onChangeExportFps(fpsOption)}
                class="py-2 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer border {exportFps === fpsOption
                  ? 'border-indigo-500/65 bg-indigo-600/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200 shadow-xs'
                  : 'bg-white/55 dark:bg-slate-900/45 border-slate-200/75 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:border-indigo-300 dark:hover:border-indigo-400/40'}"
              >
                {fpsOption} fps
              </button>
            {/each}
          </div>
        </div>

        <!-- Clean Summary Table -->
        <div class="border-t border-b border-indigo-500/10 dark:border-white/[0.07] py-3 space-y-2 text-xs">
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Fotografías</span>
            <span class="font-mono tabular-nums text-slate-900 dark:text-slate-100">{slideCount}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Duración total</span>
            <span class="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatTime(totalDuration)}
            </span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Modo de transición</span>
            <span class="text-slate-900 dark:text-slate-100">
              {config.sequenceMode === 'random' ? 'Aleatorio' : 'En orden'} ({config.selectedAnimations.length})
            </span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500 dark:text-slate-400">Audio incluido</span>
            <span class="text-slate-900 dark:text-slate-100">
              {#if exportFormat === 'gif'}
                No compatible en GIF
              {:else if audioMode === 'playlist'}
                {#if audioPlaylist.tracks.length > 0 && !audioPlaylist.muted && audioPlaylist.volume > 0}
                  Lista ({audioPlaylist.tracks.length} · {formatTime( playlistDuration )})
                {:else}
                  Sin canciones en lista
                {/if}
              {:else if audioTrack && !audioTrack.muted && audioTrack.volume > 0}
                Sí ({Math.round(audioTrack.volume * 100)}%{audioTrack.loop ? ', loop' : ''})
              {:else}
                Sin pista de audio
              {/if}
            </span>
          </div>
        </div>

        <!-- Export Action / Progress -->
        {#if !isExporting}
          <button
            type="button"
            onclick={onStartExport}
            disabled={slideCount === 0}
            class="aurora-btn-primary w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl disabled:opacity-45 text-sm font-semibold active:scale-[0.99] cursor-pointer"
          >
            <Icon name="download" size={16} />
            <span>
              {exportFormat === 'video' ? 'Renderizar Video' : 'Generar GIF Animado'}
            </span>
          </button>
        {:else}
          <div class="space-y-3" transition:fade={{ duration: 150 }}>
            <div class="flex items-center justify-between text-xs">
              <span class="text-slate-700 dark:text-slate-200 font-medium truncate pr-2">
                {exportStatus}
              </span>
              <span class="font-mono tabular-nums font-semibold text-indigo-600 dark:text-cyan-300">
                {exportProgress}%
              </span>
            </div>
            <div class="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800/80 overflow-hidden">
              <div
                class="h-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 rounded-full transition-all duration-150"
                style:width={`${exportProgress}%`}
              ></div>
            </div>
            <button
              type="button"
              onclick={onCancelExport}
              class="w-full py-2 rounded-xl border border-indigo-500/20 dark:border-white/[0.1] hover:bg-indigo-500/10 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              Cancelar exportación
            </button>
          </div>
        {/if}

        {#if exportError}
          <p class="text-xs text-rose-600 dark:text-rose-400" transition:fade={{ duration: 150 }}>
            {exportError}
          </p>
        {/if}

        <!-- Export Result Ready Preview -->
        {#if exportResult && !isExporting}
          <div
            class="pt-2 space-y-3 border-t border-indigo-500/10 dark:border-white/[0.07]"
            in:fly={{ y: 8, duration: 200 }}
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Archivo listo para descargar
              </span>
              <span class="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(exportResult.sizeBytes)}
              </span>
            </div>

            <div class="rounded-xl overflow-hidden bg-black border border-indigo-500/15 dark:border-white/[0.1]">
              {#if exportResult.format === 'video'}
                <video
                  src={exportResult.url}
                  controls
                  playsinline
                  class="w-full max-h-[180px] object-contain"
                ></video>
              {:else}
                <img
                  src={exportResult.url}
                  alt="Vista previa del GIF generado"
                  class="w-full max-h-[180px] object-contain mx-auto"
                />
              {/if}
            </div>

            <button
              type="button"
              onclick={onDownloadExport}
              class="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              <Icon name="download" size={14} />
              <span>Descargar {exportResult.filename}</span>
            </button>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</aside>
