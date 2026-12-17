<script lang="ts">
	import logoUrl from '../../assets/logo/cadence-studio-right.avif';
	import Icon from '../Icon.svelte';
	import type { InspectorTab } from '../InspectorPanel.svelte';

	export type HomeNavTarget = 'slides' | 'animations' | 'audio' | 'export';

	interface HeaderProps {
		activeTab			: InspectorTab;
		isDark				: boolean;
		currentProjectId	: string | null;
		currentProjectName	: string;
		savedProjectsCount	: number;
		autoSaveEnabled		: boolean;
		hasUnsavedChanges	: boolean;
		isSavingProject		: boolean;
		onNavigate			: ( target: HomeNavTarget ) => void;
		onToggleTheme		: () => void;
		onOpenProjects		: () => void;
		onSaveProject		: () => void;
		onToggleAutoSave	: () => void;
	}

	let {
		activeTab,
		isDark,
		currentProjectId,
		currentProjectName,
		savedProjectsCount,
		autoSaveEnabled,
		hasUnsavedChanges,
		isSavingProject,
		onNavigate,
		onToggleTheme,
		onOpenProjects,
		onSaveProject,
		onToggleAutoSave,
	}: HeaderProps = $props();

	function handleScrollTop( e: MouseEvent ): void {
		e.preventDefault();
		window.scrollTo( { top: 0, behavior: 'smooth' } );
	}
</script>

<!-- Top Bar Contract: Exactly 3 Zones -->
<header
	class="aurora-header sticky top-0 z-30 h-14 transition-colors duration-200"
>
	<div class="max-w-[1440px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
		<!-- Zone 1: Brand Logo -->
		<a
			href="#top"
			onclick={handleScrollTop}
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
			class="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-500 dark:text-slate-400"
			aria-label="Navegación del estudio"
		>
			<button
				type="button"
				onclick={() => onNavigate( 'slides' )}
				class="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
			>
				Diapositivas
			</button>
			<button
				type="button"
				onclick={() => onNavigate( 'animations' )}
				class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'animations'
					? 'text-indigo-600 dark:text-indigo-300 font-semibold'
					: 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
			>
				Animaciones
			</button>
			<button
				type="button"
				onclick={() => onNavigate( 'audio' )}
				class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'audio'
					? 'text-indigo-600 dark:text-indigo-300 font-semibold'
					: 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
			>
				Música
			</button>
			<button
				type="button"
				onclick={() => onNavigate( 'export' )}
				class="transition-colors cursor-pointer whitespace-nowrap shrink-0 {activeTab === 'export'
					? 'text-indigo-600 dark:text-indigo-300 font-semibold'
					: 'hover:text-indigo-600 dark:hover:text-indigo-300'}"
			>
				Video y GIF
			</button>
		</nav>

		<!-- Zone 3: Projects, Save, Auto-Save Switch (after 1st save) & Theme Toggle -->
		<div class="flex items-center gap-2 shrink-0">
			<!-- Projects List Button -->
			<button
				type="button"
				onclick={onOpenProjects}
				title={currentProjectName ? `Proyecto actual: ${currentProjectName}` : 'Abrir proyectos guardados'}
				class="aurora-control inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hover:border-indigo-400/50 dark:hover:border-indigo-400/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
			>
				<Icon name="folder" size={14} class="text-indigo-600 dark:text-indigo-300" />
				<span class="hidden sm:inline max-w-28 truncate">
					{currentProjectName || 'Proyectos'}
				</span>
				{#if savedProjectsCount > 0}
					<span class="px-1.5 py-0.2 rounded-md text-[10px] font-mono tabular-nums bg-indigo-500/14 dark:bg-indigo-500/25 text-indigo-700 dark:text-cyan-200">
						{savedProjectsCount}
					</span>
				{/if}
			</button>

			<!-- Save Project Button -->
			<button
				type="button"
				onclick={onSaveProject}
				disabled={isSavingProject}
				title={currentProjectId
					? hasUnsavedChanges
						? 'Guardar cambios pendientes'
						: 'Proyecto guardado'
					: 'Guardar proyecto actual'}
				class="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-55 {!currentProjectId || hasUnsavedChanges
					? 'aurora-btn-primary'
					: 'aurora-control text-slate-700 dark:text-slate-200 hover:border-indigo-400/50'}"
			>
				<Icon name={currentProjectId && !hasUnsavedChanges && !isSavingProject ? 'check' : 'save'} size={14} />
				<span class="hidden sm:inline">
					{#if isSavingProject}
						Guardando...
					{:else if currentProjectId && !hasUnsavedChanges}
						Guardado
					{:else}
						Guardar
					{/if}
				</span>
				{#if currentProjectId && hasUnsavedChanges && !isSavingProject}
					<span
						class="w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.9)]"
						aria-hidden="true"
					></span>
				{/if}
			</button>

			<!-- Auto-Save Switch (appears only after the first save) -->
			{#if currentProjectId !== null}
				<button
					type="button"
					role="switch"
					aria-checked={autoSaveEnabled}
					onclick={onToggleAutoSave}
					title={autoSaveEnabled
						? 'Guardado automático activado'
						: 'Activar guardado automático'}
					class="aurora-control inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-400/50 transition-all cursor-pointer whitespace-nowrap shrink-0"
				>
					<span class="hidden md:inline text-[11px] {autoSaveEnabled ? 'text-indigo-700 dark:text-cyan-300 font-semibold' : 'text-slate-500 dark:text-slate-400'}">
						Auto
					</span>
					<span
						class="relative inline-flex h-4 w-7 items-center rounded-full transition-colors duration-200 {autoSaveEnabled
							? 'bg-gradient-to-r from-indigo-600 to-cyan-500'
							: 'bg-slate-300 dark:bg-slate-700'}"
					>
						<span
							class="inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-200 {autoSaveEnabled
								? 'translate-x-3.5'
								: 'translate-x-0.5'}"
						></span>
					</span>
				</button>
			{/if}

			<!-- Theme Toggle -->
			<button
				type="button"
				onclick={onToggleTheme}
				aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
				title={isDark ? 'Tema claro' : 'Tema oscuro'}
				class="aurora-control inline-flex items-center gap-2 px-3 py-2 rounded-xl hover:border-indigo-400/50 dark:hover:border-indigo-400/40 text-xs font-medium text-slate-700 dark:text-slate-200 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
			>
				<span class="inline-flex transition-transform duration-300 {isDark ? 'rotate-0' : 'rotate-180'}">
					<Icon name={isDark ? 'sun' : 'moon'} size={15} class={isDark ? 'text-amber-300' : 'text-indigo-600'} />
				</span>
				<span class="hidden xl:inline">{isDark ? 'Tema claro' : 'Tema oscuro'}</span>
			</button>
		</div>
	</div>
</header>
