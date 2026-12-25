import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

/** Where the cabinet lives on disk. Override with the CABINET_DIR env var. */
export const CABINET_DIR = resolve(process.env.CABINET_DIR ?? './data/cabinet');

export const SPECIMENS_DIR = 'specimens';
export const GALLERY_FILE = 'index.html';

export type SpecimenStatus = 'extant' | 'extinct' | 'unknown';

export type Specimen = {
	accession: number;
	slug: string;
	commonName: string;
	scientificName: string;
	family: string;
	status: SpecimenStatus;
	statusNote?: string;
	description: string;
	accessionedAt: string;
};

export type CabinetStats = {
	total: number;
	extant: number;
	extinct: number;
	unknown: number;
	families: string[];
	familyCount: number;
};

/** Make sure the cabinet folders exist before a sandbox binds to them. */
export function ensureCabinetDir(dir: string = CABINET_DIR): void {
	mkdirSync(join(dir, SPECIMENS_DIR), { recursive: true });
}

/** "felidae" / "FELIDAE" -> "Felidae". Family names are one proper noun. */
export function canonicalFamily(family: string): string {
	const trimmed = family.trim().replace(/\s+/g, ' ');
	if (!trimmed) return '';
	return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

/**
 * "Panthera leo" -> "panthera-leo". A parenthetical authority
 * ("Panthera leo (Linnaeus, 1758)") is dropped so it stays the same drawer.
 * Extra epithets are kept, so a subspecies does not collapse into the species.
 */
export function slugifyScientificName(scientificName: string): string {
	return scientificName
		.replace(/\([^)]*\)/g, ' ')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

export function specimenFileName(slug: string): string {
	return `${SPECIMENS_DIR}/${slug}.json`;
}

export function formatAccession(accession: number): string {
	return `No. ${String(accession).padStart(4, '0')}`;
}

export function computeStats(specimens: readonly Specimen[]): CabinetStats {
	const families = [...new Set(specimens.map((s) => canonicalFamily(s.family)).filter(Boolean))].sort((a, b) =>
		a.localeCompare(b),
	);
	return {
		total: specimens.length,
		extant: specimens.filter((s) => s.status === 'extant').length,
		extinct: specimens.filter((s) => s.status === 'extinct').length,
		unknown: specimens.filter((s) => s.status === 'unknown').length,
		families,
		familyCount: families.length,
	};
}

export function sortSpecimens(specimens: readonly Specimen[]): Specimen[] {
	return [...specimens].sort((a, b) => a.accession - b.accession);
}

/** Stable token for the live gallery. Changes when a card's content changes, not only its count. */
export function cabinetRevision(specimens: readonly Specimen[]): string {
	let hash = 0x811c9dc5;
	const feed = (text: string) => {
		for (let i = 0; i < text.length; i++) {
			hash ^= text.charCodeAt(i);
			hash = Math.imul(hash, 0x01000193);
		}
	};
	for (const specimen of sortSpecimens(specimens)) {
		feed(
			[
				specimen.accession,
				specimen.slug,
				specimen.commonName,
				specimen.scientificName,
				canonicalFamily(specimen.family),
				specimen.status,
				specimen.statusNote ?? '',
				specimen.description,
				specimen.accessionedAt,
			].join('\u001f'),
		);
		feed('\u001e');
	}
	return (hash >>> 0).toString(16);
}

export function parseSpecimen(raw: string): Specimen | null {
	try {
		const value = JSON.parse(raw) as Partial<Specimen>;
		if (
			typeof value.accession !== 'number' ||
			typeof value.slug !== 'string' ||
			typeof value.commonName !== 'string' ||
			typeof value.scientificName !== 'string' ||
			typeof value.family !== 'string' ||
			typeof value.description !== 'string' ||
			(value.status !== 'extant' && value.status !== 'extinct' && value.status !== 'unknown')
		) {
			return null;
		}
		return value as Specimen;
	} catch {
		return null;
	}
}

async function loadSpecimens(dir: string, readFile: (path: string) => Promise<string> | string, files: string[]) {
	const specimens: Specimen[] = [];
	for (const file of files) {
		if (!file.endsWith('.json')) continue;
		try {
			const parsed = parseSpecimen(await readFile(join(dir, SPECIMENS_DIR, file)));
			if (parsed) specimens.push(parsed);
		} catch {
			// A half-written or foreign file is skipped, never fatal.
		}
	}
	return sortSpecimens(specimens);
}

/** Read the cabinet from disk (HTTP routes). Returns [] when it does not exist yet. */
export async function readSpecimensFromDisk(dir: string = CABINET_DIR): Promise<Specimen[]> {
	let files: string[];
	try {
		files = await readdir(join(dir, SPECIMENS_DIR));
	} catch {
		return [];
	}
	return loadSpecimens(dir, (path) => readFile(path, 'utf8'), files);
}

/** Synchronous sibling, for the agent's render-time ledger. */
export function readSpecimensSync(dir: string = CABINET_DIR): Specimen[] {
	let files: string[];
	try {
		files = readdirSync(join(dir, SPECIMENS_DIR));
	} catch {
		return [];
	}
	const specimens: Specimen[] = [];
	for (const file of files) {
		if (!file.endsWith('.json')) continue;
		try {
			const parsed = parseSpecimen(readFileSync(join(dir, SPECIMENS_DIR, file), 'utf8'));
			if (parsed) specimens.push(parsed);
		} catch {
			// skip unreadable file
		}
	}
	return sortSpecimens(specimens);
}
