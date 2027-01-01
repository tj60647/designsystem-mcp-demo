/**
 * The search tool, shared by the MCP server (mcp-server.ts) and the demo's chat agent
 * (toolRunner.ts) so the two can never answer differently.
 *
 * It covers tokens, components, icons, and the written guides a design system publishes in its
 * style guide. Words are matched whole (or by their beginning, for less), each counts by how rare
 * it is, and a result that covers less than half of what was asked is left out: an empty answer
 * tells an assistant more than a wrong one.
 */
import { plainWordsOf, type FlatToken } from "./answers.js";

export interface SearchResult {
  type: "token" | "component" | "icon" | "guide";
  key: string;
  score: number;
  preview: string;
  /** For a guide: the tool call or the resource that returns it. */
  read?: string;
}

interface Searchable { type: SearchResult["type"]; key: string; name: string; body: string; preview: string; read?: string }

export interface SearchableStyleGuide {
  principles?: Array<{ name?: unknown; description?: unknown; implication?: unknown }>;
  guidelines?: Partial<Record<"accessibility" | "layout" | "content" | "motion", string>>;
  editorial?: { writing?: string; research?: string; examples?: Array<{ type: string; title: string; text: string }> };
}

export interface SearchableSystem {
  tokens: Record<string, FlatToken>;
  components: Record<string, { name: string; description: string; variants?: string[]; props?: Record<string, unknown>; constraints?: string[] }>;
  icons: Record<string, { name: string; category: string; description: string; keywords: string[] }>;
  styleGuide?: SearchableStyleGuide | null;
}

// "writing" and "write", "labels" and "labeled": compared without their endings.
const root = (w: string) => {
  const r = w.replace(/(ing|ed|es|s|e)$/, "").replace(/e$/, "");
  return r.length >= 3 && !w.endsWith("ss") ? r : w;
};

/** A text's words, both as written and by their roots. */
interface Words { written: string[]; roots: Set<string> }
const wordsIn = (text: string): Words => {
  const written = [...new Set(plainWordsOf(text))];
  return { written, roots: new Set(written.map(root)) };
};

