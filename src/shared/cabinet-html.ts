import { cabinetRevision, canonicalFamily, computeStats, formatAccession, type Specimen, type SpecimenStatus } from './cabinet.ts';

export interface GalleryOptions {
	/** When served over HTTP, poll for new specimens and reload the page. */
	live?: boolean;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function formatDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;
	return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function statusToken(status: string): SpecimenStatus {
	if (status === 'extant' || status === 'extinct' || status === 'unknown') return status;
	return 'unknown';
}

function statusLabel(status: SpecimenStatus): string {
	if (status === 'extant') return 'Extant';
	if (status === 'extinct') return 'Extinct';
	return 'Unknown';
}

function renderCard(specimen: Specimen): string {
	const status = statusToken(specimen.status);
	const statusNote = specimen.statusNote
		? `<p class="status-note">${escapeHtml(specimen.statusNote)}</p>`
		: '';
	return `
		<article class="specimen specimen--${status}">
			<header class="specimen__head">
				<span class="accession">${escapeHtml(formatAccession(specimen.accession))}</span>
				<span class="stamp stamp--${status}">${escapeHtml(statusLabel(status))}</span>
			</header>
			<h2 class="common-name">${escapeHtml(specimen.commonName)}</h2>
			<p class="scientific-name">${escapeHtml(specimen.scientificName)}</p>
				<p class="family">Family <span>${escapeHtml(canonicalFamily(specimen.family))}</span></p>
			${statusNote}
			<p class="description">${escapeHtml(specimen.description)}</p>
			<footer class="specimen__foot">Accessioned ${escapeHtml(formatDate(specimen.accessionedAt))}</footer>
		</article>`;
}

/**
 * Render the whole cabinet as one self-contained HTML page: the specimen
 * gallery written by the render_cabinet tool and served at /cabinet.
 */
export function renderCabinetHtml(specimens: readonly Specimen[], options: GalleryOptions = {}): string {
	const stats = computeStats(specimens);
	const sorted = [...specimens].sort((a, b) => a.accession - b.accession);

	const body =
		sorted.length === 0
			? `
		<section class="empty">
			<p class="empty__mark">✦</p>
			<h2>The cabinet is empty</h2>
			<p>Ask the Curator for an animal — try <em>lion</em>, <em>dodo</em>, or <em>giant panda</em> — and its specimen card will appear here.</p>
		</section>`
			: `<section class="grid">${sorted.map(renderCard).join('')}</section>`;

		const liveScript = options.live
			? `
		<script>
			// Live gallery: reload when a card is filed, edited, or removed.
			// Pauses while the tab is hidden so a backgrounded page does not poll.
			let known = ${JSON.stringify(cabinetRevision(sorted))};
			async function refreshIfChanged() {
				if (document.hidden) return;
				try {
					const response = await fetch('/cabinet/specimens.json', { cache: 'no-store' });
					if (!response.ok) return;
					const data = await response.json();
					if (data.revision !== known) location.reload();
				} catch {}
			}
			setInterval(refreshIfChanged, 2500);
			document.addEventListener('visibilitychange', () => {
				if (!document.hidden) refreshIfChanged();
			});
		</script>`
			: '';

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>Linnaeus's Cabinet</title>
	<style>
		:root {
			--ink: #2b241c;
			--ink-soft: #6b5d4a;
			--paper: #f2e8d5;
			--paper-deep: #e7d9bf;
			--card: #fbf6e9;
			--line: rgba(43, 36, 28, 0.18);
			--green: #355c49;
			--green-soft: rgba(53, 92, 73, 0.12);
			--red: #7c2f2c;
			--red-soft: rgba(124, 47, 44, 0.1);
			--gold: #a88650;
			--serif: 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif;
			--mono: 'SF Mono', 'Cascadia Code', Menlo, Consolas, monospace;
		}

		* { box-sizing: border-box; }

		body {
			margin: 0;
			min-height: 100vh;
			color: var(--ink);
			font-family: var(--serif);
			background:
				radial-gradient(ellipse at 50% -10%, rgba(255, 252, 240, 0.85), transparent 55%),
				repeating-linear-gradient(0deg, transparent 0 28px, rgba(43, 36, 28, 0.028) 28px 29px),
				linear-gradient(180deg, var(--paper) 0%, var(--paper-deep) 100%);
		}

		.page {
			max-width: 1060px;
			margin: 0 auto;
			padding: 56px 24px 72px;
		}

		header.masthead {
			text-align: center;
			margin-bottom: 44px;
		}

		.eyebrow {
			font-family: var(--mono);
			font-size: 0.72rem;
			letter-spacing: 0.32em;
			text-transform: uppercase;
			color: var(--gold);
			margin: 0 0 14px;
		}

		h1 {
			font-size: clamp(2.1rem, 5vw, 3.3rem);
			font-weight: 500;
			letter-spacing: 0.01em;
			margin: 0;
		}

		.masthead .subtitle {
			font-style: italic;
			color: var(--ink-soft);
			margin: 12px 0 0;
			font-size: 1.05rem;
		}

		.rule {
			width: 180px;
			height: 1px;
			margin: 22px auto;
			background: linear-gradient(90deg, transparent, var(--gold), transparent);
		}

		.stats {
			display: flex;
			flex-wrap: wrap;
			justify-content: center;
			gap: 10px 26px;
			margin: 0;
			padding: 0;
			list-style: none;
		}

		.stats li {
			font-size: 0.9rem;
			color: var(--ink-soft);
			letter-spacing: 0.04em;
		}

		.stats strong {
			color: var(--ink);
			font-weight: 600;
			margin-right: 4px;
		}

		.grid {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
			gap: 22px;
			align-items: stretch;
		}

		.specimen {
			position: relative;
			display: flex;
			flex-direction: column;
			padding: 22px 22px 16px;
			background:
				linear-gradient(180deg, rgba(255, 255, 255, 0.55), transparent 45%),
				var(--card);
			border: 1px solid var(--line);
			border-top: 3px solid var(--green);
			border-radius: 3px;
			box-shadow:
				0 1px 0 rgba(255, 255, 255, 0.7) inset,
				0 10px 22px -14px rgba(43, 36, 28, 0.45);
		}

		.specimen--extinct { border-top-color: var(--red); }
		.specimen--unknown { border-top-color: var(--gold); }

		.specimen__head {
			display: flex;
			align-items: center;
			justify-content: space-between;
			gap: 12px;
			margin-bottom: 14px;
		}

		.accession {
			font-family: var(--mono);
			font-size: 0.74rem;
			letter-spacing: 0.14em;
			color: var(--ink-soft);
		}

		.stamp {
			display: inline-block;
			padding: 3px 9px 2px;
			font-family: var(--mono);
			font-size: 0.66rem;
			font-weight: 600;
			letter-spacing: 0.22em;
			text-transform: uppercase;
			border: 1.5px solid currentColor;
			border-radius: 2px;
			transform: rotate(-2deg);
		}

		.stamp--extant { color: var(--green); background: var(--green-soft); }
		.stamp--extinct { color: var(--red); background: var(--red-soft); }
		.stamp--unknown { color: var(--gold); background: rgba(168, 134, 80, 0.12); }

		.common-name {
			margin: 0;
			font-size: 1.45rem;
			font-weight: 500;
			line-height: 1.15;
		}

		.scientific-name {
			margin: 4px 0 10px;
			font-style: italic;
			font-size: 1.06rem;
			color: var(--ink-soft);
		}

		.family {
			margin: 0 0 10px;
			font-family: var(--mono);
			font-size: 0.7rem;
			letter-spacing: 0.16em;
			text-transform: uppercase;
			color: var(--ink-soft);
		}

		.family span {
			color: var(--ink);
			letter-spacing: 0.08em;
		}

		.status-note {
			margin: 0 0 10px;
			padding: 8px 10px;
			font-size: 0.84rem;
			font-style: italic;
			color: var(--red);
			background: var(--red-soft);
			border-left: 2px solid var(--red);
		}

		.description {
			margin: 0 0 18px;
			font-size: 0.95rem;
			line-height: 1.55;
			flex-grow: 1;
		}

		.specimen__foot {
			padding-top: 10px;
			border-top: 1px dashed var(--line);
			font-family: var(--mono);
			font-size: 0.66rem;
			letter-spacing: 0.12em;
			text-transform: uppercase;
			color: var(--ink-soft);
		}

		.empty {
			max-width: 520px;
			margin: 18px auto 0;
			padding: 46px 34px;
			text-align: center;
			border: 1px dashed var(--gold);
			border-radius: 4px;
			background: rgba(251, 246, 233, 0.6);
		}

		.empty__mark { font-size: 1.6rem; color: var(--gold); margin: 0 0 6px; }
		.empty h2 { font-weight: 500; margin: 0 0 10px; font-size: 1.4rem; }
		.empty p { margin: 0; color: var(--ink-soft); line-height: 1.6; }

		footer.colophon {
			margin-top: 54px;
			text-align: center;
			font-style: italic;
			font-size: 0.88rem;
			color: var(--ink-soft);
		}

		@media (max-width: 560px) {
			.page { padding: 36px 16px 48px; }
			.specimen { padding: 18px 16px 14px; }
		}
	</style>
</head>
<body>
	<div class="page">
		<header class="masthead">
			<p class="eyebrow">Museum Naturale</p>
			<h1>Linnaeus's Cabinet</h1>
			<p class="subtitle">A small museum of living and lost species, accession by accession.</p>
			<div class="rule"></div>
			<ul class="stats">
					<li><strong>${stats.total}</strong> specimen${stats.total === 1 ? '' : 's'}</li>
					<li><strong>${stats.familyCount}</strong> famil${stats.familyCount === 1 ? 'y' : 'ies'}</li>
					<li><strong>${stats.extant}</strong> extant</li>
					<li><strong>${stats.extinct}</strong> extinct</li>
					${stats.unknown ? `<li><strong>${stats.unknown}</strong> unknown</li>` : ''}
			</ul>
		</header>
		<main>${body}
		</main>
		<footer class="colophon">Ex animalibus, nomina — the cabinet grows one conversation at a time.</footer>
	</div>${liveScript}
</body>
</html>
`;
}
