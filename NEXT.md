# Next

Updated: 2026-12-18

## Where it stands

A tutorial and live demo of a Design System MCP server, answering at designsystem-mcp-demo.vercel.app/demo, and the code of a second deployment, the Vercel project `aroughidea-design-system-mcp`, that gives AI assistants A Rough Idea's design system from its published files. On 2026-12-18 TJ chose Design System Studio (`tj60647/designsystem-studio`, which began as a copy of this repository) to replace it; new work happens there. This repository stays as it is, and running, until the studio can serve A Rough Idea's design system.

## Next step

Fix the build, the one change this repository still needs to keep the live server working. Every Vercel build since 22 November has failed: `package.json` asks for Node `>=20.0.0`, so Vercel builds on Node 26, and installing `better-sqlite3` 12.8.0 (Node 20 to 25 only) stalls until the build is stopped about 46 minutes later. Both projects still serve their last good builds, from 3 November. Pin `"engines": { "node": "24.x" }` (the projects' own setting), push it on a branch, and confirm the preview builds of both projects, `designsystem-mcp-demo` and `aroughidea-design-system-mcp`, finish Ready. Everything else continues in `tj60647/designsystem-studio`, whose NEXT.md starts by bringing over this repository's two October changes (`d77dc7a`, `6de6976`).

## After that

- Once the studio serves A Rough Idea's design system: point the Vercel project `aroughidea-design-system-mcp` at the studio, update the design system's README (it names this repository as the MCP's server), and archive this repository.

## Blocked or waiting

- Archiving waits on the studio serving A Rough Idea's design system.

## Open questions

- None.
