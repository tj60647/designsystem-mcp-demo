/**
 * Design System MCP — Express HTTP Server
 * Author: Thomas J McLeish
 * License: MIT
 *
 * Bootstrap entry point.  Sets up Express, mounts route modules, and starts
 * the server.  All route logic lives in src/routes/:
 *
 *   routes/mcp.ts      — POST /mcp  (MCP JSON-RPC endpoint for AI clients)
 *   routes/data.ts     — /api/data*, /api/schema*, /api/validate
 *   routes/agent.ts    — /api/agent-info, /prompt-templates
 *   routes/generate.ts — /api/generate-from-website
 *   routes/chat.ts     — /api/chat  (OpenRouter agentic loop)
 *   routes/eval.ts     — /api/eval/metrics  (evaluation dashboard metrics)
 *
 * All agent constants (tool definitions, system prompts, SPECIALIST_CONFIGS)
 * live in src/agentConfig.ts and are imported by the relevant route files.
 */

import "dotenv/config";
import express from "express";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import mcpRouter      from "./routes/mcp.js";
import dataRouter     from "./routes/data.js";
import agentRouter    from "./routes/agent.js";
import generateRouter from "./routes/generate.js";
import chatRouter     from "./routes/chat.js";
import evalRouter     from "./routes/eval.js";
import { dataSource, ensureFresh, isReadOnly } from "./dataStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);

const app = express();
const editorialTools = isReadOnly()
  ? ["get_writing_style", "get_research_guidelines", "get_writing_examples"]
  : [];
const editorialPrompts = isReadOnly() ? ["design-system/review-draft"] : [];

// Parse incoming JSON bodies — required for MCP's JSON-RPC message format.
// Explicit 100 kb cap prevents oversized payloads from exhausting memory.
app.use(express.json({ limit: "100kb" }));

// Serve static files from public/ (demo UI, etc.)
app.use(express.static(join(__dirname, "../public")));

// Redirect /demo → /demo.html for convenience
app.get("/demo", (_req, res) => {
  res.redirect("/demo.html");
});

// ── Root redirect ─────────────────────────────────────────────────────────
// Send visitors straight to the demo UI. MCP clients and uptime monitors
// that need a JSON health check can use GET /health instead.
// ─────────────────────────────────────────────────────────────────────────
app.get("/", (_req, res) => {
  // A deployment that serves one design system (DESIGN_SYSTEM_DATA_URL) is an
  // MCP server, not the demo: send visitors to its health and description.
  res.redirect(isReadOnly() ? "/health" : "/demo");
});

// ── Eval Lab redirect ─────────────────────────────────────────────────────
app.get("/eval", (_req, res) => {
  res.redirect("/eval.html");
});

