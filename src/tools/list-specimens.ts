import { defineTool } from '@flue/runtime';
import { computeStats, formatAccession } from '../shared/cabinet.ts';
import { readSpecimensFromSandbox } from '../shared/cabinet-sandbox.ts';

/** Read the current cabinet: every card plus collection totals. */
export const listSpecimens = defineTool({
	name: 'list_specimens',
	description:
		"List every specimen currently held in Linnaeus's Cabinet — accession number, common and scientific name, family, status, and when it was accessioned — together with totals by status and family. Use when the visitor asks what is in the cabinet, wants a tour of the collection, or asks for a specific specimen's accession number.",
	harness: true,
	async run({ harness }) {
		const specimens = await readSpecimensFromSandbox(harness.sandbox);
		return {
			output: {
				cabinet: computeStats(specimens),
				specimens: specimens.map((s) => ({
					accession: s.accession,
					label: formatAccession(s.accession),
					commonName: s.commonName,
					scientificName: s.scientificName,
					family: s.family,
					status: s.status,
					accessionedAt: s.accessionedAt,
				})),
			},
		};
	},
});
