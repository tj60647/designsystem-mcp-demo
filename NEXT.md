# Next

Updated: 2027-01-01

## Where it stands

A tutorial and live demo of a Design System MCP server, answering at designsystem-mcp-demo.vercel.app/demo, and the code of a second deployment, the Vercel project `aroughidea-design-system-mcp`, that gives AI assistants A Rough Idea's design system from its published files. On 2026-12-18 TJ chose Design System Studio (`tj60647/designsystem-studio`, which began as a copy of this repository) to replace it; new work happens there. This repository stays as it is, and running, until the studio can serve A Rough Idea's design system.

## Next step

Merge the pull request `fix/pin-node-24`, then confirm the production builds of both projects, `designsystem-mcp-demo` and `aroughidea-design-system-mcp`, finish Ready. It pins `"engines": { "node": "24.x" }`. Until then every Vercel build since 22 November failed: `>=20.0.0` made Vercel build on Node 26, where installing `better-sqlite3` 12.8.0 (Node 20 to 25 only, a dev dependency through promptfoo) stalled until the build was stopped at 46 minutes, and both projects kept serving their last good builds, from 3 November. On 2026-12-20 the branch's preview builds of both projects finished Ready in about 43 seconds, answered `/health`, listed 28 MCP tools, and `aroughidea-design-system-mcp` returned A Rough Idea's components. Everything else continues in `tj60647/designsystem-studio`, whose NEXT.md starts by bringing over this repository's two October changes (`d77dc7a`, `6de6976`).

## After that

- Before the switch, bring over to the studio what this repository gained since it was copied: the editorial tools (31 December) and, from 1 January, the instructions sent on connecting, the `content` section of `get_style_guide`, search over the written guides (`src/search.ts`), the read-only label on every tool, the `review-draft` prompt, and the guard that refuses every spelling of the routes that load data.
- `tests/api.test.ts` has four tests that expect answers in an older shape: `get_tokens`, `check_contrast` (two), and `get_changelog`. They failed before 1 January too, hidden by a header the file left out.
- `tests/buttons.spec.ts` has eight or more tests, for View Schema, Load JSON and Reset, that click buttons the demo page no longer shows, so the browser run stalls there.
- Once the studio serves A Rough Idea's design system: point the Vercel project `aroughidea-design-system-mcp` at the studio, update the design system's README (it names this repository as the MCP's server), and archive this repository.

## Blocked or waiting

- Archiving waits on the studio serving A Rough Idea's design system.

## Open questions

- None.
