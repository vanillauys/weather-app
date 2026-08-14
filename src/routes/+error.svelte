<script lang="ts">
	import { page } from '$app/state';
</script>

<main class="wrap">
	<p class="code">{page.status}</p>
	<h1>The station is offline</h1>
	<p class="msg">{page.error?.message ?? 'Something failed on the way to the weather service.'}</p>
	<a href="/">try again</a>
</main>

<style>
	.wrap {
		min-height: 100svh;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 0.6rem;
		padding: clamp(1.5rem, 6vw, 5rem);
		background: linear-gradient(to bottom, oklch(0.13 0.04 280), oklch(0.2 0.04 265) 70%, oklch(0.26 0.035 255));
		color: oklch(0.95 0.01 260);
	}
	.code {
		font-family: var(--font-mono);
		font-size: 0.8rem;
		letter-spacing: 0.3em;
		color: oklch(0.95 0.01 260 / 0.6);
	}
	h1 {
		font-family: var(--font-display);
		font-weight: 680;
		text-transform: uppercase;
		font-size: clamp(2.4rem, 7vw, 5rem);
		line-height: 0.95;
	}
	.msg {
		max-width: 42ch;
		color: oklch(0.95 0.01 260 / 0.75);
	}
	a {
		width: fit-content;
		margin-top: 1.2rem;
		font-family: var(--font-mono);
		font-size: 0.8rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
		padding: 0.65rem 1.3rem;
		border-radius: 999px;
		border: 1px solid oklch(1 0 0 / 0.25);
		color: inherit;
		text-decoration: none;
		transition: background 160ms ease;
	}
	a:hover {
		background: oklch(1 0 0 / 0.1);
	}
</style>
