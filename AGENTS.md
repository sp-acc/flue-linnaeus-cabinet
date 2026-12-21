# AGENTS.md

This is a [Flue](https://flueframework.com) project: agents are TypeScript functions.

## Layout

- `src/agents/curator.ts` — the **Curator** agent: mounts the `in-latin` skill, the cabinet tools, and a `local()` sandbox rooted at `data/cabinet/`.
- `src/skills/in-latin/SKILL.md` — the skill, copied unchanged from `plugins/animal/skills/in-latin/SKILL.md` in [`sp-acc/ai-plugins-sandbox`](https://github.com/sp-acc/ai-plugins-sandbox).
- `src/tools/` — custom Flue tools: `accession-specimen.ts`, `list-specimens.ts`, `render-cabinet.ts` (all `harness: true`, using `harness.sandbox`).
- `src/shared/` — cabinet data model (`cabinet.ts`), sandbox read/write (`cabinet-sandbox.ts`), gallery HTML (`cabinet-html.ts`).
- `src/app.ts` — HTTP route map: mounts the Curator at `/agents/curator`, serves the live gallery at `/cabinet`.
- `src/db.ts` — durable conversation storage (`sqlite('./data/flue.db')`).
- `tests/` — `node --test` unit tests for cabinet logic, tools, and gallery rendering.

## Commands

- `npm run say -- "lion"` — talk to the Curator locally (`flue run ... --id cabinet-1 -m`); the same `--id` continues the conversation and the cabinet persists in `data/cabinet/`.
- `npm run dev` — start the dev server (`/agents/curator`, `/cabinet`).
- `npm run build` — build `dist/server.mjs` (start with `npm run start`).
- `npm test` — run unit tests.
- `npm run check:types` — typecheck.
- `npx flue docs search <query>` — search the Flue docs from the terminal.
- `npx flue add` — list blueprints for adding channels, sandboxes, and databases.
