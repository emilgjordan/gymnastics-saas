<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans/wght.css';
	import { APP_NAME } from '$lib';
	import HeroArt from '$lib/components/landing/HeroArt.svelte';

	const programs = ['Recreational', 'Preschool', 'USAG Levels', 'Xcel', 'Your own levels'];

	const steps = [
		{
			icon: 'hand',
			title: 'In the gym',
			body: 'Coaches pull up their class on a phone or tablet and update each skill as kids try it. A quick note while it’s fresh, like “squeeze those legs on the cartwheel”, takes seconds.'
		},
		{
			icon: 'home',
			title: 'At home',
			body: 'Families sign in to see their gymnast’s level, where every skill stands, and every note from the coach. Parents finally know what to cheer for.'
		},
		{
			icon: 'clock',
			title: 'Over the season',
			body: 'Every change is saved with its date. Look back at the week the cartwheel became a round-off, and see how far she’s come since September.'
		}
	];

	const beamSkills = [
		{ name: 'Walk forward on relevé', status: 'mastered' },
		{ name: 'Arabesque, 2 seconds', status: 'mastered' },
		{ name: 'Half turn on one foot', status: 'working' },
		{ name: 'Cartwheel to side handstand', status: 'not-started' }
	] as const;

	const statusLabel = { mastered: 'Mastered', working: 'Working on', 'not-started': 'Not started' };

	const history = [
		{ date: 'Sep 9', kind: 'status', text: 'Working on' },
		{ date: 'Sep 23', kind: 'note', text: 'Straighter legs this week. Almost there!' },
		{ date: 'Oct 14', kind: 'status', text: 'Mastered' }
	] as const;

	const familyPoints = [
		{
			icon: 'gift',
			title: 'Free for families',
			body: 'Your gym pays for Chalkboard. There’s nothing for you to buy or install.'
		},
		{
			icon: 'eye',
			title: 'See every step',
			body: 'Your gymnast’s level, where every skill stands, notes from the coach, and a dated history of everything they’ve learned.'
		},
		{
			icon: 'lock',
			title: 'Only your gymnast',
			body: 'Each login sees one gymnast’s progress and no one else’s.'
		}
	];

	const setup = [
		{
			title: 'Pick your levels',
			body: 'Start from a ready-made program, or build your own levels and skills.'
		},
		{
			title: 'Add your athletes',
			body: 'Import the roster export from your enrollment software, or paste a list of names.'
		},
		{
			title: 'Invite coaches and families',
			body: 'Everyone gets a link to sign in. Families never pay.'
		}
	];
</script>

<svelte:head>
	<title>{APP_NAME} — skill tracking for gymnastics gyms</title>
	<meta
		name="description"
		content="Coaches mark skill progress during practice, and families see it at home: every skill, every coach note, every step from working on to mastered."
	/>
</svelte:head>

