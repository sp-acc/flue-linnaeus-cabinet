import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessionSpecimen } from '../src/tools/accession-specimen.ts';
import { listSpecimens } from '../src/tools/list-specimens.ts';
import { renderCabinet } from '../src/tools/render-cabinet.ts';

/** Minimal in-memory stand-in for the sandbox verbs the tools use. */
class FakeSandbox {
	readonly cwd = '/tmp/cabinet';
	files = new Map<string, string>();

	async exists(path: string): Promise<boolean> {
		return this.files.has(path) || [...this.files.keys()].some((key) => key.startsWith(`${path}/`));
	}

	async readdir(path: string): Promise<string[]> {
		const prefix = `${path}/`;
		const names = new Set<string>();
		for (const key of this.files.keys()) {
			if (key.startsWith(prefix)) names.add(key.slice(prefix.length).split('/')[0]!);
		}
		return [...names];
	}

	async readFile(path: string): Promise<string> {
		const value = this.files.get(path);
		if (value === undefined) throw new Error(`ENOENT: ${path}`);
		return value;
	}

	async writeFile(path: string, content: string | Uint8Array): Promise<void> {
		this.files.set(path, typeof content === 'string' ? content : new TextDecoder().decode(content));
	}

	resolvePath(path: string): string {
		return `${this.cwd}/${path}`;
	}
}

type ToolOutput = Record<string, unknown>;

async function runTool(tool: unknown, sandbox: FakeSandbox, data?: unknown): Promise<ToolOutput> {
	const run = (tool as { run: (ctx: unknown) => Promise<{ output: ToolOutput }> }).run;
	const result = await run({
		data,
		harness: { sandbox },
		log: { info() {}, warn() {}, error() {} },
		toolCallId: 'test-call',
	});
	return result.output;
}

test('accession_specimen files cards, numbers them, and reacts to the collection', async () => {
	const sandbox = new FakeSandbox();

	const first = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Lion',
		scientificName: 'Panthera leo',
		family: 'Felidae',
		status: 'extant',
		description: 'A large social cat.',
	});
	assert.equal(first.accessioned, true);
	assert.equal(first.accession, 1);
	assert.equal(first.label, 'No. 0001');
	assert.equal(first.firstOfFamily, true);
	assert.match(String(first.message), /very first specimen/);

	const duplicate = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Lion',
		scientificName: 'Panthera leo',
		family: 'Felidae',
		status: 'extant',
		description: 'A large social cat.',
	});
	assert.equal(duplicate.duplicate, true);
	assert.equal(duplicate.accession, 1);
	assert.match(String(duplicate.message), /already in the cabinet as No\. 0001/);

	const second = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Tiger',
		scientificName: 'Panthera tigris',
		family: 'Felidae',
		status: 'extant',
		description: 'A striped big cat.',
	});
	assert.equal(second.accession, 2);
	assert.equal(second.firstOfFamily, false);
	assert.match(String(second.message), /joins one other Felidae/);

	const third = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Dodo',
		scientificName: 'Raphus cucullatus',
		family: 'Columbidae',
		status: 'extinct',
		statusNote: 'Last recorded in the late 17th century.',
		description: 'A flightless pigeon.',
	});
	assert.equal(third.accession, 3);
	assert.match(String(third.message), /first Columbidae/);
	assert.match(String(third.message), /first extinct specimen/);
	assert.equal(sandbox.files.size, 3);

	const authority = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Lion',
		scientificName: 'Panthera leo (Linnaeus, 1758)',
		family: 'Felidae',
		status: 'extant',
		description: 'A large social cat.',
	});
	assert.equal(authority.duplicate, true);
	assert.equal(authority.accession, 1);
	assert.equal(sandbox.files.size, 3);
});

test('accession_specimen stores a canonical family name', async () => {
	const sandbox = new FakeSandbox();
	await runTool(accessionSpecimen, sandbox, {
		commonName: 'Leopard',
		scientificName: 'Panthera pardus',
		family: 'felidae',
		status: 'extant',
		description: 'A spotted big cat.',
	});
	const card = JSON.parse(sandbox.files.get('specimens/panthera-pardus.json') ?? '{}') as { family: string };
	assert.equal(card.family, 'Felidae');

	const next = await runTool(accessionSpecimen, sandbox, {
		commonName: 'Cheetah',
		scientificName: 'Acinonyx jubatus',
		family: 'FELIDAE',
		status: 'extant',
		description: 'A sprinting cat.',
	});
	assert.match(String(next.message), /joins one other Felidae/);
});

test('list_specimens reports the full collection with stats', async () => {
	const sandbox = new FakeSandbox();
	await runTool(accessionSpecimen, sandbox, {
		commonName: 'Lion',
		scientificName: 'Panthera leo',
		family: 'Felidae',
		status: 'extant',
		description: 'A large social cat.',
	});
	const output = await runTool(listSpecimens, sandbox);
	assert.equal((output.cabinet as { total: number }).total, 1);
	assert.deepEqual(output.specimens, [
		{
			accession: 1,
			label: 'No. 0001',
			commonName: 'Lion',
			scientificName: 'Panthera leo',
			family: 'Felidae',
			status: 'extant',
			accessionedAt: (output.specimens as { accessionedAt: string }[])[0]!.accessionedAt,
		},
	]);
});

test('render_cabinet writes index.html built from the cards', async () => {
	const sandbox = new FakeSandbox();
	await runTool(accessionSpecimen, sandbox, {
		commonName: 'Lion',
		scientificName: 'Panthera leo',
		family: 'Felidae',
		status: 'extant',
		description: 'A large social cat.',
	});
	const output = await runTool(renderCabinet, sandbox);
	assert.equal(output.specimenCount, 1);
	assert.equal(output.path, '/tmp/cabinet/index.html');
	const html = sandbox.files.get('index.html') ?? '';
	assert.match(html, /Linnaeus's Cabinet/);
	assert.match(html, /Panthera leo/);
});
