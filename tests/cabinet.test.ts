import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
	computeStats,
	parseSpecimen,
	readSpecimensFromDisk,
	slugifyScientificName,
	type Specimen,
} from '../src/shared/cabinet.ts';
import { renderCabinetHtml } from '../src/shared/cabinet-html.ts';

const lion: Specimen = {
	accession: 1,
	slug: 'panthera-leo',
	commonName: 'Lion',
	scientificName: 'Panthera leo',
	family: 'Felidae',
	status: 'extant',
	description: 'A large social cat of African savannas.',
	accessionedAt: '2026-12-21T10:00:00.000Z',
};

const dodo: Specimen = {
	accession: 2,
	slug: 'raphus-cucullatus',
	commonName: 'Dodo',
	scientificName: 'Raphus cucullatus',
	family: 'Columbidae',
	status: 'extinct',
	statusNote: 'Last recorded in the late 17th century on Mauritius.',
	description: 'A flightless pigeon from Mauritius.',
	accessionedAt: '2026-12-21T10:05:00.000Z',
};

test('slugifyScientificName produces file-safe ASCII slugs', () => {
	assert.equal(slugifyScientificName('Panthera leo'), 'panthera-leo');
	assert.equal(slugifyScientificName('  Ursus arctos horribilis '), 'ursus-arctos-horribilis');
	assert.equal(slugifyScientificName('Café sp.'), 'cafe-sp');
	assert.equal(slugifyScientificName('—'), '');
});

test('slugifyScientificName ignores a parenthetical authority so the binomial stays one drawer', () => {
	assert.equal(slugifyScientificName('Panthera leo (Linnaeus, 1758)'), 'panthera-leo');
	assert.equal(slugifyScientificName('Panthera leo (L., 1758)'), 'panthera-leo');
});

test('computeStats counts statuses and unique families', () => {
	const stats = computeStats([lion, dodo]);
	assert.deepEqual(stats, {
		total: 2,
		extant: 1,
		extinct: 1,
		unknown: 0,
		families: ['Columbidae', 'Felidae'],
		familyCount: 2,
	});
});

test('computeStats folds family case so felidae and Felidae are one family', () => {
	const stats = computeStats([
		lion,
		{ ...dodo, family: 'felidae', accession: 3, slug: 'panthera-pardus', scientificName: 'Panthera pardus' },
	]);
	assert.deepEqual(stats.families, ['Felidae']);
	assert.equal(stats.familyCount, 1);
});

test('parseSpecimen tolerates corrupt and foreign files', () => {
	assert.equal(parseSpecimen('not json'), null);
	assert.equal(parseSpecimen('{"accession": 1}'), null);
	assert.deepEqual(parseSpecimen(JSON.stringify(lion)), lion);
});

test('parseSpecimen rejects a card whose status is not extant, extinct, or unknown', () => {
	assert.equal(parseSpecimen(JSON.stringify({ ...lion, status: 'alive' })), null);
	const { status: _status, ...withoutStatus } = lion;
	assert.equal(parseSpecimen(JSON.stringify(withoutStatus)), null);
});

test('readSpecimensFromDisk reads cards, ignores noise, sorts by accession', async () => {
	const dir = await mkdtemp(join(tmpdir(), 'cabinet-test-'));
	try {
		const specimensDir = join(dir, 'specimens');
		await mkdir(specimensDir, { recursive: true });
		await writeFile(join(specimensDir, 'raphus-cucullatus.json'), JSON.stringify(dodo));
		await writeFile(join(specimensDir, 'panthera-leo.json'), JSON.stringify(lion));
		await writeFile(join(specimensDir, 'notes.txt'), 'not a card');
		await writeFile(join(specimensDir, 'broken.json'), '{');

		const specimens = await readSpecimensFromDisk(dir);
		assert.deepEqual(
			specimens.map((s) => s.accession),
			[1, 2],
		);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
});

test('renderCabinetHtml shows an empty state before any specimen is filed', () => {
	const html = renderCabinetHtml([]);
	assert.match(html, /The cabinet is empty/);
	assert.match(html, /<strong>0<\/strong>specimens/);
	assert.doesNotMatch(html, /setInterval/);
});

test('renderCabinetHtml renders cards, escapes content, and only polls when live', () => {
	const xss: Specimen = {
		...lion,
		accession: 3,
		slug: 'x',
		commonName: '<script>alert(1)</script>',
		description: 'Tom & Jerry "quoted"',
	};
	const html = renderCabinetHtml([dodo, lion, xss], { live: true });
	assert.match(html, /No\. 0001/);
	assert.match(html, /No\. 0003/);
	assert.match(html, /Family <span>Felidae<\/span>/);
	assert.match(html, /Extinct/);
	assert.match(html, /Last recorded in the late 17th century/);
	assert.ok(!html.includes('<script>alert(1)</script>'));
	assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
	assert.match(html, /Tom &amp; Jerry &quot;quoted&quot;/);
	assert.match(html, /setInterval/);
});
