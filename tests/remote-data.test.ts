/**
 * Remote data mode (DESIGN_SYSTEM_DATA_URL): the data store fetches the seven
 * data sets from a published design system, refreshes them after the TTL,
 * keeps the last good copy when a refresh fails, refuses to start with none,
 * and cannot be overwritten at runtime.
 *
 * Self-contained: serves its own data from a local HTTP server.
 *   node --import tsx/esm --test tests/remote-data.test.ts
 */
import { after, before, describe, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const TYPES = ["tokens", "components", "themes", "icons", "changelog", "deprecations", "style-guide"];
let served: Record<string, unknown> = {};
let failing = false;
let hits = 0;
let server: Server;
let base = "";

before(async () => {
  server = createServer((req, res) => {
    hits += 1;
    const name = (req.url ?? "").replace(/^\/ds\//, "").replace(/\.json$/, "");
    if (failing || !(name in served)) { res.writeHead(failing ? 500 : 404).end(); return; }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(served[name]));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ds`;
  served = Object.fromEntries(TYPES.map((t) => [t, t === "changelog" || t === "deprecations" ? [] : {}]));
  served.tokens = { color: { text: { $value: "#141716", $type: "color", $description: "Use var(--ds-text)." } } };
});

after(() => { server.close(); });

/** The server on a port of its own, reading from the address above with no delay. */
async function serve(t: TestContext) {
  process.env.DESIGN_SYSTEM_DATA_URL = base;
  process.env.DESIGN_SYSTEM_DATA_TTL_SECONDS = "0";
  process.env.VERCEL = "1";
  const { default: app } = await import("../src/index.ts");
  const http = createServer(app);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  const clients: Client[] = [];
  t.after(async () => { for (const client of clients) await client.close(); http.close(); });
  return {
    origin,
    async connect() {
      const client = new Client({ name: "editorial-test", version: "1" });
      clients.push(client);
      await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", origin)));
      return client;
    },
  };
}

describe("remote data mode", () => {
  test("loads every data set from the address, and refuses to be overwritten", async () => {
    process.env.DESIGN_SYSTEM_DATA_URL = `${base}/`;
    process.env.DESIGN_SYSTEM_DATA_TTL_SECONDS = "0";
    const store = await import("../src/dataStore.ts?first");
    assert.equal(store.isReadOnly(), true);
    assert.equal(store.getData("tokens"), null, "nothing is served before the first fetch");
    await store.ensureFresh();
    assert.deepEqual(store.getData("tokens"), served.tokens);
    assert.deepEqual(store.getData("changelog"), []);
    assert.throws(() => store.setData("tokens", {}), /read-only/);
    assert.throws(() => store.resetData(), /read-only/);
    assert.equal(store.dataSource().mode, "remote");
  });

  test("a change to the published data arrives on the next refresh", async () => {
    const store = await import("../src/dataStore.ts?first");
    served.tokens = { color: { text: { $value: "#000000", $type: "color" } } };
    await store.ensureFresh();
    assert.equal((store.getData("tokens") as any).color.text.$value, "#000000");
  });

  test("a failed refresh keeps the last good copy", async () => {
    const store = await import("../src/dataStore.ts?first");
    failing = true;
    await store.ensureFresh();
    assert.equal((store.getData("tokens") as any).color.text.$value, "#000000");
    assert.match(String(store.dataSource().lastError), /HTTP 500/);
    failing = false;
  });

  test("within the TTL, no new request is made", async () => {
    process.env.DESIGN_SYSTEM_DATA_TTL_SECONDS = "60";
    const store = await import("../src/dataStore.ts?first");
    await store.ensureFresh();
    const before = hits;
    await store.ensureFresh();
    assert.equal(hits, before);
  });

  test("with no good copy, it throws rather than serve the bundled sample", async () => {
    failing = true;
    const store = await import("../src/dataStore.ts?second");
    await assert.rejects(store.ensureFresh(), /unavailable/);
    assert.equal(store.getData("tokens"), null);
    failing = false;
  });

  test("the MCP endpoint serves independent editorial tools from the published style guide", async (t) => {
    const { origin, connect } = await serve(t);
    const client = await connect();

    assert.equal(client.getInstructions(), undefined, "a style guide with no instructions sends none");
    const { tools } = await client.listTools();
    for (const tool of tools) assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} should say that it only reads`);
    const health = await (await fetch(`${origin}/health`)).json();
    assert.equal(health.primitives.tools, tools.length);
    for (const name of ["get_writing_style", "get_research_guidelines", "get_writing_examples"]) {
      assert.ok(health.availableTools.includes(name));
      const missing = await client.callTool({ name, arguments: {} });
      assert.equal(missing.isError, true);
      assert.match(missing.content[0].text, /no published/);
    }

    const { prompts } = await client.listPrompts();
    assert.equal(health.primitives.prompts, prompts.length);
    assert.deepEqual([...health.availablePrompts].sort(), prompts.map(prompt => prompt.name).sort());

    const editorial = {
      precedence: "For essays, the voice guide decides.",
      writing: "# Voice\n\nApproved wording.",
      punctuation: "Use the Oxford comma.",
      research: "# Research\n\nCheck the evidence.",
      examples: [
        { type: "practical", title: "Advice", text: "First example." },
        { type: "project", title: "One", text: "Second example." },
        { type: "project", title: "Two", text: "Third example." },
        { type: "explanation", title: "An idea", text: "Fourth example." },
      ],
    };
    served["style-guide"] = { editorial };
    const voice = await client.callTool({ name: "get_writing_style" });
    assert.deepEqual(voice.content, [
      { type: "text", text: editorial.writing },
      { type: "text", text: `## Which guide to follow\n\n${editorial.precedence} The site's rules are in get_style_guide, section "content".` },
      { type: "text", text: "## House punctuation\n\n" + editorial.punctuation },
    ]);
    const research = await client.callTool({ name: "get_research_guidelines" });
    assert.deepEqual(research.content, [{ type: "text", text: editorial.research }]);

    const examples = (type?: string) => client.callTool({ name: "get_writing_examples", arguments: type ? { type } : {} });
    assert.deepEqual((await examples()).content, (await examples("all")).content);
    for (const type of ["all", "project", "explanation", "practical"]) {
      const expected = editorial.examples.filter(item => type === "all" || item.type === type);
      const text = expected.map(item => `## ${item.title}\n\n${item.text}`).join("\n\n");
      assert.deepEqual((await examples(type)).content, [
        { type: "text", text },
        { type: "text", text: "## House punctuation for new writing\n\n" + editorial.punctuation },
      ]);
    }
    // A kind of example the server has never heard of is offered as soon as it is published.
    assert.equal((await examples("position")).isError, true);
    served["style-guide"] = { editorial: { ...editorial, examples: [...editorial.examples, { type: "position", title: "A claim", text: "Fifth example." }] } };
    assert.match((await examples("position")).content[0].text, /Fifth example/);
    assert.equal((await examples("invalid")).isError, true);
    served["style-guide"] = { editorial: { examples: [] } };
    assert.equal((await examples()).isError, true);
  });

  test("the writing rules, the instructions, and the review prompt come from the published style guide", async (t) => {
    const { origin, connect } = await serve(t);
    served["style-guide"] = { principles: [], instructions: "Start with the research guide.", guidelines: { content: "# Voice and spelling\n\nUS English." } };
    const client = await connect();
    assert.equal(client.getInstructions(), "Start with the research guide.");

    const content = await client.callTool({ name: "get_style_guide", arguments: { section: "content" } });
    assert.deepEqual(content.content, [{ type: "text", text: "# Voice and spelling\n\nUS English." }]);
    const { tools } = await client.listTools();
    assert.match(tools.find(tool => tool.name === "get_style_guide")!.description!, /writing rules/);

    const text = async (args: Record<string, string>) => {
      const { messages } = await client.getPrompt({ name: "design-system/review-draft", arguments: args });
      return (messages[0].content as { text: string }).text;
    };
    const review = await text({ draft: "The model was faster.", kind: "position paper" });
    const passes = ["1. Evidence", "2. Argument", "3. Voice", "The model was faster."].map(s => review.indexOf(s));
    assert.ok(passes.every((at, i) => at > (passes[i - 1] ?? -1)), "evidence, then argument, then voice, then the draft");
    assert.match(review, /No sources were supplied/);
    for (const [, name] of review.matchAll(/\bcall (get_\w+)/gi)) assert.ok(tools.some(tool => tool.name === name), `${name} is a tool`);
    assert.match(await text({ draft: "x", sources: "The notes." }), /Sources:\n\nThe notes\./);

    const health = await (await fetch(`${origin}/health`)).json();
    assert.match(health.access, /^Read-only/);
    assert.ok(!Object.keys(health.additionalEndpoints).some(route => /POST \/api\/(data|chat)/.test(route)), "the front page offers no route it refuses");
  });

  test("every spelling of a route that loads data is refused", async (t) => {
    const { origin } = await serve(t);
    for (const path of ["/api/data", "/api/data/", "/API/data", "/api/data/reset", "/api/data/reset/", "/api/generate-from-website", "/api/generate-from-website/"]) {
      // A body that would change nothing if it got through.
      const res = await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "none" }) });
      assert.equal(res.status, 403, path);
    }
    assert.equal((await fetch(`${origin}/api/data/tokens`)).status, 200);
  });
});