{#snippet cta(label: string)}
	<a href="/signup" class="btn-cta">{label} <span aria-hidden="true">→</span></a>
{/snippet}

<div class="landing">
	<header class="wrap header">
		<a href="/" class="brand">
			<svg
				aria-hidden="true"
				viewBox="0 0 24 24"
				width="26"
				height="26"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				><circle cx="12" cy="4.5" r="2" /><path d="M4 9l8 2 8-2M12 11v4l-4 6M12 15l4 6" /></svg
			>
			{APP_NAME}
		</a>
		<div class="rings-slot" aria-hidden="true">
			<svg
				class="rings chalk"
				aria-hidden="true"
				viewBox="0 0 60 90"
				width="60"
				height="90"
				fill="none"
				stroke="currentColor"
				stroke-width="3"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M17 0L18.94 31.15M43 0L40.9 31.95" />
				<circle cx="19" cy="37" r="5" /><circle cx="41" cy="37" r="5" />
				<path d="M21 41.8L30 59M39.61 42.12L30 59" />
				<circle cx="30" cy="54" r="4.5" fill="currentColor" stroke="none" />
				<path d="M30 60L30.06 71.57M29.78 69.43L27.65 81.84M29.74 69.82L33.65 81.03" />
			</svg>
		</div>
		<nav class="nav" aria-label="Main">
			<a href="#how">How it works</a>
			<a href="#families">For athletes and families</a>
			<a href="/login">Sign in</a>
			<a href="/signup" class="btn-cta btn-cta-sm">Create your gym</a>
		</nav>
	</header>

	<main>
		<section class="wrap hero">
			<div class="hero-text">
				<h1>Every cartwheel counts.</h1>
				<p class="lead">
					{APP_NAME} is skill tracking for gymnastics gyms. Coaches mark progress during practice, and
					families see it at home: every skill, every coach note, every step from working on to mastered.
				</p>
				<div class="hero-actions">
					{@render cta('Create your gym')}
					<a href="/login" class="text-link">Athlete or parent? Sign in</a>
				</div>
			</div>
			<div class="hero-art">
				<HeroArt />
				<div class="chip chip-mastered">
					<svg
						class="chalk"
						aria-hidden="true"
						viewBox="0 0 24 24"
						width="18"
						height="18"
						fill="none"
						stroke="currentColor"
						stroke-width="2.8"
						stroke-linecap="round"
						stroke-linejoin="round"><path d="M5 12l5 5 9-10" /></svg
					>
					<span><strong>Emma · Arabesque</strong> · mastered today</span>
				</div>
				<div class="chip chip-note">
					<span class="chip-label">Coach Dana</span>
					<span>“Hold it one more second next time!”</span>
				</div>
			</div>
		</section>

		<div class="wrap">
			<div class="rule strip">
				<svg
					class="rule-figure chalk"
					style="right: 14%"
					aria-hidden="true"
					viewBox="0 0 44 40"
					width="44"
					height="40"
					fill="none"
					stroke="currentColor"
					stroke-width="3"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M24 40V27" /><path d="M24 27L10 22" /><path d="M24 27L29 16" />
					<path d="M28.5 18L40 14M28 18L19 15" />
					<circle cx="31" cy="10" r="4.5" fill="currentColor" stroke="none" />
				</svg>
				{#each programs as p, i (p)}
					{#if i > 0}<span class="chalk" aria-hidden="true">·</span>{/if}
					<span>{p}</span>
				{/each}
			</div>
		</div>

		<section id="how" class="wrap section">
			<h2>From the gym floor to the kitchen table.</h2>
			<div class="cards">
				{#each steps as s (s.title)}
					<div class="card">
						<svg
							class="chalk"
							aria-hidden="true"
							viewBox="0 0 24 24"
							width="28"
							height="28"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							{#if s.icon === 'hand'}
								<path
									d="M9 11V5a2 2 0 0 1 4 0v6M13 10V8a2 2 0 0 1 4 0v5a7 7 0 0 1-7 7h-.5A5.5 5.5 0 0 1 5 16.5V13a2 2 0 0 1 4 0"
								/>
							{:else if s.icon === 'home'}
								<path d="M3 11l9-7 9 7M5 10v10h14V10" />
							{:else}
								<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
							{/if}
						</svg>
						<h3>{s.title}</h3>
						<p>{s.body}</p>
					</div>
				{/each}
			</div>
		</section>

		<section class="wrap section split">
			<div class="split-text">
				<h2>Your levels. Your skills. Your words.</h2>
				<p class="body">
					Start from a ready-made program (Recreational, Preschool, USAG Levels 1–5 or Xcel), then
					rename, reorder and add your own skills. “Beginner 2” means exactly what your gym says it
					means.
				</p>
				<p class="body">
					A level is its skill checklist, so a kid’s class and their skills never drift apart.
				</p>
			</div>
			<div class="panel">
				<div class="panel-head">
					<strong>Tue 4:00 · Beginner 2 · Beam</strong><span class="muted">8 athletes</span>
				</div>
				<ul class="rows">
					{#each beamSkills as s (s.name)}
						<li>
							<span>{s.name}</span><span class="status {s.status}">{statusLabel[s.status]}</span>
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<section class="wrap section split reverse">
			<div class="split-text">
				<h2>Show families what every class is building.</h2>
				<p class="body">
					Most parents only see progress at the end-of-session show. With {APP_NAME} they see it week
					by week, so the work your coaches put in is obvious at home.
				</p>
			</div>
			<div class="panel">
				<div class="panel-head">
					<strong>Emma · Cartwheel</strong><span class="muted">Floor · Beginner 1</span>
				</div>
				<ol class="timeline">
					{#each history as h (h.date)}
						<li class={h.kind === 'status' && h.text === 'Mastered' ? 'done' : ''}>
							<span class="when">{h.date}</span>
							{#if h.kind === 'note'}
								<span class="note">“{h.text}”</span>
							{:else}
								<span class="status {h.text === 'Mastered' ? 'mastered' : 'working'}">{h.text}</span
								>
							{/if}
						</li>
					{/each}
				</ol>
			</div>
		</section>

		<section id="families" class="wrap section">
			<p class="eyebrow">For athletes and families</p>
			<h2>Does your gym use {APP_NAME}?</h2>
			<p class="body narrow">
				Follow your progress, or your gymnast’s, from home. Older gymnasts can sign in themselves
				and track their own skills.
			</p>
			<div class="cards">
				{#each familyPoints as f (f.title)}
					<div class="card">
						<svg
							class="chalk"
							aria-hidden="true"
							viewBox="0 0 24 24"
							width="28"
							height="28"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							{#if f.icon === 'gift'}
								<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0" />
							{:else if f.icon === 'eye'}
								<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle
									cx="12"
									cy="12"
									r="3"
								/>
							{:else}
								<rect x="5" y="11" width="14" height="10" rx="2" /><path
									d="M8 11V7a4 4 0 0 1 8 0v4"
								/>
							{/if}
						</svg>
						<h3>{f.title}</h3>
						<p>{f.body}</p>
					</div>
				{/each}
			</div>
			<div class="families-signin">
				<p>Your gym will send you a link to sign in. Already have an account?</p>
				<a href="/login" class="btn-outline">Sign in <span aria-hidden="true">→</span></a>
			</div>
		</section>

		<section class="wrap section">
			<p class="eyebrow">Getting started</p>
			<h2>Your whole gym, set up in three steps.</h2>
			<ol class="setup">
				{#each setup as s, i (s.title)}
					<li>
						<span class="setup-num chalk" aria-hidden="true">{i + 1}</span>
						<h3>{s.title}</h3>
						<p>{s.body}</p>
					</li>
				{/each}
			</ol>
			<p class="body setup-note">
				Registration and billing stay where they are. {APP_NAME} just needs your roster.
			</p>
		</section>

		<section class="wrap closing">
			<h2>Bring your gym’s progress home.</h2>
			<p class="body">
				Your coaches already know how far every kid has come. Now their families can see it too.
			</p>
			<div class="closing-action">{@render cta('Create your gym')}</div>
		</section>
	</main>

	<footer class="wrap">
		<div class="rule footer">
			<svg
				class="rule-figure chalk"
				style="left: 16%"
				aria-hidden="true"
				viewBox="0 0 110 44"
				width="110"
				height="44"
				fill="none"
				stroke="currentColor"
				stroke-width="3"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M8 40C14 18 34 6 56 6" stroke-dasharray="1 9" stroke-width="2.5" />
				<path d="M70 44L77 33L84 44" />
				<circle cx="77" cy="37.5" r="4.5" fill="currentColor" stroke="none" />
				<path d="M77 33V20" /><path d="M77 20L66 9M77 20L88 9" />
			</svg>
			<span>© {new Date().getFullYear()} {APP_NAME} · Skill tracking for gymnastics gyms</span>
			<span class="footer-links">
				<a href="mailto:support@chalkboardgym.com">support@chalkboardgym.com</a>
				<a href="/login">Sign in</a>
			</span>
		</div>
	</footer>
</div>

<style>
	.landing {
		--navy: #1b2a4a;
		--ink-2: #4f5b73;
		--paper: #f7f5f0;
		--chalk: #257de0;
		--line: rgba(27, 42, 74, 0.12);
		--chalk-text: #1d68bf;
		font-family:
			'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif;
		font-size: 17px;
		color: var(--navy);
		background: var(--paper);
		min-height: 100vh;
		-webkit-font-smoothing: auto;
		-moz-osx-font-smoothing: auto;
	}
	:global(html) {
		scroll-behavior: smooth;
	}
	.landing a {
		color: var(--navy);
		text-decoration: none;
	}
	.landing a:hover {
		color: var(--chalk);
	}
	.chalk {
		color: var(--chalk);
	}
	.wrap {
		max-width: 1200px;
		margin: 0 auto;
		padding-left: 24px;
		padding-right: 24px;
		box-sizing: border-box;
	}
	h1,
	h2 {
		margin: 0;
		font-weight: 800;
		letter-spacing: -0.02em;
	}
	h2 {
		font-size: clamp(30px, 4.2vw, 40px);
		line-height: 1.1;
	}
	h3 {
		margin: 6px 0 0;
		font-size: 17px;
		font-weight: 700;
	}
	.body {
		margin: 20px 0 0;
		line-height: 1.65;
		color: var(--ink-2);
	}
	.muted {
		font-size: 15px;
		color: var(--ink-2);
	}

	/* Buttons */
	.btn-cta {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding: 0 24px;
		border-radius: 999px;
		background: var(--navy);
		color: #fff !important;
		font-weight: 700;
		transition: background 0.15s;
	}
	.btn-cta:hover {
		background: #2a3f6b;
	}
	.btn-cta-sm {
		min-height: 44px;
		padding: 0 18px;
		font-size: 15px;
	}
	.btn-outline {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 48px;
		padding: 0 22px;
		border-radius: 999px;
		border: 2px solid var(--navy);
		font-weight: 700;
		white-space: nowrap;
	}
	.text-link {
		font-weight: 600;
		padding: 12px 0;
		border-bottom: 2px solid var(--chalk);
		line-height: 1;
	}
	.btn-cta:focus-visible,
	.btn-outline:focus-visible,
	.landing a:focus-visible {
		outline: 3px solid var(--chalk);
		outline-offset: 3px;
	}

	/* Header */
	.header {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 12px 24px;
		align-items: center;
		justify-content: space-between;
		padding-top: 20px;
		padding-bottom: 20px;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 800;
		font-size: 19px;
		letter-spacing: -0.01em;
		padding: 10px 0;
	}
	/* The rings hang in the gap between the logo and the nav, and only when that gap is wide enough. */
	.rings-slot {
		flex: 1 1 0;
		min-width: 0;
		align-self: stretch;
		position: relative;
		container-type: inline-size;
	}
	.rings {
		position: absolute;
		left: 50%;
		top: -20px;
		transform: translateX(-50%);
		overflow: visible;
	}
	@container (max-width: 140px) {
		.rings {
			display: none;
		}
	}
	.nav {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 28px;
		align-items: center;
		font-size: 15px;
		font-weight: 500;
	}
	.nav > a:not(.btn-cta) {
		padding: 12px 0;
	}

	/* Hero */
	.hero {
		display: flex;
		flex-wrap: wrap;
		gap: 48px 64px;
		align-items: center;
		padding-top: 48px;
		padding-bottom: 96px;
	}
	.hero-text {
		flex: 1 1 400px;
		min-width: 0;
	}
	.hero h1 {
		font-size: clamp(44px, 6.4vw, 64px);
		line-height: 1.04;
		letter-spacing: -0.03em;
	}
	.lead {
		margin: 28px 0 0;
		line-height: 1.65;
		color: var(--ink-2);
		max-width: 460px;
	}
	.hero-actions {
		margin-top: 32px;
		display: flex;
		flex-wrap: wrap;
		gap: 16px 28px;
		align-items: center;
	}
	.hero-art {
		flex: 1.2 1 460px;
		min-width: 0;
		max-width: 600px;
		margin: 0 auto;
		position: relative;
	}
	.chip {
		position: absolute;
		background: #fff;
		border: 1px solid var(--line);
		border-radius: 10px;
		padding: 12px 14px;
		font-size: 15px;
		line-height: 1.35;
		box-shadow: 0 6px 20px -12px rgba(27, 42, 74, 0.35);
	}
	.chip-mastered {
		left: -12px;
		top: 58%;
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.chip-note {
		right: -8px;
		top: 12%;
		max-width: 220px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.chip-label {
		font-size: 13px;
		font-weight: 700;
		color: var(--ink-2);
	}

	/* Rules with stick figures */
	.rule {
		position: relative;
		border-top: 2px solid var(--navy);
	}
	.rule-figure {
		position: absolute;
		bottom: 100%;
		margin-bottom: 1px;
		overflow: visible;
	}
	.strip {
		padding: 22px 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px 28px;
		justify-content: center;
		font-size: 15px;
		font-weight: 500;
		color: var(--ink-2);
	}

	/* Sections */
	.section {
		padding-top: 96px;
		padding-bottom: 24px;
	}
	.cards {
		margin-top: 40px;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 20px;
	}
	.card {
		background: #fff;
		border: 1px solid var(--line);
		border-radius: 14px;
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.card p {
		margin: 0;
		line-height: 1.6;
		color: var(--ink-2);
	}
	.split {
		display: flex;
		flex-wrap: wrap;
		gap: 48px 64px;
		align-items: center;
	}
	.split.reverse {
		flex-direction: row-reverse;
	}
	.split-text {
		flex: 1 1 360px;
		min-width: 0;
	}
	.panel {
		flex: 1 1 500px;
		min-width: 0;
		background: #fff;
		border: 1px solid var(--line);
		border-radius: 14px;
		padding: 24px;
	}
	.panel-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 8px;
	}
	.rows,
	.timeline {
		list-style: none;
		margin: 16px 0 0;
		padding: 0;
		font-size: 15px;
	}
	.rows li {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 13px 0;
		border-top: 1px solid rgba(27, 42, 74, 0.1);
	}
	.status {
		font-weight: 700;
		font-size: 14px;
		padding: 4px 10px;
		border-radius: 999px;
		white-space: nowrap;
	}
	.status.mastered {
		color: #17663f;
		background: #e3f3ea;
	}
	.status.working {
		color: #8a5300;
		background: #fdf0d8;
	}
	.status.not-started {
		color: var(--ink-2);
		font-weight: 500;
	}
	.timeline li {
		position: relative;
		display: flex;
		gap: 16px;
		align-items: baseline;
		padding: 12px 0 12px 22px;
	}
	.timeline li::before {
		content: '';
		position: absolute;
		left: 4px;
		top: 19px;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		background: #fff;
		border: 2px solid var(--chalk);
		box-sizing: border-box;
	}
	.timeline li.done::before {
		background: var(--chalk);
	}
	.timeline li:not(:last-child)::after {
		content: '';
		position: absolute;
		left: 8px;
		top: 31px;
		bottom: -19px;
		width: 2px;
		background: rgba(37, 125, 224, 0.3);
	}
	.when {
		flex: 0 0 56px;
		color: var(--ink-2);
		font-weight: 600;
	}
	.note {
		line-height: 1.5;
	}
	.narrow {
		max-width: 640px;
	}
	.eyebrow {
		margin: 0 0 12px;
		font-size: 14px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--chalk-text);
	}
	.families-signin {
		margin-top: 24px;
		display: flex;
		flex-wrap: wrap;
		gap: 16px 24px;
		align-items: center;
		justify-content: space-between;
		background: #fff;
		border: 1px solid var(--line);
		border-radius: 14px;
		padding: 20px 28px;
	}
	.families-signin p {
		margin: 0;
		color: var(--ink-2);
		line-height: 1.5;
	}
	.setup {
		list-style: none;
		margin: 40px 0 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 32px 40px;
	}
	.setup li {
		border-top: 2px solid var(--navy);
		padding-top: 20px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.setup-num {
		font-size: 40px;
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.02em;
	}
	.setup p {
		margin: 0;
		line-height: 1.6;
		color: var(--ink-2);
	}
	.setup-note {
		margin-top: 32px;
	}
	.closing {
		padding-top: 120px;
		padding-bottom: 120px;
		text-align: center;
	}
	.closing h2 {
		max-width: 680px;
		margin: 0 auto;
	}
	.closing .body {
		max-width: 540px;
		margin-left: auto;
		margin-right: auto;
	}
	.closing-action {
		margin-top: 28px;
	}

	/* Footer */
	.footer {
		padding: 24px 0 40px;
		display: flex;
		flex-wrap: wrap;
		gap: 12px 28px;
		justify-content: space-between;
		font-size: 15px;
		color: var(--ink-2);
	}
	.footer-links {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 24px;
	}

	@media (max-width: 900px) {
		.rings {
			display: none;
		}
		/* Three across is too tight here, and two-plus-one leaves an orphan: stack them. */
		.cards,
		.setup {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 760px) {
		.nav > a[href^='#'] {
			display: none;
		}
		.hero {
			padding-top: 24px;
			padding-bottom: 72px;
		}
		.chip-note {
			right: 0;
			top: 4%;
		}
		.chip-mastered {
			left: 0;
		}
	}
	@media (max-width: 600px) {
		/* On phones the stickers would cover the picture: keep one, small, on the floor. */
		.chip-note {
			display: none;
		}
		.chip-mastered {
			top: auto;
			bottom: 5%;
			left: 4%;
			gap: 6px;
			padding: 7px 10px;
			font-size: 13px;
		}
		.section {
			padding-top: 72px;
		}
		.families-signin {
			padding: 20px;
		}
	}
</style>
