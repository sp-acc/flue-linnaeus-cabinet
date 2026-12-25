import { createAgentRouter } from '@flue/runtime/routing';
import { Hono } from 'hono';
import { Curator } from './agents/curator.ts';
import { cabinetRevision, readSpecimensFromDisk } from './shared/cabinet.ts';
import { renderCabinetHtml } from './shared/cabinet-html.ts';

const app = new Hono();

// The gallery is served live from the same cards the agent files.
app.get('/', (c) => c.redirect('/cabinet'));
app.get('/cabinet', async (c) => {
	const specimens = await readSpecimensFromDisk();
	return c.html(renderCabinetHtml(specimens, { live: true }));
});
app.get('/cabinet/specimens.json', async (c) => {
	const specimens = await readSpecimensFromDisk();
	return c.json({
		count: specimens.length,
		revision: cabinetRevision(specimens),
		accessions: specimens.map((s) => ({ accession: s.accession, slug: s.slug })),
	});
});

// Talk to the Curator with one POST per message:
//
//   curl -X POST http://localhost:5173/agents/curator/visitor-1 \
//     -H 'content-type: application/json' \
//     -d '{"kind":"user","body":"lion"}'
app.route('/agents/curator', createAgentRouter(Curator));

export default app;
