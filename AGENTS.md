# Kofra Admin

Kofra Admin is the owner's private operations dashboard for Kofra: live operations, alerts, storage, cost, drills and the admin audit log. It is one SvelteKit app (`apps/admin`) that runs as its own Cloudflare Worker behind Cloudflare Access, with all data read on the server.

## What makes Kofra Admin special?

The dashboard is how the owner sees whether Kofra is healthy, what it costs, and whether capacity stays ahead of demand. Here's what we can never compromise on, in order.

### 1. Only the owner gets in

Access guards every route and the Worker checks it again. No page, route or error leaks data to anyone else.

### 2. The numbers are true

A value is either fresh, marked stale, or shown as `–`. Never show a guess, a stale value as fresh, or a default as if it were measured.

### 3. Problems are obvious

Alerts, cost and capacity are readable at a glance. When capacity runs short of demand or cost runs ahead of plan, the dashboard says so first.

### 4. Cheap and light

It reads what Kofra already measures and adds no new paid service.

## A note from Ricky

I like ambitious ideas, simple systems, and software that feels obvious. Do not preserve complexity just because it already exists. Do not introduce machinery because it looks architecturally impressive. Understand the real constraint, then fight for the smallest model that makes the correct behavior unsurprising.

Channel both "measure twice, cut once" and "yagni". Fight scope creep. Try to honor the dev's intent in both a minimal and realistic fashion.

The rest of this document is meant to help you navigate the codebase and make changes effectively. Think of these instructions less as "hard rules", more as "good defaults". The developer's preferences should be able to override anything here.

Of note: Most Kofra Admin changes come from AI agents running in T3 Code on a shared machine that also runs other projects' dev servers and agents. Be careful with processes, ports and data that are not yours. When you find a problem, fix its cause instead of working around it, and write code the next agent can read and change safely.

## Terminology

The person using the dashboard is the owner; people changing the code are developers.

- Domain terms (data source, refresh class, acknowledgement, audit row): [00_glossary.md](docs/internals/00_glossary.md).

## The ways to hurt yourself

1. **Killing by pattern.** Never `pkill -f`, `pgrep | kill`, or `kill` a PID you found by matching a name, path, or worktree string. Your own agent process has this worktree's path in its argv, and this machine runs several other dev servers at once. Kill only a PID you captured at spawn, or the owner of your port from `ss -H -ltnp` after confirming `/proc/<pid>/cwd` is your worktree.
1. **Weakening the Access check.** The Worker verifies Access's token on every request, and `DEV_AUTH=local` works only for loopback hosts. Never widen either, and never add a route ahead of the gate.
1. **Committing production configuration.** The host, Access settings, bindings and secrets live outside this repository. Never commit them, `.env`, or `.dev.vars` files.

## Hit every surface

The most common defect in this repo is a change that works on the path you tested and is missing everywhere else. Before calling user-facing work done, walk this list and say which entries applied:

