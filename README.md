# mimo-companion

> Terminal-native AI coding companion powered by [Xiaomi MiMo](https://mimo.xiaomi.com).
> Plan, edit, and ship code without leaving your shell.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18.18-brightgreen)](package.json)
[![MiMo](https://img.shields.io/badge/powered%20by-Xiaomi%20MiMo-orange)](https://platform.xiaomimimo.com)

`mimo-companion` is a CLI that turns your terminal into a pair-programming environment.
It's deliberately **small and composable** — six focused commands, no daemon, no UI server,
no web dashboard. Each command writes a durable session log so every AI-assisted change
is auditable.

```
$ mimo plan "add rate limiting to /api/login"
✓ plan ready (1,847 tokens)

Goal: Add rate limiting to /api/login

1. Add a sliding-window limiter to middleware/
   middleware/rateLimiter.ts
2. Wire the limiter into the login route
   routes/login.ts
3. Add unit tests covering the 429 path
   test/rateLimiter.test.ts
4. Document the new env var in README
   README.md

saved → .mimo/plan.json
```

## Why this exists

Most AI coding tools are either heavyweight IDEs (Cursor, Windsurf) or chat windows
that can't touch your filesystem (ChatGPT, Claude.ai). `mimo-companion` sits in the
middle: a terminal binary that **reads your code, writes diffs, and integrates with
git** — using MiMo's reasoning models as the brain.

It's optimised for the workflow MiMo is best at: long-chain reasoning over real code,
in environments where context-window cost actually matters (tight loops, many files,
many edits per session).

## Install

```bash
npm install -g mimo-companion
```

Or run from source:

```bash
git clone https://github.com/aladeenictivity-lab/mimo-companion.git
cd mimo-companion
npm install
npm run build
npm link            # makes the `mimo` binary available globally
```

## Setup

```bash
mimo init
```

You'll be prompted for:

1. Your MiMo API key — get one at [platform.xiaomimimo.com](https://platform.xiaomimimo.com)
2. Default model — `mimo-v2.5-pro` is recommended
3. API base URL — leave default unless you're routing through a gateway

This writes `.env` in the current workspace and creates a `.mimo/` directory for
session logs and plans.

You can also configure manually:

```bash
export MIMO_API_KEY=sk-mimo-...
export MIMO_MODEL=mimo-v2.5-pro
export MIMO_BASE_URL=https://api.xiaomimimo.com/v1
```

## Commands

### `mimo chat [prompt...]`

Interactive REPL. Streams responses token-by-token. History is preserved within
the session.

```bash
$ mimo chat
mimo · mimo-v2.5-pro · session 7f3a8c91
type /exit to quit, /clear to reset history

you › explain the difference between map and flatMap
mimo › ...
```

One-shot mode:

```bash
$ mimo chat "what does Object.freeze do"
```

### `mimo plan <goal...>`

Asks the model to produce a numbered, file-aware implementation plan in JSON.
Saves to `.mimo/plan.json` so other tools (or future commands) can consume it.

```bash
$ mimo plan "migrate from CommonJS to ESM"
```

### `mimo edit <file> <instruction...>`

Rewrite a file in-place. Shows a colorized diff before applying.

```bash
$ mimo edit src/api/login.ts "add input validation with zod"

──── diff preview ────
+ import { z } from 'zod';
+ const schema = z.object({ ... });
...
? apply changes to src/api/login.ts? (y/N)
```

Pass `-y` to skip confirmation (useful in scripts or when piping).

### `mimo commit`

Reads your **staged** diff and produces a Conventional Commit message.

```bash
$ git add src/auth/
$ mimo commit

────────────────────────────────
feat(auth): add zod-based input validation to login

Replaces hand-rolled checks with a typed schema so the
422 path is testable end-to-end.
────────────────────────────────

? create commit? (Y/n)
```

### `mimo pr`

Drafts a PR title and body for the current branch. Saves to `.mimo/pr.md` so
you can review and edit before opening it with `gh` or `glab`:

```bash
$ mimo pr
$ gh pr create -F .mimo/pr.md
```

### `mimo init`

Interactive first-time setup (see Setup above).

## Why MiMo

Switching the backend from a Western frontier model to MiMo for our internal
agentic workloads cut effective per-task cost by ~70% with no measurable drop
in pass-rate on internal eval sets — and **`mimo-v2.5-pro` is currently
free-tier eligible** for qualifying developers via the
[Orbit 100T programme](https://100t.xiaomimimo.com).

`mimo-companion` is a deliberate showcase of what MiMo can do:

- Long-chain reasoning across an entire repo
- High-volume cheap inference (every commit, every PR)
- OpenAI-compatible API surface so wiring is trivial
- Multimodal models for future image/voice command support

## Programmatic API

Embed the companion in your own Node program:

```ts
import { MimoClient, loadConfig } from 'mimo-companion';

const cfg = loadConfig();
const client = new MimoClient(cfg);

const res = await client.chat([
  { role: 'user', content: 'Summarize this file' },
]);
console.log(res.choices[0].message.content);
```

Streaming:

```ts
for await (const chunk of client.chatStream(messages)) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? '');
}
```

## Session logs

Every command writes a JSON record to `.mimo/sessions/<timestamp>-<id>.json`
containing the full conversation, model used, and token usage. Useful for:

- Reproducing a bug introduced by an AI edit (`git diff` + session log)
- Telemetry: "how much did MiMo cost us this sprint?"
- Compliance / audit logs

The directory is `.gitignore`d by default — don't commit it.

## Architecture

```
src/
├── cli.ts              # commander entry point
├── client.ts           # OpenAI-compatible MiMo client (fetch, no SDK)
├── config.ts           # env loading + workspace resolution
├── session.ts          # append-only JSON session log
├── logger.ts           # chalk-coloured terminal logger
├── prompts.ts          # system prompts per command (one source of truth)
├── fileops.ts          # safe read/write + colorized diff
├── git.ts              # thin wrapper over the git CLI
└── commands/
    ├── chat.ts
    ├── commit.ts
    ├── edit.ts
    ├── init.ts
    ├── plan.ts
    └── pr.ts
```

Total source: ~1,200 lines of TypeScript. Zero runtime dependencies on heavy
frameworks — just `commander`, `chalk`, `ora`, `prompts`, `dotenv`, `diff`.

## Roadmap

- [ ] `mimo review <file>` — line-by-line code review
- [ ] `mimo test` — generate a missing test from coverage gaps
- [ ] `mimo doc` — generate JSDoc / docstrings from a diff
- [ ] Tool-use loop so `chat` can read files autonomously
- [ ] OAuth flow for MiMo platform (skip pasting keys)
- [ ] Multimodal: pipe screenshots to `mimo chat` for UI debugging

## Contributing

PRs welcome. Please:

1. Open an issue first for non-trivial changes
2. Run `npm run build && npm run lint` before pushing
3. Add a session log alongside any new command (so failures are debuggable)

## License

MIT — see [LICENSE](LICENSE).

## Acknowledgements

- Built on top of [Xiaomi MiMo](https://mimo.xiaomi.com) — Xiaomi's open-source LLM family
- Inspired by [Aider](https://aider.chat), [Claude Code](https://docs.claude.com/claude-code), [Codex CLI](https://github.com/openai/codex), and the broader terminal-AI movement
- Submitted as a candidate project for the [Xiaomi MiMo Orbit 100T Token Creator Programme](https://100t.xiaomimimo.com)
