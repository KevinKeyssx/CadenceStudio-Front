<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { formatBytes, type SavedProjectSummary } from '../lib/types';
	import Icon from './Icon.svelte';

	export type ProjectsModalMode = 'list' | 'save-as';

	interface ProjectsModalProps {
		open				: boolean;
		mode				: ProjectsModalMode;
		projects			: SavedProjectSummary[];
		currentProjectId	: string | null;
		storageBytes		: number;
		isSaving			: boolean;
		saveError			: string | null;
		onClose				: () => void;
		onChangeMode		: ( mode: ProjectsModalMode ) => void;
		onSaveNew			: ( name: string ) => void;
		onOpenProject		: ( id: string ) => void;
		onRenameProject		: ( id: string, newName: string ) => void;
		onDeleteProject		: ( id: string ) => void;
	}

	let {
		open,
		mode,
		projects,
		currentProjectId,
		storageBytes,
		isSaving,
		saveError,
		onClose,
		onChangeMode,
		onSaveNew,
		onOpenProject,
		onRenameProject,
		onDeleteProject,
	}: ProjectsModalProps = $props();

	let newProjectName = $state<string>( '' );
	let editingId = $state<string | null>( null );
	let editingName = $state<string>( '' );
	let confirmDeleteId = $state<string | null>( null );

	$effect( (): void => {
		if ( open && mode === 'save-as' ) {
			newProjectName = `Proyecto ${projects.length + 1}`;
		}
		if ( !open ) {
			editingId = null;
			confirmDeleteId = null;
		}
	} );

	function formatDateTime( timestamp: number ): string {
		try {
			return new Intl.DateTimeFormat( 'es', {
				dateStyle	: 'medium',
				timeStyle	: 'short',
			} ).format( new Date( timestamp ) );
		} catch {
			return '';
		}
	}

	function handleSubmitSaveNew( e: SubmitEvent ): void {
		e.preventDefault();
		const trimmed: string = newProjectName.trim();
		if ( !trimmed || isSaving ) return;
		onSaveNew( trimmed );
	}

	function startRename( project: SavedProjectSummary ): void {
		editingId = project.id;
		editingName = project.name;
		confirmDeleteId = null;
	}

	function commitRename( id: string ): void {
		const trimmed: string = editingName.trim();
		if ( trimmed ) {
			onRenameProject( id, trimmed );
		}
		editingId = null;
	}
</script>

