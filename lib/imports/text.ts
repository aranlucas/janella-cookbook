import { textContent } from "domutils";
import { parse, parseFragment } from "parse5";
import { adapter } from "parse5-htmlparser2-tree-adapter";

export function parsePage(html: string) {
  return parse(html, { treeAdapter: adapter });
}

const ENTITY = /&(?:#\d+|#x[\da-f]+|[a-z]+);/i;

/**
 * Turn scraped text into plain text: strip tags, decode entities (sites often
 * double-encode, e.g. `&amp;#39;`) and collapse whitespace.
 */
export function cleanText(value: string): string {
  let text = value;

  for (let pass = 0; pass < 2 && (text.includes("<") || ENTITY.test(text)); pass++) {
    text = textContent(parseFragment(text, { treeAdapter: adapter }));
  }

  return text.replaceAll(/\s+/g, " ").trim();
}
