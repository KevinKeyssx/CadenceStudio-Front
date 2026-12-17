<script lang="ts">
	import { onMount } from 'svelte';
	import StarIcon from './StarIcon.svelte';

	interface GitHubRepoResponse {
		stargazers_count?	: unknown;
	}

	let stars = $state<number>( 0 );

	const repoUrl: string = import.meta.env.VITE_GITHUB_REPO_URL ?? '';
	const repoApiUrl: string = import.meta.env.VITE_GITHUB_API_URL ?? '';

	onMount( async (): Promise<void> => {
		if ( !repoApiUrl ) return;
		try {
			const response = await fetch( repoApiUrl );
			if ( response.ok ) {
				const data: GitHubRepoResponse = await response.json();
				if ( typeof data.stargazers_count === 'number' ) {
					stars = data.stargazers_count;
				}
			}
		} catch {
			// Keep default 0 stars when offline or rate-limited
		}
	} );

	function handleOpenRepo(): void {
		if ( typeof window === 'undefined' || !repoUrl ) return;
		window.open( repoUrl, '_blank', 'noopener,noreferrer' );
	}
</script>

<button
	type       = "button"
	class      = "aurora-control group relative inline-flex h-9 items-center justify-center gap-2 overflow-hidden rounded-xl px-4 py-2 text-xs font-semibold text-slate-800 transition-all duration-300 ease-out hover:-translate-y-0.5 hover:border-indigo-400/70 hover:ring-2 hover:ring-indigo-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 active:scale-[0.98] whitespace-nowrap cursor-pointer dark:text-slate-100 dark:hover:border-indigo-400/55 dark:hover:ring-indigo-400/20 dark:focus-visible:ring-cyan-400/40"
	onclick    = {handleOpenRepo}
	aria-label = "Ver repositorio de Cadence Studio en GitHub"
>
	<span
		class="pointer-events-none absolute right-0 -mt-12 h-32 w-8 translate-x-12 rotate-12 bg-gradient-to-b from-indigo-500/25 via-violet-400/20 to-cyan-300/15 transition-all duration-700 ease-out group-hover:-translate-x-44 dark:from-indigo-400/30 dark:via-violet-400/25 dark:to-cyan-300/20"
		aria-hidden="true"
	></span>

	<div class="relative flex items-center gap-2">
		<svg class="size-4 shrink-0 text-indigo-600 dark:text-indigo-300 transition-colors group-hover:text-violet-600 dark:group-hover:text-cyan-300" viewBox="0 0 1024 1024" fill="none" aria-hidden="true">
			<path
				fill-rule="evenodd"
				clip-rule="evenodd"
				d="M8 0C3.58 0 0 3.58 0 8C0 11.54 2.29 14.53 5.47 15.59C5.87 15.66 6.02 15.42 6.02 15.21C6.02 15.02 6.01 14.39 6.01 13.72C4 14.09 3.48 13.23 3.32 12.78C3.23 12.55 2.84 11.84 2.5 11.65C2.22 11.5 1.82 11.13 2.49 11.12C3.12 11.11 3.57 11.7 3.72 11.94C4.44 13.15 5.59 12.81 6.05 12.6C6.12 12.08 6.33 11.73 6.56 11.53C4.78 11.33 2.92 10.64 2.92 7.58C2.92 6.71 3.23 5.99 3.74 5.43C3.66 5.23 3.38 4.41 3.82 3.31C3.82 3.31 4.49 3.1 6.02 4.13C6.66 3.95 7.34 3.86 8.02 3.86C8.7 3.86 9.38 3.95 10.02 4.13C11.55 3.09 12.22 3.31 12.22 3.31C12.66 4.41 12.38 5.23 12.3 5.43C12.81 5.99 13.12 6.7 13.12 7.58C13.12 10.65 11.25 11.33 9.47 11.53C9.76 11.78 10.01 12.26 10.01 13.01C10.01 14.08 10 14.94 10 15.21C10 15.42 10.15 15.67 10.55 15.59C13.71 14.53 16 11.53 16 8C16 3.58 12.42 0 8 0Z"
				transform="scale(64)"
				fill="currentColor"
			/>
		</svg>

		<span class="text-slate-800 dark:text-slate-100">KevinKeyssx</span>

		<span class="inline-flex items-center gap-1 rounded-md bg-indigo-500/12 ring-1 ring-indigo-500/20 px-1.5 py-0.5 text-[11px] font-mono text-indigo-700 dark:bg-indigo-500/22 dark:ring-indigo-400/25 dark:text-cyan-300">
			<StarIcon />
			<span>{stars}</span>
		</span>
	</div>
</button>
