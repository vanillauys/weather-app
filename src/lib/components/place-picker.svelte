<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import WeatherGlyph from './weather-glyph.svelte';
	import type { Conditions, Place, WeatherReport } from '$lib/entities/weather';
	import { EASE_ARRIVE, gsap, motionOk } from '$lib/motion/gsap';
	import { FEATURED, placePath } from '$lib/places/featured';
	import { findPlaces, type FoundPlace } from '$lib/places/search';
	import { savedPlaces, type SavedPlace } from '$lib/state/saved-places.svelte';
	import { getStation } from '$lib/state/station.svelte';
	import { placeContext, sentenceCase } from '$lib/weather/describe';

	const station = getStation();
	const place = $derived(station.report.place);

	let dialog: HTMLDialogElement;
	let input: HTMLInputElement;
	let query = $state('');
	let results = $state<FoundPlace[] | null>(null);
	let status = $state('');
	let locating = $state(false);
	let current = $state<Record<Place['id'], Conditions>>({});

	const suggestions = $derived(
		FEATURED.filter((featured) => !savedPlaces.list.some((saved) => saved.id === featured.id))
	);

	onMount(() => savedPlaces.load());

	// Each place that the user opens goes into the list.
	$effect(() => {
		const opened = place;
		queueMicrotask(() => savedPlaces.add(opened));
	});

	function open() {
		dialog.showModal();
		// On a phone, the keyboard would hide the saved places.
		if (window.matchMedia('(pointer: fine)').matches) input.focus();
		void loadCurrent();
		if (!motionOk()) return;
		const wide = window.matchMedia('(min-width: 900px)').matches;
		gsap.fromTo(
			dialog,
			wide ? { x: -48, opacity: 0 } : { y: 64, opacity: 0 },
			{ x: 0, y: 0, opacity: 1, duration: 0.5, ease: EASE_ARRIVE, clearProps: 'transform,opacity' }
		);
		gsap.from(dialog.querySelectorAll('[data-row]'), {
			y: 14,
			opacity: 0,
			duration: 0.45,
			ease: EASE_ARRIVE,
			stagger: 0.03,
			delay: 0.08,
			clearProps: 'transform,opacity'
		});
	}

	async function loadCurrent() {
		await Promise.all(
			savedPlaces.list.map(async ({ id, slug }) => {
				const response = await fetch(`/api/weather/${slug}`);
				if (!response.ok) return;
				current[id] = ((await response.json()) as WeatherReport).current;
			})
		);
	}

	function close() {
		dialog.close();
		query = '';
		results = null;
		status = '';
	}

	// Search while the user types.
	$effect(() => {
		const text = query.trim();
		if (text.length < 2) {
			results = null;
			status = '';
			return;
		}
		const abort = new AbortController();
		status = 'Searching the globe';
		const timer = setTimeout(async () => {
			try {
				const found = await findPlaces(text, abort.signal);
				results = found;
				status =
					found.length === 0
						? `No place matches "${text}". Check the spelling, or add the country.`
						: `${found.length} ${found.length === 1 ? 'place' : 'places'} found`;
			} catch (cause) {
				if (abort.signal.aborted) return;
				status = 'The search does not answer. Try again in a minute.';
				throw cause;
			}
		}, 180);
		return () => {
			clearTimeout(timer);
			abort.abort();
		};
	});

	function useMyPosition() {
		locating = true;
		status = 'The browser looks for your position.';
		navigator.geolocation.getCurrentPosition(
			async ({ coords }) => {
				// Two decimals are about 1 km. The server needs no more.
				const params = new URLSearchParams({
					lat: coords.latitude.toFixed(2),
					lon: coords.longitude.toFixed(2)
				});
				const response = await fetch(`/api/places/nearest?${params}`);
				locating = false;
				if (!response.ok) {
					status = 'No known town is near your position. Search for one instead.';
					return;
				}
				const nearest = ((await response.json()) as { place: Place }).place;
				close();
				await goto(placePath(nearest));
			},
			() => {
				locating = false;
				status = 'The browser did not give your position. Search for a place instead.';
			},
			{ timeout: 10_000, maximumAge: 600_000 }
		);
	}

	function remove(item: Pick<SavedPlace, 'id' | 'name'>) {
		savedPlaces.remove(item.id);
		status = `${item.name} is not in your places now.`;
		input.focus();
	}

	/** Enter opens the best match. The arrow keys move between the field and the places. */
	function moveFocus(event: KeyboardEvent) {
		if (event.key === 'Enter' && event.target === input && results) {
			dialog.querySelector<HTMLElement>('a[data-place]')?.click();
			return;
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		const stops = [input, ...dialog.querySelectorAll<HTMLElement>('a[data-place]')];
		const at = stops.indexOf(document.activeElement as HTMLElement);
		if (at === -1) return;
		event.preventDefault();
		stops[(at + (event.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
	}
</script>

{#snippet row(item: Pick<SavedPlace, 'id' | 'slug' | 'name'>, context: string, removable: boolean)}
	<li data-row>
		<a
			data-place
			href={placePath(item)}
			aria-current={item.id === place.id ? 'page' : undefined}
			onclick={close}
		>
			<span class="where">
				<span class="name">{item.name}</span>
				<span class="context">{context}</span>
			</span>
			{#if removable && current[item.id]}
				{@const now = current[item.id]}
				<span class="now">
					<WeatherGlyph kind={now.kind} size={22} />
					<span class="sr-only">{sentenceCase(now.description)},</span>
					{Math.round(now.tempC)}°
				</span>
			{/if}
		</a>
		{#if removable}
			<button type="button" class="remove" onclick={() => remove(item)}>
				<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
					<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
				</svg>
				<span class="sr-only">Remove {item.name}</span>
			</button>
		{/if}
	</li>
{/snippet}

<h1>
	<button type="button" class="trigger" aria-haspopup="dialog" onclick={open}>
		<span>{place.name}</span>
		<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
			<path
				d="M8 9.5L12 5.5l4 4M8 14.5l4 4 4-4"
				fill="none"
				stroke="currentColor"
				stroke-width="2.2"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		<span class="sr-only">Select another place</span>
	</button>
</h1>

<!-- A click on the backdrop closes the dialog. Escape does the same. -->
<dialog
	bind:this={dialog}
	aria-labelledby="picker-title"
	onclick={(event) => event.target === dialog && close()}
	onkeydown={moveFocus}
	onclose={close}
>
	<div class="panel">
		<header>
			<h2 id="picker-title">Select a place</h2>
			<button type="button" class="close" onclick={close}>Close</button>
		</header>

		<label for="place-search">Search for a town, a park, or a landmark</label>
		<input
			bind:this={input}
			bind:value={query}
			id="place-search"
			type="search"
			autocomplete="off"
			autocapitalize="words"
			spellcheck="false"
			enterkeyhint="search"
			placeholder="Worcester or Kruger National Park"
		/>
		<p class="status" role="status">{status}</p>

		<div class="lists">
			{#if results}
				<ul aria-label="Search results">
					{#each results as item (item.id)}{@render row(item, item.context, false)}{/each}
				</ul>
			{:else}
				<button type="button" class="position" onclick={useMyPosition} disabled={locating} data-row>
					<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
						<path d="M20 4L4 11l7 2 2 7z" fill="currentColor" />
					</svg>
					{locating ? 'Looking for your position' : 'Use my position'}
				</button>
				{#if savedPlaces.list.length > 0}
					<h3>Your places</h3>
					<ul>
						{#each savedPlaces.list as item (item.id)}{@render row(item, placeContext(item), true)}{/each}
					</ul>
				{/if}
				{#if suggestions.length > 0}
					<h3>Good relief to visit</h3>
					<ul class="ideas">
						{#each suggestions as item (item.id)}{@render row(item, placeContext(item), false)}{/each}
					</ul>
				{/if}
			{/if}
		</div>
		<p class="note">Your places stay in this browser.</p>
	</div>
</dialog>

<style>
	h1 {
		pointer-events: auto;
		min-width: 0;
	}
	@media (min-width: 900px) {
		/* The text of the button lines up with the reading below it. */
		h1 {
			margin-left: -1.125rem;
		}
	}
	.trigger {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		max-width: 100%;
		min-height: 3rem;
		padding: 0.25rem 0.75rem 0.25rem 1rem;
		border-radius: 0.875rem;
		border: 2px solid color-mix(in oklab, currentColor 38%, transparent);
		font-family: var(--font-display);
		font-weight: 700;
		font-size: clamp(1.5rem, 1.2rem + 1.2vw, 2.25rem);
		line-height: 1.1;
		text-align: left;
		color: var(--ink-upper);
		cursor: pointer;
		transition:
			color 400ms ease,
			border-color 200ms ease;
	}
	.trigger:hover {
		border-color: currentColor;
	}
	.trigger svg {
		flex: none;
	}
	.trigger > span {
		overflow: hidden;
		padding-block: 0.1em;
		text-overflow: ellipsis;
	}
	@media (max-width: 24rem) {
		.trigger {
			font-size: 1.25rem;
		}
	}


	/* The page lets clicks through to the model. The dialog must take them. */
	dialog {
		pointer-events: auto;
		margin: 0;
		padding: 0;
		border: 0;
		max-width: none;
		max-height: none;
		color: var(--panel-ink);
		background: var(--panel);
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		background: oklch(0.15 0.03 255 / 0.28);
	}
	.panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 1.5rem;
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 1.25rem;
	}
	h2 {
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1.75rem;
	}
	.close {
		padding: 0.5rem 0.75rem;
		margin-right: -0.75rem;
		border-radius: 0.5rem;
		font-weight: 650;
		text-decoration: underline;
		text-underline-offset: 0.25em;
		cursor: pointer;
	}
	label {
		font-weight: 650;
		margin-bottom: 0.375rem;
	}
	input {
		width: 100%;
		height: 3.25rem;
		padding: 0 1rem;
		border: 2px solid var(--panel-ink);
		border-radius: 0.75rem;
		font: inherit;
		font-size: 1.125rem;
		color: inherit;
		background: transparent;
	}
	input::placeholder {
		color: var(--panel-soft);
		opacity: 1;
	}
	.status {
		min-height: 1.5rem;
		margin: 0.5rem 0 0.75rem;
		font-size: 0.9375rem;
	}
	.lists {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		margin-inline: -0.75rem;
		overscroll-behavior: contain;
	}
	.position {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 3.25rem;
		padding: 0 0.75rem;
		border-radius: 0.75rem;
		font-weight: 650;
		color: var(--panel-accent);
		cursor: pointer;
	}
	h3 {
		margin: 1.25rem 0.75rem 0.25rem;
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.125rem;
	}
	li {
		display: flex;
		align-items: stretch;
		border-radius: 0.75rem;
	}
	li:hover,
	.position:hover {
		background: var(--panel-hover);
	}
	a {
		display: flex;
		flex: 1;
		min-width: 0;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		min-height: 3.5rem;
		padding: 0.375rem 0.75rem;
		border-radius: 0.75rem;
	}
	.where {
		display: grid;
		min-width: 0;
	}
	.name {
		font-size: 1.125rem;
		font-weight: 650;
		line-height: 1.25;
	}
	a[aria-current] .name {
		text-decoration: underline;
		text-decoration-color: var(--accent);
		text-decoration-thickness: 3px;
		text-underline-offset: 0.3em;
	}
	.context {
		font-size: 0.9375rem;
		color: var(--panel-soft);
	}
	.now {
		display: flex;
		flex: none;
		align-items: center;
		gap: 0.5rem;
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.remove {
		display: grid;
		place-items: center;
		width: 2.75rem;
		border-radius: 0.75rem;
		color: var(--panel-soft);
		cursor: pointer;
	}
	.remove:hover {
		color: var(--panel-ink);
	}
	.note {
		padding-top: 1rem;
		font-size: 0.9375rem;
		color: var(--panel-soft);
	}
	@media (min-width: 900px) {
		dialog {
			width: 27rem;
			height: 100dvh;
		}
		.panel {
			padding: 2rem;
		}
	}
	/* A full screen on a phone keeps the results above the keyboard. */
	@media (max-width: 899px) {
		dialog {
			width: 100%;
			height: 100dvh;
		}
		.panel {
			padding: max(0.75rem, env(safe-area-inset-top)) 1.25rem
				max(0.75rem, env(safe-area-inset-bottom));
		}
		header {
			margin-bottom: 0.75rem;
		}
		.close {
			min-height: 3rem;
			padding-inline: 1rem;
			margin-right: -1rem;
		}
	}
</style>
