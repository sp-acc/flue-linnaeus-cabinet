import type { Sandbox } from '@flue/runtime';
import { GALLERY_FILE, SPECIMENS_DIR, parseSpecimen, sortSpecimens, specimenFileName, type Specimen } from './cabinet.ts';

/**
 * Read every specimen card through the agent's sandbox. Paths are relative to
 * the sandbox working directory (the cabinet's home).
 */
export async function readSpecimensFromSandbox(sandbox: Sandbox): Promise<Specimen[]> {
	if (!(await sandbox.exists(SPECIMENS_DIR))) return [];
	const entries = await sandbox.readdir(SPECIMENS_DIR);
	const specimens: Specimen[] = [];
	for (const entry of entries) {
		if (!entry.endsWith('.json')) continue;
		try {
			const parsed = parseSpecimen(await sandbox.readFile(`${SPECIMENS_DIR}/${entry}`));
			if (parsed) specimens.push(parsed);
		} catch {
			// skip unreadable file
		}
	}
	return sortSpecimens(specimens);
}

export async function writeSpecimenToSandbox(sandbox: Sandbox, specimen: Specimen): Promise<string> {
	const path = specimenFileName(specimen.slug);
	await sandbox.writeFile(path, `${JSON.stringify(specimen, null, 2)}\n`);
	return path;
}

export async function writeGalleryToSandbox(sandbox: Sandbox, html: string): Promise<string> {
	await sandbox.writeFile(GALLERY_FILE, html);
	return GALLERY_FILE;
}
