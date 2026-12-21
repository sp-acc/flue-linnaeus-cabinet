import { defineTool } from '@flue/runtime';
import { GALLERY_FILE } from '../shared/cabinet.ts';
import { readSpecimensFromSandbox, writeGalleryToSandbox } from '../shared/cabinet-sandbox.ts';
import { renderCabinetHtml } from '../shared/cabinet-html.ts';

/** Rebuild the static HTML gallery (index.html) from the specimen cards. */
export const renderCabinet = defineTool({
	name: 'render_cabinet',
	description:
		"Rebuild the cabinet's HTML gallery page (index.html) from every specimen card currently on file. A static, shareable display of the whole collection. Call it when the visitor asks to see, print, or rebuild the gallery or book.",
	harness: true,
	async run({ harness }) {
		const sandbox = harness.sandbox;
		const specimens = await readSpecimensFromSandbox(sandbox);
		const html = renderCabinetHtml(specimens);
		await writeGalleryToSandbox(sandbox, html);
		const path = sandbox.resolvePath(GALLERY_FILE);
		return {
			output: {
				path,
				specimenCount: specimens.length,
				message: `Gallery rebuilt with ${specimens.length} specimen${specimens.length === 1 ? '' : 's'} at ${path}.`,
			},
		};
	},
});
