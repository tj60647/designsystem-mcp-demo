# Next

Updated: 2027-01-01

## Where it stands

A tutorial and live demo of a Design System MCP server, answering at designsystem-mcp-demo.vercel.app/demo, and the code of a second deployment, the Vercel project `aroughidea-design-system-mcp`, that gives AI assistants A Rough Idea's design system from its published files. On 2026-12-18 TJ chose Design System Studio (`tj60647/designsystem-studio`, which began as a copy of this repository) to replace it; new work happens there. This repository keeps running until the studio can serve A Rough Idea's design system, and takes only what the live server needs before then, as on 31 December and 1 January (#64, #65).

Both production builds finish Ready again since Node 24 was pinned (#63, 1 January). Without the pin Vercel builds on Node 26, where `better-sqlite3` 12.8.0, a dev dependency through promptfoo, stalls the install.

## Next step

In `tj60647/designsystem-studio`, bring over what this repository gained since it was copied, so that the studio can take its place:

- the two October changes (`d77dc7a`, `6de6976`), which the studio's own NEXT.md starts with;
- the editorial tools (31 December, #64);
- from 1 January (#65): the instructions sent on connecting, the `content` section of `get_style_guide`, search over the written guides (`src/search.ts`), the read-only label on every tool, the `review-draft` prompt, and the guard that refuses every spelling of the routes that load data.

## After that

- `tests/api.test.ts` has four tests that expect answers in an older shape: `get_tokens`, `check_contrast` (two), and `get_changelog`. They failed before 1 January too, hidden by a header the file left out.
- `tests/buttons.spec.ts` has eight or more tests, for View Schema, Load JSON and Reset, that click buttons the demo page no longer shows, so the browser run stalls there.
- Once the studio serves A Rough Idea's design system: point the Vercel project `aroughidea-design-system-mcp` at the studio, update the design system's README (it names this repository as the MCP's server), and archive this repository.

## Blocked or waiting

- Archiving waits on the studio serving A Rough Idea's design system.

## Open questions

- None.
