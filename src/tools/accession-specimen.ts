import { defineTool } from '@flue/runtime';
import * as v from 'valibot';
import {
	canonicalFamily,
	computeStats,
	formatAccession,
	slugifyScientificName,
	type Specimen,
} from '../shared/cabinet.ts';
import { readSpecimensFromSandbox, writeSpecimenToSandbox } from '../shared/cabinet-sandbox.ts';

/**
 * Accession one animal into the cabinet: writes its specimen card to the
 * sandbox and reports what the collection gained.
 */
export const accessionSpecimen = defineTool({
	name: 'accession_specimen',
	description:
		"Accession one real animal into Linnaeus's Cabinet by filing its specimen card. Call this once per animal you give a scientific name to, after consulting the in-latin skill for its names, family, status, and description. Do NOT call it for fictional creatures or when you are unsure of the binomial. Returns the new accession number, whether the species was already in the cabinet, whether it is a first for its family, and the updated cabinet totals.",
	input: v.object({
		commonName: v.pipe(v.string(), v.trim(), v.minLength(1)),
		scientificName: v.pipe(v.string(), v.trim(), v.minLength(2)),
		family: v.pipe(v.string(), v.trim(), v.minLength(1)),
		status: v.picklist(['extant', 'extinct', 'unknown']),
		statusNote: v.optional(v.pipe(v.string(), v.trim())),
		description: v.pipe(v.string(), v.trim(), v.minLength(1)),
	}),
	harness: true,
	async run({ data, harness }) {
		const sandbox = harness.sandbox;
		const slug = slugifyScientificName(data.scientificName);
		if (!slug) {
			throw new Error(`Could not derive a specimen file name from "${data.scientificName}".`);
		}

		const existing = await readSpecimensFromSandbox(sandbox);
		const duplicate = existing.find((s) => s.slug === slug);
		if (duplicate) {
			return {
				output: {
					accessioned: false,
					duplicate: true,
					accession: duplicate.accession,
					label: formatAccession(duplicate.accession),
					commonName: duplicate.commonName,
					scientificName: duplicate.scientificName,
					family: duplicate.family,
					status: duplicate.status,
					cabinet: computeStats(existing),
					message: `${duplicate.scientificName} (${duplicate.commonName}) is already in the cabinet as ${formatAccession(duplicate.accession)}. No new card was filed.`,
				},
			};
		}

		const accession = existing.reduce((max, s) => Math.max(max, s.accession), 0) + 1;
		const family = canonicalFamily(data.family);
		const familyKey = family.toLowerCase();
		const sameFamilyBefore = existing.filter((s) => canonicalFamily(s.family).toLowerCase() === familyKey);
		const hadExtinctBefore = existing.some((s) => s.status === 'extinct');

		const specimen: Specimen = {
			accession,
			slug,
			commonName: data.commonName,
			scientificName: data.scientificName,
			family,
			status: data.status,
			...(data.statusNote ? { statusNote: data.statusNote } : {}),
			description: data.description,
			accessionedAt: new Date().toISOString(),
		};

		const file = await writeSpecimenToSandbox(sandbox, specimen);
		const cabinet = computeStats([...existing, specimen]);

		const notes: string[] = [];
		if (existing.length === 0) {
			notes.push('This is the very first specimen in the cabinet.');
		} else if (sameFamilyBefore.length === 0) {
			notes.push(`This is the first ${specimen.family} in the cabinet.`);
		} else if (sameFamilyBefore.length === 1) {
			notes.push(`It joins one other ${specimen.family} already in the cabinet.`);
		} else {
			notes.push(`It joins ${sameFamilyBefore.length} other ${specimen.family} specimens already in the cabinet.`);
		}
		if (specimen.status === 'extinct' && existing.length > 0 && !hadExtinctBefore) {
			notes.push('The first extinct specimen in the cabinet.');
		}

		return {
			output: {
				accessioned: true,
				duplicate: false,
				accession,
				label: formatAccession(accession),
				file,
				firstOfFamily: sameFamilyBefore.length === 0,
				cabinet,
				message: [
					`Accessioned as ${formatAccession(accession)}: ${specimen.scientificName} (${specimen.commonName}), family ${specimen.family}, ${specimen.status}.`,
					...notes,
					`The cabinet now holds ${cabinet.total} specimen${cabinet.total === 1 ? '' : 's'} across ${cabinet.familyCount} famil${cabinet.familyCount === 1 ? 'y' : 'ies'} (${cabinet.extant} extant, ${cabinet.extinct} extinct${cabinet.unknown ? `, ${cabinet.unknown} unknown` : ''}).`,
				].join(' '),
			},
		};
	},
});
