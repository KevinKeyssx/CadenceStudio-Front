<script lang="ts">
	import logoUrl from '../../assets/logo/cadence-studio-right.avif';
	import GitHubButton from '../buttons/GitHubButton.svelte';
	import PoweredButton from '../buttons/PoweredButton.svelte';

	const currentYear: number = new Date().getFullYear();

	function handleScrollTop( e: MouseEvent ): void {
		e.preventDefault();
		window.scrollTo( { top: 0, behavior: 'smooth' } );
	}
</script>

<footer
	class="mt-8 bg-white/65 dark:bg-[#0A0E1C]/68 backdrop-blur-xl border-t border-indigo-500/12 dark:border-white/8 transition-colors duration-200"
>
	<div class="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 flex flex-col md:flex-row items-center justify-between gap-5">
		<!-- Brand & Short Description -->
		<div class="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3.5 text-center sm:text-left">
			<a
				href="#top"
				onclick={handleScrollTop}
				aria-label="Cadence Studio — Volver arriba"
				class="inline-flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
			>
				<img
					src={logoUrl}
					alt="Cadence Studio"
					class="h-7 w-auto object-contain select-none opacity-90 hover:opacity-100 transition-opacity"
				/>
			</a>
			<span class="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
			<p class="text-xs text-slate-500 dark:text-slate-400">
				© {currentYear} Cadence Studio · 100% en tu navegador.
			</p>
		</div>

		<!-- GitHub & Powered By Buttons -->
		<div class="flex flex-wrap items-center justify-center gap-5">
			<GitHubButton />
			<PoweredButton />
		</div>
	</div>
</footer>
