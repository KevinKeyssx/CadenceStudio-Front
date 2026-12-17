<script lang="ts">
	import logoUrl from '../../assets/logo/cadence-studio-right.avif';
	import Icon from '../Icon.svelte';
	import type { InspectorTab } from '../InspectorPanel.svelte';

	export type HomeNavTarget = 'slides' | 'animations' | 'audio' | 'export';

	interface HeaderProps {
		activeTab		: InspectorTab;
		isDark			: boolean;
		onNavigate		: ( target: HomeNavTarget ) => void;
		onToggleTheme	: () => void;
	}

	let {
		activeTab,
		isDark,
		onNavigate,
		onToggleTheme,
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
	<div class="max-w-[1440px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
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
			class="hidden md:flex items-center gap-7 text-sm font-medium text-slate-500 dark:text-slate-400"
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

		<!-- Zone 3: Theme Toggle -->
		<div class="shrink-0">
			<button
				type="button"
				onclick={onToggleTheme}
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
