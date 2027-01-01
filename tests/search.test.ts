/**
 * The search tool, against a snapshot of A Rough Idea's v2 data (tests/fixtures/): a question about
 * writing finds the guide that answers it and says how to read it, a question about the interface
 * still finds its token, component, or icon, and a question nothing answers gets nothing.
 *
 *   node --import tsx/esm --test tests/search.test.ts
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { FlatToken } from "../src/answers.ts";
import { searchAnswer, searchSystem, type SearchableSystem } from "../src/search.ts";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, FlatToken> {
  const out: Record<string, FlatToken> = {};
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && "$value" in v) {
      const t = v as { $value: string; $type: string; $description?: string };
      out[path] = { value: t.$value, type: t.$type, ...(t.$description ? { description: t.$description } : {}) };
    } else if (v && typeof v === "object") Object.assign(out, flatten(v as Record<string, unknown>, path));
  }
  return out;
}

const system: SearchableSystem = {
  tokens: flatten(fixture("v2-tokens.json")),
  components: fixture("v2-components.json"),
  icons: { search: { name: "search", category: "action", description: "Find something.", keywords: ["find", "magnifier"] } },
  styleGuide: fixture("v2-style-guide.json"),
};
const first = (query: string) => searchSystem(system, query)[0];

describe("search", () => {
  const GUIDES: Array<[string, RegExp, RegExp]> = [
    ["Writing voice", /^Writing in the voice of Thomas J\. McLeish$/, /^get_writing_style$/],
    ["oxford comma", /Punctuation$/, /get_style_guide .*content/],
    ["slide headlines", /Slide headlines$/, /get_style_guide .*content/],
    ["sentence rhythm", /Sentence construction and rhythm$/, /^get_writing_style$/],
    ["working brief", /Prepare the working brief$/, /^get_research_guidelines$/],
    ["vertical farm", /^Writing examples › The Vertical Farm$/, /get_writing_examples .*project/],
    ["signing in", /^Signing in$/, /guidelines\/layout$/],
  ];
  for (const [query, key, read] of GUIDES) {
    test(`"${query}" finds the guide that answers it`, () => {
      const found = first(query);
      assert.equal(found?.type, "guide");
      assert.match(found.key, key);
      assert.match(found.read ?? "", read);
    });
  }

  const PARTS: Array<[string, string, string]> = [
    ["focus ring", "token", "color.focus"],
    ["button", "component", "button"],
    ["buttons", "component", "button"],
    ["magnifier", "icon", "search"],
  ];
  for (const [query, type, key] of PARTS) {
    test(`"${query}" still finds the ${type} ${key}`, () => {
      assert.deepEqual([first(query)?.type, first(query)?.key], [type, key]);
    });
  }

  for (const query of ["purple elephant", "pizza recipe", "kubernetes deploy button", "the and of"]) {
    test(`"${query}" finds nothing, and the answer says so`, () => {
      assert.deepEqual(searchSystem(system, query), []);
      assert.match(searchAnswer(system, query).text, /Nothing matched closely enough/);
    });
  }

  test("a step of a scale is told from the others", () => {
    for (const step of ["spacing.1", "spacing.4", "spacing.9"]) assert.equal(first(step)?.key, step);
  });

  test("a guide with no headings, and the text before a first heading, are searched", () => {
    const of = (research: string) => searchSystem({ ...system, styleGuide: { editorial: { research } } }, "original brief")[0];
    for (const text of ["Check every claim against the original brief.", "Check every claim against the original brief.\n\n## Later\n\nMore."]) {
      assert.deepEqual([of(text)?.key, of(text)?.read], ["Research guidelines", "get_research_guidelines"]);
    }
  });

  test("the limit holds, and a system with no guides is searched too", () => {
    assert.equal(searchSystem(system, "text", 3).length, 3);
    assert.equal(searchSystem({ ...system, styleGuide: null }, "button")[0].key, "button");
  });
});
