<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { formatBytes } from '../lib/types';
	import Icon from './Icon.svelte';

	export interface AudioLoadingProgress {
		active			: boolean;
		total			: number;
		completed		: number;
		failed			: number;
		totalBytes		: number;
		currentFileName	: string;
		canCancel		: boolean;
		cancelling		: boolean;
	}

	interface AudioLoadingOverlayProps {
		progress	: AudioLoadingProgress;
		onCancel	: () => void;
	}

	let {
		progress,
		onCancel,
	}: AudioLoadingOverlayProps = $props();

	const percent = $derived(
		progress.total > 0 ? Math.min( 100, Math.round( ( progress.completed / progress.total ) * 100 ) ) : 0
	);

	const eqDelays: number[] = [ 0, 140, 280, 100, 220 ];
</script>

{#if progress.active}
	<div
		class="fixed inset-0 z-50 bg-[#050711]/72 backdrop-blur-md flex items-center justify-center p-4"
		transition:fade={{ duration: 160 }}
		role="dialog"
		aria-modal="true"
		aria-labelledby="audio-loading-title"
		aria-busy="true"
	>
		<div
			class="aurora-panel w-full max-w-md rounded-2xl p-6 space-y-5 relative overflow-hidden"
			in:scale={{ start: 0.95, duration: 180 }}
		>
			<!-- Subtle Aurora top glow accent -->
			<div
				class="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-28 rounded-full bg-gradient-to-r from-indigo-500/30 via-violet-500/25 to-cyan-400/30 blur-2xl"
				aria-hidden="true"
			></div>

			<!-- Animated Equalizer + Heading -->
			<div class="relative flex items-center gap-4">
				<div
					class="w-12 h-12 rounded-2xl bg-indigo-500/14 dark:bg-indigo-500/20 border border-indigo-400/30 flex items-end justify-center gap-1 pb-3 px-2.5 shrink-0 shadow-[0_0_24px_-4px_rgba(99,102,241,0.45)]"
					aria-hidden="true"
				>
					{#each eqDelays as delay}
						<span
							class="aurora-eq-bar w-1 h-6 rounded-full bg-gradient-to-t from-indigo-500 via-violet-400 to-cyan-300"
							style:animation-delay={`${delay}ms`}
						></span>
					{/each}
				</div>

				<div class="min-w-0 flex-1">
					<h2
						id="audio-loading-title"
						class="font-display text-base font-semibold text-slate-900 dark:text-white"
					>
						{#if progress.cancelling}
							Deteniendo carga...
						{:else if progress.total > 1}
							Procesando canciones...
						{:else}
							Cargando pista de audio...
						{/if}
					</h2>
					<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
						{#if progress.total > 1}
							{progress.completed} de {progress.total} canciones
							{#if progress.totalBytes > 0}
								· {formatBytes( progress.totalBytes )}
							{/if}
						{:else if progress.totalBytes > 0}
							Decodificando audio · {formatBytes( progress.totalBytes )}
						{:else}
							Preparando audio en tu navegador
						{/if}
					</p>
				</div>

				{#if progress.total > 1}
					<span class="font-mono text-sm font-bold tabular-nums text-indigo-600 dark:text-cyan-300 shrink-0">
						{percent}%
					</span>
				{/if}
			</div>

			<!-- Progress Bar -->
			<div class="space-y-2">
				<div class="h-2.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800/90 overflow-hidden p-0.5">
					{#if progress.total > 1}
						<div
							class="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 transition-all duration-200 ease-out shadow-[0_0_12px_rgba(99,102,241,0.6)]"
							style:width={`${Math.max( 4, percent )}%`}
						></div>
					{:else}
						<div
							class="h-full w-2/3 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-400 animate-pulse"
						></div>
					{/if}
				</div>

				<div class="flex items-center justify-between gap-3 text-xs">
					<span class="text-slate-600 dark:text-slate-300 truncate" title={progress.currentFileName}>
						{progress.currentFileName || 'Preparando archivos...'}
					</span>
					{#if progress.failed > 0}
						<span class="text-amber-600 dark:text-amber-300 shrink-0 tabular-nums">
							{progress.failed} omitidas
						</span>
					{/if}
				</div>
			</div>

			<!-- Footer Hint & Cancel Button -->
			<div class="flex items-center justify-between gap-3 pt-1 border-t border-indigo-500/10 dark:border-white/8">
				<p class="text-[11px] text-slate-500 dark:text-slate-400">
					{#if progress.canCancel}
						Si cancelas, se conservarán las ya cargadas.
					{:else}
						Esto solo toma unos segundos.
					{/if}
				</p>

				{#if progress.canCancel}
					<button
						type="button"
						onclick={onCancel}
						disabled={progress.cancelling}
						class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-indigo-500/20 dark:border-white/12 bg-white/60 dark:bg-slate-900/50 hover:bg-rose-500/12 hover:border-rose-400/50 hover:text-rose-600 dark:hover:text-rose-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all cursor-pointer disabled:opacity-50 shrink-0"
					>
						<Icon name="x" size={13} />
						<span>Cancelar</span>
					</button>
				{/if}
			</div>
		</div>
	</div>
{/if}
