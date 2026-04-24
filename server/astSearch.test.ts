/**
 * Tests for the AST search utility (client/src/lib/astSearch.ts).
 *
 * The module is pure TypeScript with no browser dependencies, so it runs
 * cleanly in the Node Vitest environment.
 */
import { describe, it, expect } from "vitest";
import {
  searchAst,
  highlightMatch,
  type AstNode,
  type HighlightSegment,
} from "../client/src/lib/astSearch";

// ─── Fixtures ─────────────────────────────────────────────────────────────────

/** Minimal AstNode factory */
function node(
  nodeType: string,
  children?: AstNode[],
  opts?: Partial<AstNode>
): AstNode {
  return {
    nodeType,
    startLine: 1,
    startColumn: 1,
    startOffset: 0,
    fragmentLength: 0,
    properties: {},
    children: children ?? null,
    ...opts,
  };
}

/**
 * Simple tree:
 *
 *   TSqlScript (root)
 *   └─ TSqlBatch
 *      ├─ SelectStatement
 *      │  └─ QuerySpecification
 *      │     └─ SelectScalarExpression
 *      └─ InsertStatement
 */
function makeTree(): AstNode {
  return node("TSqlScript", [
    node("TSqlBatch", [
      node("SelectStatement", [
        node("QuerySpecification", [
          node("SelectScalarExpression"),
        ]),
      ]),
      node("InsertStatement"),
    ]),
  ]);
}

// ─── searchAst ────────────────────────────────────────────────────────────────

describe("searchAst", () => {
  it("returns empty result for null ast", () => {
    const r = searchAst(null, "Select");
    expect(r.matchCount).toBe(0);
    expect(r.matchIds.size).toBe(0);
    expect(r.ancestorIds.size).toBe(0);
  });

  it("returns empty result for empty query", () => {
    const r = searchAst(makeTree(), "");
    expect(r.matchCount).toBe(0);
    expect(r.matchIds.size).toBe(0);
  });

  it("returns empty result for whitespace-only query", () => {
    const r = searchAst(makeTree(), "   ");
    expect(r.matchCount).toBe(0);
  });

  it("finds a single exact match", () => {
    const r = searchAst(makeTree(), "InsertStatement");
    expect(r.matchCount).toBe(1);
    expect(r.matchIds.size).toBe(1);
  });

  it("match is case-insensitive", () => {
    const r = searchAst(makeTree(), "insertstatement");
    expect(r.matchCount).toBe(1);
  });

  it("finds multiple matches for a shared substring", () => {
    // "Statement" matches SelectStatement and InsertStatement
    const r = searchAst(makeTree(), "Statement");
    expect(r.matchCount).toBe(2);
    expect(r.matchIds.size).toBe(2);
  });

  it("marks ancestors of matches but not the matches themselves as ancestors", () => {
    // Searching "SelectStatement" → match is "0-0-0", ancestors should be
    // "0" (TSqlScript) and "0-0" (TSqlBatch)
    const r = searchAst(makeTree(), "SelectStatement");
    expect(r.matchIds.has("0-0-0")).toBe(true);
    expect(r.ancestorIds.has("0")).toBe(true);
    expect(r.ancestorIds.has("0-0")).toBe(true);
    // The match itself should NOT also be in ancestorIds
    expect(r.ancestorIds.has("0-0-0")).toBe(false);
  });

  it("marks all ancestors up to root for a deeply nested match", () => {
    // "SelectScalarExpression" is at depth 4: 0-0-0-0-0
    const r = searchAst(makeTree(), "SelectScalarExpression");
    expect(r.matchIds.has("0-0-0-0-0")).toBe(true);
    // All ancestors should be present
    ["0", "0-0", "0-0-0", "0-0-0-0"].forEach((id) => {
      expect(r.ancestorIds.has(id)).toBe(true);
    });
  });

  it("root node itself can be a match", () => {
    const r = searchAst(makeTree(), "TSqlScript");
    expect(r.matchIds.has("0")).toBe(true);
    expect(r.matchCount).toBe(1);
  });

  it("returns no ancestors when root is the only match and has no matching descendants", () => {
    const r = searchAst(node("TSqlScript"), "TSqlScript");
    expect(r.matchIds.has("0")).toBe(true);
    expect(r.ancestorIds.size).toBe(0);
  });

  it("handles a tree with no children (leaf node)", () => {
    const leaf = node("SelectScalarExpression");
    const r = searchAst(leaf, "Scalar");
    expect(r.matchCount).toBe(1);
    expect(r.matchIds.has("0")).toBe(true);
    expect(r.ancestorIds.size).toBe(0);
  });

  it("handles null children gracefully", () => {
    const tree = node("TSqlScript", undefined); // children = null
    expect(() => searchAst(tree, "TSqlScript")).not.toThrow();
  });

  it("returns zero matches for a query that matches nothing", () => {
    const r = searchAst(makeTree(), "NonExistentNodeXYZ");
    expect(r.matchCount).toBe(0);
    expect(r.matchIds.size).toBe(0);
    expect(r.ancestorIds.size).toBe(0);
  });

  it("counts multiple siblings that both match", () => {
    const tree = node("Root", [
      node("SelectStatement"),
      node("SelectStatement"),
      node("SelectStatement"),
    ]);
    const r = searchAst(tree, "SelectStatement");
    expect(r.matchCount).toBe(3);
    expect(r.matchIds.size).toBe(3);
    expect(r.ancestorIds.has("0")).toBe(true);
  });
});

// ─── highlightMatch ───────────────────────────────────────────────────────────

describe("highlightMatch", () => {
  it("returns the original text as a single string when query is empty", () => {
    const segs = highlightMatch("SelectStatement", "");
    expect(segs).toEqual(["SelectStatement"]);
  });

  it("returns the original text when there is no match", () => {
    const segs = highlightMatch("SelectStatement", "Insert");
    expect(segs).toEqual(["SelectStatement"]);
  });

  it("returns a single match segment when the whole text matches", () => {
    const segs = highlightMatch("Select", "Select");
    expect(segs).toEqual([{ match: "Select" }]);
  });

  it("splits into prefix + match + suffix", () => {
    const segs = highlightMatch("SelectStatement", "Statement");
    expect(segs).toEqual(["Select", { match: "Statement" }]);
  });

  it("splits into match + suffix when match is at the start", () => {
    const segs = highlightMatch("SelectStatement", "Select");
    expect(segs).toEqual([{ match: "Select" }, "Statement"]);
  });

  it("splits into prefix + match + suffix for a mid-string match", () => {
    const segs = highlightMatch("QuerySpecification", "Spec");
    expect(segs).toEqual(["Query", { match: "Spec" }, "ification"]);
  });

  it("is case-insensitive in matching but preserves original casing in output", () => {
    const segs = highlightMatch("SelectStatement", "select");
    // The match segment should contain the original-cased text
    expect(segs[0]).toEqual({ match: "Select" });
    expect(segs[1]).toBe("Statement");
  });

  it("only highlights the first occurrence", () => {
    // "aa" in "aaa" — only first occurrence highlighted
    const segs = highlightMatch("aaa", "aa");
    expect(segs).toEqual([{ match: "aa" }, "a"]);
  });
});
