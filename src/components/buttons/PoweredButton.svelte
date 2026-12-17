<script lang="ts">
	const text: string = 'KevinsKeyssx';
	const profileUrl: string = import.meta.env.VITE_PROFILE_URL ?? '';

	function handleNavigate(): void {
		if ( typeof window === 'undefined' || !profileUrl ) return;
		window.open( profileUrl, '_blank', 'noopener,noreferrer' );
	}
</script>

<div class="grid justify-items-start gap-0.5">
	<span class="font-semibold tracking-wide text-indigo-600/85 dark:text-indigo-300/80 text-[10px] uppercase">
		powered by
	</span>

	<button
		type        = "button"
		class       = "button [-webkit-text-stroke:1px_rgba(99,102,241,0.5)] dark:[-webkit-text-stroke:1px_rgba(165,180,252,0.45)]"
		data-text   = {text}
		onclick     = {handleNavigate}
		aria-label  = "Visitar portafolio de KevinsKeyssx"
	>
		<span class="actual-text">&nbsp;{text}&nbsp;</span>
		<span aria-hidden="true" class="hover-text">&nbsp;{text}&nbsp;</span>
	</button>
</div>

<style>
	.button {
		margin: 0;
		height: auto;
		background: transparent;
		padding: 0;
		border: none;
		cursor: pointer;
		--border-right: 4px;
		--animation-color: #6366f1;
		--glow-color: rgba(124, 58, 237, 0.55);
		--fs-size: 1.05rem;
		letter-spacing: 4px;
		text-decoration: none;
		font-size: var(--fs-size);
		font-family: 'Plus Jakarta Sans', sans-serif;
		font-weight: 700;
		position: relative;
		text-transform: uppercase;
		color: transparent;
		line-height: 1.25;
	}

	:global(html.dark) .button {
		--animation-color: #818cf8;
		--glow-color: rgba(34, 211, 238, 0.65);
	}

	.hover-text {
		position: absolute;
		box-sizing: border-box;
		content: attr(data-text);
		color: var(--animation-color);
		width: 0%;
		inset: 0;
		border-right: var(--border-right) solid var(--animation-color);
		overflow: hidden;
		transition: width 0.5s ease, filter 0.5s ease;
		-webkit-text-stroke: 1px var(--animation-color);
	}

	.button:hover .hover-text,
	.button:focus-visible .hover-text {
		width: 100%;
		filter: drop-shadow(0 0 18px var(--glow-color));
	}
</style>
