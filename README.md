# Linnaeus's Cabinet

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A small [Flue](https://flueframework.com) demo: a custom AI agent that turns the `in-latin` skill into a growing natural-history museum.**

You talk to the **Curator**. Name an animal and the Curator identifies it honestly — following the skill's rules for groups, ambiguous names, extinct species, fictional creatures, and uncertainty — files a specimen card into the cabinet, and tells you what the collection just gained. Every animal becomes a real JSON card in a sandboxed folder, and the whole collection is rendered as a shareable gallery page.

![Linnaeus's Cabinet gallery](docs/cabinet-preview.png)

## What it does

The project explores what a Claude Code *skill* becomes when you give it a body in [Flue](https://flueframework.com): the Markdown skill stays the brain (verbatim, unchanged), while TypeScript tools, a sandbox, durable sessions, and HTTP routes turn it into a small product.

```text
$ npm run say -- "lion"

Common Name: Lion
Scientific Name: *Panthera leo* (Family: *Felidae*)
Status: Extant
Description: A large, social cat, the only felid that lives in prides of related
females and their young…

**Curator's note:** Accessioned as **No. 0001**, the very first specimen in the
collection, and the first of its family, *Felidae*. The cabinet now holds
**1 specimen across 1 family**.

$ npm run say -- "dodo"

Common Name: Dodo
Scientific Name: *Raphus cucullatus* (Family: *Columbidae*)
Status: Extinct — last recorded in the late 17th century on Mauritius
Description: A large, flightless pigeon endemic to the island of Mauritius…

**Curator's note:** Accessioned as **No. 0002**, the first *Columbidae* in the
cabinet and our first extinct specimen. The collection now holds **2 specimens
across 2 families** (1 extant, 1 extinct).
```

Other things the Curator can do:

- `"what's in the cabinet?"` — a guided tour of the collection, grouped by family (`list_specimens`)
- `"show me the gallery"` — rebuilds `data/cabinet/index.html` from the cards (`render_cabinet`)
- `"wolf and tiger"` — one specimen block per animal in a single turn
- `"dragon"` — fictional creatures are politely declined, not filed
- Ask for an animal twice — the Curator finds its existing drawer instead of filing a duplicate

## How it works

```text
visitor: "tiger"
   │
   ▼
Curator (src/agents/curator.ts)          ← agent function + live cabinet ledger, re-read each render
   ├─ useSkill(in-latin)                 ← SKILL.md copied unchanged from the plugin
   ├─ useSandbox(local({ cwd }))         ← real folder: data/cabinet/ (override with CABINET_DIR)
   ├─ useTool(accession_specimen)        ← writes specimens/<slug>.json, numbers it, reacts
   ├─ useTool(list_specimens)            ← collection tour + stats
   └─ useTool(render_cabinet)            ← rebuilds index.html from the cards
```

- **Skill as the brain.** `src/skills/in-latin/SKILL.md` is the plugin's skill verbatim. Flue imports it statically and mounts it with `useSkill(inLatin)`; the model activates it per conversation and applies its honesty rules before anything is filed.
- **Tools as the code.** The Curator never writes files itself. Three `harness: true` tools talk to the agent's sandbox (`harness.sandbox`) and compute the collection's reactions in TypeScript: accession numbers, duplicates, first-of-family, first extinct specimen, running totals.
- **Persistence is two-layered.** Conversation state and accepted work live in Flue's storage (`src/db.ts`, SQLite under `data/flue.db/`), so the agent survives restarts and continues across `flue run --id` invocations. The cabinet itself is plain JSON on disk — inspectable, editable by hand, and shared by every Curator conversation on the machine.
- **Gallery.** `render_cabinet` or the `/cabinet` route renders one self-contained HTML page from the cards: no external fonts, scripts, or assets.

### Flue features exercised

| Feature | Where |
|---|---|
| Agent functions & hooks (`useModel`, `useSandbox`, `useSkill`, `useTool`) | `src/agents/curator.ts` |
| Agent Skills (Agent Skills format, `SKILL.md` import + `useSkill`) | `src/skills/in-latin/SKILL.md` |
| Custom typed tools (Valibot input schemas, JSON results) | `src/tools/*.ts` |
| Harness access to the live sandbox (`harness.sandbox`) | `src/tools/*.ts` |
| `local()` sandbox on the Node target | `src/agents/curator.ts` |
| Durable conversations (SQLite storage adapter) | `src/db.ts` |
| HTTP routing (Hono + `createAgentRouter`) | `src/app.ts` |
| Build & dev tooling (`@flue/vite`, `flue run`) | `vite.config.ts`, `package.json` |

## Quick start

Requires **Node.js >= 22.19**.

```bash
npm install
cp .env.example .env        # then add your provider key to .env
npm run say -- "lion"
npm run say -- "dodo"
npm run say -- "what's in the cabinet?"
npm run say -- "show me the gallery"
open data/cabinet/index.html   # macOS; use xdg-open on Linux
```

`npm run say` is shorthand for `flue run src/agents/curator.ts --id cabinet-1 -m …`: it runs the agent locally with no server, and the same `--id` continues the same conversation (and the same cabinet) across invocations.

### Model providers

The project defaults to **DeepSeek Flash** (`deepseek/deepseek-flash`): put `DEEPSEEK_API_KEY="…"` in `.env`.

Flue is built on [Pi](https://pi.dev/docs/latest/providers) and supports many providers out of the box — each has its own key variable. To use another one, set its key (for example `ANTHROPIC_API_KEY`) and point `CABINET_MODEL` at a `provider/model`, such as `deepseek/deepseek-v4-pro` for the larger DeepSeek model or `anthropic/claude-sonnet-4-6` for Claude. Note that provider keys are not interchangeable: a DeepSeek key in `ANTHROPIC_API_KEY` will fail, because Pi's Anthropic provider always calls `api.anthropic.com`.

### Served mode (live gallery)

```bash
npm run dev
```

- Gallery: <http://localhost:5173/cabinet> — reloads itself whenever a new specimen is filed.
- Conversation endpoint: `POST /agents/curator/:id` with a user message:

```bash
curl -X POST http://localhost:5173/agents/curator/visitor-1 \
  -H 'content-type: application/json' \
  -d '{"kind":"user","body":"giant panda"}'
```

## Project layout

```text
flue-linnaeus-cabinet/
├── src/
│   ├── agents/curator.ts          # the Curator agent function ('use agent')
│   ├── skills/in-latin/SKILL.md   # verbatim copy of the plugin's in-latin skill
│   ├── tools/
│   │   ├── accession-specimen.ts  # file one specimen card, report what it changed
│   │   ├── list-specimens.ts      # read the cabinet
│   │   └── render-cabinet.ts      # write index.html gallery
│   ├── shared/
│   │   ├── cabinet.ts             # specimen type, slugs, stats, disk readers
│   │   ├── cabinet-sandbox.ts     # read/write cards through the sandbox
│   │   └── cabinet-html.ts        # gallery renderer
│   ├── app.ts                     # routes: /agents/curator, /cabinet
│   └── db.ts                      # SQLite conversation storage
├── tests/                         # offline unit tests (cabinet logic, tools, HTML)
├── docs/cabinet-preview.png       # gallery screenshot
├── data/                          # created at runtime: cards, gallery, Flue db (gitignored)
├── flue.config.ts                 # target: node
└── vite.config.ts                 # @flue/vite
```

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `DEEPSEEK_API_KEY` (or your provider's key) | — | Model provider credentials; loaded from `.env` by `flue run` and `vite dev`. |
| `CABINET_MODEL` | `deepseek/deepseek-flash` | Model specifier (`provider/model`, per Pi), e.g. `deepseek/deepseek-v4-pro`. |
| `CABINET_DIR` | `./data/cabinet` | Where the cabinet lives: `specimens/` + `index.html`. |
| `PORT` | `3000` (built) / `5173` (dev) | Server port. |

## Development

```bash
npm test            # node --test: stats, slugs, tool reactions, HTML escaping, gallery output
npm run check:types # tsc --noEmit
npm run build       # dist/server.mjs
npm run start       # run the built server
```

To reset the museum, delete `data/` — that clears both the cabinet and the stored conversations.

## Notes

- **No external data sources.** Every fact comes from the model applying the `in-latin` skill; the tool layer only files, counts, and reacts.
- **About `local()`.** The sandbox binds directly to the host filesystem and shell (by design on the Node target). The tools only touch the cabinet folder, but this is a local demo — for untrusted or multi-user serving, run it in a container/VM or switch to a remote sandbox adapter.
- **Skill updates.** `src/skills/in-latin/SKILL.md` is a verbatim copy. If you edit the source skill in [`sp-acc/ai-plugins-sandbox`](https://github.com/sp-acc/ai-plugins-sandbox) (`plugins/animal/skills/in-latin/SKILL.md`), copy it over again.

## Ideas for next steps

- Give extant vs. extinct animals separate wings in the gallery, or group cards by family.
- Add a subagent — e.g. an "Archivist" who writes a paragraph of museum-label prose for the latest acquisition.
- Post each new accession to Slack or GitHub via a Flue channel, or deploy the served mode to Cloudflare.
- Add a "cabinet of curiosities" quiz tool that draws clues from filed cards.

## Credits

- [Flue](https://github.com/withastro/flue) by the Astro team — the agent harness framework this demo is built on.
- The `in-latin` skill, from [`sp-acc/ai-plugins-sandbox`](https://github.com/sp-acc/ai-plugins-sandbox).

## License

[MIT](LICENSE) © Srdjan Perovic