// ── Health check ──────────────────────────────────────────────────────────
// Lightweight JSON status endpoint for MCP clients, Heroku, Vercel, and
// uptime monitors that need to confirm the server is alive.
// ─────────────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    name: "Design System MCP",
    version: "0.3.0",
    status: "running",
    mcpEndpoint: "POST /mcp",
    description:
      "A queryable context layer that makes design systems machine-readable and usable by AI.",
    data: dataSource(),
    primitives: {
      tools: 28 + editorialTools.length,
      resources: "16 URIs",
      prompts: 10 + editorialPrompts.length,
      logging: "4 levels, 14 events",
      sampling: "5 use cases",
      elicitation: "6 scenarios",
    },
    availableTools: [
      // v0.1.0
      "list_token_categories", "get_tokens", "get_token",
      "list_components", "get_component", "get_component_tokens",
      "validate_color", "get_component_constraints", "validate_component_usage",
      "suggest_token", "diff_against_system", "search", "get_schema",
      // v0.2.0
      "list_themes", "get_theme",
      "list_icons", "get_icon", "search_icons",
      "check_contrast", "get_accessibility_guidance",
      "get_component_variants", "get_component_anatomy", "get_component_relationships",
      "get_layout_guidance", "get_spacing_scale",
      "get_changelog", "get_deprecations",
      "get_style_guide",
      ...editorialTools,
    ],
    availableResources: [
      "design-system://tokens",
      "design-system://tokens/{category}",
      "design-system://components",
      "design-system://components/{name}/spec",
      "design-system://components/{name}/examples",
      "design-system://themes",
      "design-system://themes/{name}",
      "design-system://icons",
      "design-system://guidelines/accessibility",
      "design-system://guidelines/layout",
      "design-system://guidelines/content",
      "design-system://guidelines/motion",
      "design-system://changelog",
      "design-system://changelog/latest",
      "design-system://deprecations",
      "design-system://style-guide",
    ],
    availablePrompts: [
      "design-system/build-component",
      "design-system/compose-layout",
      "design-system/implement-theme",
      "design-system/review-markup",
      "design-system/audit-page",
      "design-system/migrate-deprecated",
      "design-system/fix-violations",
      "design-system/explain-component",
      "design-system/compare-components",
      "design-system/token-rationale",
      ...editorialPrompts,
    ],
    // A read-only deployment names only what it answers, so nobody has to wonder whether the
    // routes that load data are open.
    access: isReadOnly()
      ? "Read-only, with no sign-in. The data changes only when the design system publishes its files, and every route that would load, replace, or reset it is refused."
      : "Open, with no sign-in. Loaded data is held in memory and shared by everyone using this server until it is reset or restarts.",
    additionalEndpoints: isReadOnly() ? {
      "GET /api/data/:type": "Read active data for a type (tokens, components, themes, icons, style-guide)",
      "GET /api/schema/:type": "Download the JSON Schema for a data type (tokens, components, themes, icons, style-guide, design-system)",
      "POST /api/validate": "Validate custom JSON against the schema for a data type without loading it",
    } : {
      "GET /demo": "Split-panel chatbot demo UI with Component Explorer",
      "POST /api/chat": "OpenRouter-backed agentic chat with MCP tool calling",
      "GET /prompt-templates": "DEPRECATED in v0.3.0 — use MCP Prompts primitive instead. Retained for backward compatibility.",
      "GET /api/data/:type": "Read active data for a type (tokens, components, themes, icons, style-guide) — used by Component Explorer",
      "POST /api/data": "Load custom JSON for a data type (tokens, components, themes, icons, style-guide, or design-system)",
      "POST /api/data/reset": "Reset all (or one) data type back to the bundled defaults",
      "GET /api/schema/:type": "Download the JSON Schema for a data type (tokens, components, themes, icons, style-guide, design-system)",
      "POST /api/validate": "Validate custom JSON against the schema for a data type without loading it",
    },
  });
});

// ── Remote design system data ─────────────────────────────────────────────
// With DESIGN_SYSTEM_DATA_URL set, every MCP and API request first makes sure
// the data is fresh (refetched once it is older than the TTL), and the routes
// that would replace the data are refused: the design system's own build is
// the only way to change it.
// ─────────────────────────────────────────────────────────────────────────
if (isReadOnly()) {
  // Registered as routes, so they match whatever the routes they stand in front of would: a
  // comparison of req.path let "/api/data/" and "/API/data" through. The data store still refused
  // them, but the website generator would have called a model first.
  app.post(["/api/data", "/api/data/reset", "/api/generate-from-website"], (_req, res) => {
    res.status(403).json({ error: "This design system is read-only: it is served from its own published files." });
  });
  app.use(["/mcp", "/api"], async (_req, res, next) => {
    try {
      await ensureFresh();
      next();
    } catch (err) {
      res.status(503).json({ error: err instanceof Error ? err.message : "Design system data unavailable." });
    }
  });
}

// ── Route mounts ──────────────────────────────────────────────────────────
app.use(mcpRouter);           // POST /mcp
app.use("/api", dataRouter);  // /api/data*, /api/schema*, /api/validate
app.use(agentRouter);         // /api/agent-info, /prompt-templates
app.use("/api", generateRouter); // /api/generate-from-website
app.use("/api", chatRouter);  // /api/chat
app.use("/api", evalRouter);  // /api/eval/metrics

// ── Server startup ────────────────────────────────────────────────────────
// On Heroku, the PORT environment variable is set automatically by the
// platform — you don't need to configure it.
//
// On Vercel, the express app is exported as the default export below and
// Vercel wraps it as a serverless function. Vercel sets VERCEL=1
// automatically, so listen() is skipped.
// ─────────────────────────────────────────────────────────────────────────
const isVercel = process.env.VERCEL === "1";

if (!isVercel) {
  const PORT = process.env.PORT ?? "3000";
  app.listen(Number(PORT), () => {
    console.log(`\nDesign System MCP server running on http://localhost:${PORT}`);
    console.log(`  Health check  : GET  /health`);
    console.log(`  MCP endpoint  : POST /mcp`);
    console.log(`  Version       : 0.3.0`);
    console.log(`  Tools         : ${28 + editorialTools.length}`);
    console.log(`  Resources     : 14 URIs + 4 templates`);
    console.log(`  Prompts       : ${10 + editorialPrompts.length}\n`);
  });
}

// Exported for Vercel's serverless runtime and for testing.
export default app;