const plain = (md: string) => md.replace(/```[\s\S]*?```/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*`>|#]/g, " ").replace(/\s+/g, " ").trim();
const cut = (text: string) => (text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text);

/**
 * One entry for each page (# heading) of a guide and one for each of its sections (## heading). Text
 * before the first heading, or in a guide with none, goes under the guide's own name.
 */
function guideEntries(markdown: unknown, read: string, guide: string): Searchable[] {
  if (typeof markdown !== "string") return [];
  const entries: Searchable[] = [];
  let page = "";
  let fenced = false;
  let current: { key: string; name: string; lines: string[]; headed?: boolean } = { key: guide, name: guide, lines: [] };
  const close = () => {
    const body = plain(current.lines.join("\n"));
    if (!current.headed && !body) return;
    entries.push({ type: "guide", key: current.key, name: current.name, body, preview: cut(body || current.name), read });
  };
  for (const line of markdown.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    const heading = fenced ? null : /^(##?) (.+)$/.exec(line);
    if (!heading) { current.lines.push(line); continue; }
    close();
    if (heading[1] === "#") page = heading[2];
    current = { key: heading[1] === "#" || !page ? heading[2] : `${page} › ${heading[2]}`, name: heading[2], lines: [], headed: true };
  }
  close();
  return entries;
}

function entriesOf({ tokens, components, icons, styleGuide }: SearchableSystem): Searchable[] {
  const guidelines = styleGuide?.guidelines ?? {};
  const editorial = styleGuide?.editorial ?? {};
  return [
    // The value comes first in the preview; the description says what the token is for.
    ...Object.entries(tokens).map(([key, t]): Searchable => ({ type: "token", key, name: key, body: t.description ?? "", preview: t.value })),
    ...Object.entries(components).map(([key, c]): Searchable => ({
      type: "component", key, name: `${key} ${c.name}`, preview: c.description,
      body: [c.description, ...(c.variants ?? []), ...Object.keys(c.props ?? {}), ...(c.constraints ?? [])].join(" "),
    })),
    ...Object.entries(icons).map(([key, i]): Searchable => ({
      type: "icon", key, name: [key, i.name, ...i.keywords].join(" "), body: `${i.category} ${i.description}`, preview: `${i.category} icon — ${i.description}`,
    })),
    ...(Array.isArray(styleGuide?.principles) ? styleGuide.principles : []).filter((p) => typeof p.name === "string").map((p): Searchable => ({
      type: "guide", key: `Principles › ${p.name}`, name: String(p.name), body: `${p.description ?? ""} ${p.implication ?? ""}`, preview: cut(String(p.description ?? p.name)), read: 'get_style_guide {"section":"principles"}',
    })),
    ...guideEntries(guidelines.content, 'get_style_guide {"section":"content"}', "Content"),
    ...guideEntries(guidelines.layout, "design-system://guidelines/layout", "Layout"),
    ...guideEntries(guidelines.accessibility, "design-system://guidelines/accessibility", "Accessibility"),
    ...guideEntries(guidelines.motion, "design-system://guidelines/motion", "Motion"),
    ...guideEntries(editorial.writing, "get_writing_style", "Writing style"),
    ...guideEntries(editorial.research, "get_research_guidelines", "Research guidelines"),
    ...(Array.isArray(editorial.examples) ? editorial.examples : []).map((e): Searchable => ({
      type: "guide", key: `Writing examples › ${e.title}`, name: e.title, body: `${e.type} writing example ${e.text}`, preview: cut(plain(e.text)), read: `get_writing_examples {"type":"${e.type}"}`,
    })),
  ];
}

// A result has to cover at least this much of the question, weighed by how rare each word is.
const ENOUGH = 0.5;

/** What best fits the query, best first; none when nothing fits well enough. */
export function searchSystem(system: SearchableSystem, query: string, limit = 10): SearchResult[] {
  const asked = [...new Map(plainWordsOf(query).map((w) => [root(w), w]))];
  if (!asked.length) return [];
  const entries = entriesOf(system).map((entry) => ({ entry, name: wordsIn(entry.name), all: wordsIn(`${entry.name} ${entry.body}`) }));
  const rarity = new Map(asked.map(([r]) => [r, Math.log(1 + entries.length / Math.max(1, entries.filter((e) => e.all.roots.has(r)).length))]));
  const total = [...rarity.values()].reduce((a, b) => a + b, 0);
  // 1 for the word itself, half for a longer word it begins as typed ("nav" in "navigation").
  const match = ({ written, roots }: Words, r: string, w: string) => (roots.has(r) ? 1 : w.length >= 3 && written.some((x) => x.startsWith(w)) ? 0.5 : 0);

  return entries
    .map(({ entry, name, all }) => {
      let covered = 0;
      let weight = 0;
      for (const [r, w] of asked) {
        const found = match(all, r, w) * rarity.get(r)!;
        covered += found;
        // A word in the name counts three times: the name says what the thing is.
        weight += found + 2 * match(name, r, w) * rarity.get(r)!;
      }
      const coverage = covered / total;
      const { type, key, preview, read } = entry;
      return { coverage, named: name.written.length, result: { type, key, score: Math.round(weight * coverage * 100) / 100, preview, ...(read ? { read } : {}) } };
    })
    .filter(({ coverage }) => coverage >= ENOUGH)
    // Of two that score the same, the one with the shorter name is more exactly what was asked for.
    .sort((a, b) => b.result.score - a.result.score || a.named - b.named || a.result.key.localeCompare(b.result.key))
    .slice(0, limit)
    .map(({ result }) => result);
}

/** The search tool's answer, as the JSON text both callers return. */
export function searchAnswer(system: SearchableSystem, query: string, limit?: number): { count: number; text: string } {
  const results = searchSystem(system, query, limit);
  return {
    count: results.length,
    text: JSON.stringify({
      query, results,
      ...(results.length ? {} : { message: "Nothing matched closely enough. Try fewer or different words, or browse with list_components, list_token_categories, or get_style_guide." }),
    }, null, 2),
  };
}