- **Data shapes.** A field read from Kofra goes in `apps/admin/src/lib/server/contract.ts` and its fixture, and live and mock data both pass through the same parser.
- **Audit log.** Every owner action writes an audit row (time, Access email, action, target, result, request id).
- **Both modes.** The change works with live data and with mock data in `vp run --filter @kofra/admin preview`.
- **Docs.** Check whether the change makes existing guidance inaccurate. Follow [Documentation](#documentation).

## Dev servers and test data

See [00_development.md](docs/operations/00_development.md) for setup, ports, and data sources. Agent-specific rules:

- **Data:** develop on `DATA_SOURCE=mock`; it needs no secrets and goes through the same parsers as live data.
- **Process lifecycle:** Start dev servers, and builds from your own shell so they exit with your session—never detach with `systemd-run`, `nohup`, `setsid`, or `tmux` unless asked. Stop background tasks with your harness's own stop.
- **e2e ports:** the e2e suite binds 4175, 4176, 9331 and 9332; do not run another server on them while it runs.
- **Extra checkouts:** Put `git worktree add` next to this worktree, not in `/tmp`, and remove it when done.

## Verifying

- Before you push, run `vp run check:changed`. **Do not run repo-wide checks** (`vp check`, `vp run -r test`, `vp run -r typecheck`) unless asked—CI owns the full suite.
- Iterate with `vp test run <files>` (add `-t "<name>"` for large files) and `vp run typecheck`.
- Proof of a fix is not automatically a permanent test: commit a new test only when it clears the keep bar in [15_testing.md](docs/internals/15_testing.md) (zero new tests is valid, and almost never add a new standalone test file for a single bug fix). Follow [15_testing.md](docs/internals/15_testing.md).
- Give user-visible user-facing changes one integrated pass in a real client: `test-app` (primary agent only; subagents do not launch dev servers). Inspect the rendered result and walk the flow as a user using the feature—checking layout, visual hierarchy, and ergonomics—and fix anything rough until you are satisfied before handing back. Report the pages you walked, at which widths, and anything stale, missing or wrong.

## Pull requests

- Never make a PR unless the developer explicitly asks you to do so.
- Conventional commit titles, plain language: `feat(admin): add alerts page`.
- Body: the problem in a sentence or two, then how you fixed it. In Verification, list your proof (including ephemeral repro output or captures); `Tests kept: none` is normal when a fix does not clear the keep bar. End with the model and harness that did the work.
- UI changes need before/after images; motion or timing needs a short video. Upload PR evidence to GitHub—never commit PR-only screenshots or assets.
- One request is one PR. Split only when asked. Outside contributions follow [CONTRIBUTING.md](CONTRIBUTING.md#one-problem).
- When babysitting: watch the PR with your forge tooling and end your turn. Do not poll or sleep. Verify each bot finding against the source, fix real ones, dismiss false positives with a written reason. Stay quiet when nothing is new; stop when bots are green on the latest commit.

## Documentation

Most code changes do not need an internal documentation change. Agents can read the code.

- `docs/internals/` is for architectural decisions and their reasons, constraints that span components, and implementation traps that are hard to discover from the source. Before adding a paragraph, ask what a maintainer would get wrong without it. If reading the relevant code answers the question, leave it out.
- Do not document every feature, enumerate fields, methods, constants, timeouts, or migration numbers, narrate control flow, maintain file catalogs, or append PR summaries. Anything that can drift will drift; types, tests, and code already record the implementation. The glossary defines shared vocabulary; it is not a feature index.
- Use an internal doc when the reasoning crosses boundaries or needs context the code cannot carry well. Link to the relevant source instead of copying it.
- When a documented decision or constraint changes, rewrite or remove the affected text. Do not append another account of the new behavior. A new internal page needs a distinct, durable reason to exist.
- `docs/user/` helps users accomplish tasks in the shipped product's voice, without implementation details or contributor tooling. Focus on what a feature does, how to start, and anything unintuitive—not descriptions of buttons, layouts, or UI tweaks.
- `docs/operations/` holds maintainer setup, release, and debugging runbooks. Keep end-user server instructions in `docs/user/`.

## Plans and work artifacts

- Do not commit implementation plans, research notes, or agent scratch files (keep temporary material outside the worktree).
- Track active maintainer work in its GitHub issue or project item; external proposals belong in Ideas discussions. A merged PR is the implementation record.

## Where code lives

- `apps/admin`: the admin app. Read `src/hooks.server.ts` (the request gate and headers) and `src/lib/server/` (Access check, data sources, contract parsers) first.
- `apps/admin/e2e`: Playwright tests against the built Worker.
- `oxlint-plugin-kofra`: the repo's own lint rules.
- `scripts`: repository tooling (`check:changed`, dev runner, worktree setup).
- `docs`: user guide, internals and runbooks.

### Internal docs by area

Read the matching doc before changing code in that area; code review enforces them.

| Area         | Read first                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Architecture | [00_glossary.md](docs/internals/00_glossary.md), [01_architecture.md](docs/internals/01_architecture.md) |
| Testing      | [15_testing.md](docs/internals/15_testing.md)                                                            |

## Taste

- Complexity belongs on the server. Pages render what the server read and derived; the browser never holds a token or talks to another origin.
- Inferred types over annotations. `any` is the enemy.
- Use the pstack Comment Sicko exceptions. Make internal constraints clear in the code. Keep legal notices, public API contracts, necessary external constraints, permitted directives and issue or RFC links for constraints the code cannot express. The `kofra/no-low-value-comments` lint rule limits comments to four content lines. It exempts license notices and recognized directives.
- Dense and plain: tables, meters and SVG charts in the colours from `app.css`. No decorative motion, no new chart or UI library.
- Security matters, but do not over-index on dev-mode or maintainer-only features. Read [SECURITY.md](SECURITY.md) before auditing or triaging reports.
- If a rule here fights the task in front of you, say so loudly and get a human sign-off before breaking it.