{#if open}
	<div
		class="fixed inset-0 z-50 bg-[#050711]/75 backdrop-blur-md flex items-center justify-center p-4"
		transition:fade={{ duration: 150 }}
		role="dialog"
		aria-modal="true"
		aria-labelledby="projects-modal-title"
	>
		<div
			class="aurora-panel w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-4 max-h-[85vh] flex flex-col"
			in:scale={{ start: 0.96, duration: 180 }}
		>
			<!-- Modal Header -->
			<div class="flex items-center justify-between gap-3">
				<div class="flex items-center gap-2.5">
					<div
						class="w-9 h-9 rounded-xl bg-indigo-500/14 dark:bg-indigo-500/20 border border-indigo-400/25 flex items-center justify-center text-indigo-600 dark:text-cyan-300 shrink-0"
					>
						<Icon name={mode === 'save-as' ? 'save' : 'folder'} size={17} />
					</div>
					<div>
						<h2
							id="projects-modal-title"
							class="font-display text-base font-semibold text-slate-900 dark:text-white"
						>
							{mode === 'save-as' ? 'Guardar proyecto' : 'Proyectos guardados'}
						</h2>
						<p class="text-[11px] text-slate-500 dark:text-slate-400">
							Comprimido con lz-string en localStorage ({formatBytes( storageBytes )})
						</p>
					</div>
				</div>

				<button
					type="button"
					onclick={onClose}
					aria-label="Cerrar ventana de proyectos"
					class="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-500/10 transition-colors cursor-pointer"
				>
					<Icon name="x" size={17} />
				</button>
			</div>

			{#if saveError}
				<p class="text-xs text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">
					{saveError}
				</p>
			{/if}

			{#if mode === 'save-as'}
				<form onsubmit={handleSubmitSaveNew} class="space-y-4">
					<div class="space-y-1.5">
						<label for="project-name-input" class="block text-xs font-medium text-slate-700 dark:text-slate-300">
							Nombre del proyecto
						</label>
						<input
							id="project-name-input"
							type="text"
							bind:value={newProjectName}
							placeholder="Ej. Presentación Aniversario"
							maxlength={80}
							required
							class="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-950/65 border border-indigo-500/25 dark:border-white/12 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
						/>
						<p class="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
							Se guardarán tus fotografías, animaciones, música (pista única y lista) y ajustes de exportación. Luego podrás activar el <strong>Guardado automático</strong> en el header.
						</p>
					</div>

					<div class="flex items-center justify-between gap-2 pt-1">
						{#if projects.length > 0}
							<button
								type="button"
								onclick={() => onChangeMode( 'list' )}
								class="text-xs font-medium text-indigo-600 dark:text-cyan-300 hover:underline cursor-pointer"
							>
								Ver mis proyectos ({projects.length})
							</button>
						{:else}
							<span></span>
						{/if}

						<div class="flex items-center gap-2">
							<button
								type="button"
								onclick={onClose}
								class="px-3.5 py-2 rounded-xl border border-indigo-500/20 dark:border-white/10 bg-white/60 dark:bg-slate-900/50 hover:bg-indigo-500/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
							>
								Cancelar
							</button>
							<button
								type="submit"
								disabled={!newProjectName.trim() || isSaving}
								class="aurora-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer"
							>
								<Icon name="save" size={14} />
								<span>{isSaving ? 'Guardando...' : 'Guardar proyecto'}</span>
							</button>
						</div>
					</div>
				</form>
			{:else}
				<!-- Saved Projects List -->
				<div class="flex-1 overflow-y-auto space-y-2 pr-1 studio-scroll min-h-0">
					{#if projects.length === 0}
						<div class="py-8 text-center space-y-3">
							<p class="text-sm font-medium text-slate-700 dark:text-slate-200">
								Aún no tienes proyectos guardados
							</p>
							<p class="text-xs text-slate-500 dark:text-slate-400">
								Guarda tu trabajo actual para retomarlo en cualquier momento.
							</p>
							<button
								type="button"
								onclick={() => onChangeMode( 'save-as' )}
								class="aurora-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
							>
								<Icon name="save" size={14} />
								<span>Guardar proyecto actual</span>
							</button>
						</div>
					{:else}
						{#each projects as project (project.id)}
							{@const isActive = project.id === currentProjectId}
							<div
								class="p-3 rounded-xl border transition-all {isActive
									? 'border-indigo-500/75 dark:border-cyan-400/60 bg-indigo-500/10 dark:bg-indigo-500/18 shadow-xs'
									: 'border-slate-200/75 dark:border-white/8 bg-white/55 dark:bg-slate-900/45'}"
							>
								<div class="flex items-start justify-between gap-3">
									<div class="min-w-0 flex-1">
										{#if editingId === project.id}
											<form
												onsubmit={( e ) => {
													e.preventDefault();
													commitRename( project.id );
												}}
												class="flex items-center gap-1.5"
											>
												<input
													type="text"
													bind:value={editingName}
													maxlength={80}
													class="flex-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-indigo-500/50 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
												/>
												<button
													type="submit"
													class="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold cursor-pointer"
												>
													OK
												</button>
												<button
													type="button"
													onclick={() => ( editingId = null )}
													class="px-2 py-1 rounded-lg text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
												>
													Cancelar
												</button>
											</form>
										{:else}
											<div class="flex items-center gap-2">
												<p class="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
													{project.name}
												</p>
												{#if isActive}
													<span class="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-indigo-600/15 dark:bg-cyan-400/20 text-indigo-700 dark:text-cyan-200 shrink-0">
														Activo
													</span>
												{/if}
											</div>
										{/if}

										<div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
											<span class="tabular-nums">{project.slideCount} fotos</span>
											<span aria-hidden="true">·</span>
											<span>{project.audioSummary}</span>
											<span aria-hidden="true">·</span>
											<span>{formatDateTime( project.updatedAt )}</span>
										</div>
									</div>

									<div class="flex items-center gap-1 shrink-0">
										{#if confirmDeleteId === project.id}
											<button
												type="button"
												onclick={() => {
													confirmDeleteId = null;
													onDeleteProject( project.id );
												}}
												class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
											>
												Eliminar
											</button>
											<button
												type="button"
												onclick={() => ( confirmDeleteId = null )}
												class="px-2 py-1 rounded-lg text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
											>
												No
											</button>
										{:else}
											{#if !isActive}
												<button
													type="button"
													onclick={() => onOpenProject( project.id )}
													class="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white hover:bg-indigo-950 dark:hover:bg-indigo-50 text-white dark:text-slate-950 text-[11px] font-semibold transition-colors cursor-pointer"
												>
													Abrir
												</button>
											{/if}
											<button
												type="button"
												onclick={() => startRename( project )}
												title="Renombrar proyecto"
												class="px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 transition-colors cursor-pointer"
											>
												Renombrar
											</button>
											<button
												type="button"
												onclick={() => ( confirmDeleteId = project.id )}
												title="Eliminar proyecto"
												aria-label="Eliminar proyecto"
												class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
											>
												<Icon name="trash" size={13} />
											</button>
										{/if}
									</div>
								</div>
							</div>
						{/each}
					{/if}
				</div>

				{#if projects.length > 0}
					<div class="flex items-center justify-between gap-3 pt-3 border-t border-indigo-500/10 dark:border-white/8">
						<button
							type="button"
							onclick={() => onChangeMode( 'save-as' )}
							class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-500/25 dark:border-white/12 bg-white/60 dark:bg-slate-900/50 hover:bg-indigo-500/10 text-xs font-semibold text-indigo-700 dark:text-indigo-200 transition-colors cursor-pointer"
						>
							<Icon name="plus" size={13} />
							<span>Guardar como nuevo</span>
						</button>

						<button
							type="button"
							onclick={onClose}
							class="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-500/10 transition-colors cursor-pointer"
						>
							Cerrar
						</button>
					</div>
				{/if}
			{/if}
		</div>
	</div>
{/if}
