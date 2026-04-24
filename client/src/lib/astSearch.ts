/**
 * AST Search Utility
 *
 * Walks the AstNode tree produced by the parse endpoint (nodeType + children)
 * and finds all nodes whose `nodeType` contains the search query
 * (case-insensitive substring match).
 *
 * Node identity is tracked by a stable numeric path string built from the
 * traversal route (e.g. "0", "0-1", "0-1-2"), which matches the key scheme
 * used by AstTreeView.
 *
 * Returns:
 *  - `matchIds`    — Set of node path IDs that directly match the query
 *  - `ancestorIds` — Set of node path IDs that are ancestors of a match
 *                    (must stay expanded so matches are visible)
 *  - `matchCount`  — Total number of directly matching nodes
 */

export interface AstNode {
  nodeType: string;
  propertyName?: string | null;
  startLine: number;
  startColumn: number;
  startOffset: number;
  fragmentLength: number;
  isList?: boolean;
  properties: Record<string, string | null | undefined>;
  children?: AstNode[] | null;
}

export interface AstSearchResult {
  matchIds: Set<string>;
  ancestorIds: Set<string>;
  matchCount: number;
}

/**
 * Walk the AstNode tree recursively and collect matching node IDs.
 *
 * @param node    The current AstNode.
 * @param query   Lower-cased search string.
 * @param pathId  The stable path ID for this node (e.g. "0-3-1").
 * @param result  Accumulator mutated in place.
 * @returns       true if this node or any descendant matched.
 */
function walk(
  node: AstNode,
  query: string,
  pathId: string,
  result: AstSearchResult
): boolean {
  const isMatch = node.nodeType.toLowerCase().includes(query);

  if (isMatch) {
    result.matchIds.add(pathId);
    result.matchCount++;
  }

  let anyDescendantMatched = false;
  if (node.children && node.children.length > 0) {
    node.children.forEach((child, i) => {
      const childId = `${pathId}-${i}`;
      if (walk(child, query, childId, result)) {
        anyDescendantMatched = true;
      }
    });
  }

  // If any descendant matched, mark this node as an ancestor so the tree
  // keeps it expanded to reveal the match.
  if (anyDescendantMatched && !isMatch) {
    result.ancestorIds.add(pathId);
  }

  return isMatch || anyDescendantMatched;
}

/**
 * Search the AstNode tree for nodes whose nodeType contains `query`.
 *
 * @param ast   The root AstNode returned by the parse endpoint.
 * @param query The search string (case-insensitive).
 */
export function searchAst(ast: AstNode | null, query: string): AstSearchResult {
  const result: AstSearchResult = {
    matchIds: new Set(),
    ancestorIds: new Set(),
    matchCount: 0,
  };
  if (!ast || !query.trim()) return result;
  walk(ast, query.trim().toLowerCase(), "0", result);
  return result;
}

/**
 * Highlight the portion of `text` that matches `query` by splitting it into
 * segments.  Each segment is either a plain string or { match: string }.
 * The caller renders these as it sees fit (e.g. wrapping match in <mark>).
 */
export type HighlightSegment = string | { match: string };

export function highlightMatch(text: string, query: string): HighlightSegment[] {
  if (!query) return [text];
  const lower = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const idx = lower.indexOf(lowerQuery);
  if (idx === -1) return [text];

  const segments: HighlightSegment[] = [];
  if (idx > 0) segments.push(text.slice(0, idx));
  segments.push({ match: text.slice(idx, idx + query.length) });
  if (idx + query.length < text.length) segments.push(text.slice(idx + query.length));
  return segments;
}
