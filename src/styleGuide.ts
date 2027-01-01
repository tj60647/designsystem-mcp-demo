/**
 * The get_style_guide tool, shared by the MCP server (mcp-server.ts) and the demo's chat agent
 * (toolRunner.ts) so the two can never answer differently.
 */

// The sample system's content guideline, for a design system that publishes none.
export const GUIDELINE_CONTENT = `# Content Guidelines

## Voice and Tone
- **Clear and direct**: Use plain language. Prefer active voice. Avoid jargon.
- **Helpful**: Lead with what the user can do, not what they cannot.
- **Concise**: Remove words that do not add meaning. Aim for scannable text.
- **Human**: Write as if talking to the user, not at them.

## Writing Conventions
- Use sentence case for UI labels (e.g. "Save changes", not "Save Changes").
- Use title case only for proper nouns and product names.
- End action labels with a verb ("Save", "Continue", "Delete file").
- For confirmations: state what will happen ("Delete this item? This cannot be undone.").
- For empty states: explain why empty and what to do ("No results. Try adjusting your filters.").
- For error messages: explain what went wrong and how to fix it.

## Terminology
- Use "sign in" / "sign out" (not "log in" / "log out").
- Use "email address" (not "email").
- Use "optional" for non-required fields.
- Use "loading" for async operations in progress.
- Avoid "click" - use "select" or "choose" for inclusivity with touch and keyboard.

## Microcopy
- Button labels: 1-3 words, imperative verb. ("Save", "Delete account", "Continue to payment")
- Placeholder text: Describe the expected format, not the field name. ("YYYY-MM-DD" not "Date")
- Tooltips: One sentence max. No punctuation unless multiple sentences.
`;

/** The sections get_style_guide returns by name. */
export const STYLE_GUIDE_SECTIONS = ["principles", "colorUsage", "typographyUsage", "compositionPatterns", "content", "all"] as const;

/** One section, or the whole guide, as JSON; "content" as the Markdown it was written in. */
export function styleGuideAnswer(styleGuide: Record<string, unknown>, section: string): string {
  if (section === "content") {
    return (styleGuide?.guidelines as { content?: string } | undefined)?.content ?? GUIDELINE_CONTENT;
  }
  return JSON.stringify(section === "all" ? styleGuide : { [section]: styleGuide[section] }, null, 2);
}
