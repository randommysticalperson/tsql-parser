/**
 * Tests for the safeRewrite utility:
 * - computeDiff produces correct removed/added/context/separator lines
 * - isInjectionSnippet correctly identifies the injection snippet
 * - DANGEROUS_SQL and SAFE_SQL are non-empty strings
 */

import { describe, it, expect } from "vitest";
import { computeDiff, isInjectionSnippet, DANGEROUS_SQL, SAFE_SQL, type DiffLine } from "../client/src/lib/safeRewrite";

// ---------------------------------------------------------------------------
// isInjectionSnippet
// ---------------------------------------------------------------------------
describe("isInjectionSnippet", () => {
  it("returns true for the injection snippet id", () => {
    expect(isInjectionSnippet("sql-injection-detection")).toBe(true);
  });

  it("returns false for other snippet ids", () => {
    expect(isInjectionSnippet("select-basic")).toBe(false);
    expect(isInjectionSnippet("execute-as-ownership")).toBe(false);
    expect(isInjectionSnippet("row-level-security")).toBe(false);
    expect(isInjectionSnippet("deny-revoke-audit")).toBe(false);
    expect(isInjectionSnippet("")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// DANGEROUS_SQL / SAFE_SQL sanity checks
// ---------------------------------------------------------------------------
describe("SQL constants", () => {
  it("DANGEROUS_SQL is a non-empty string", () => {
    expect(typeof DANGEROUS_SQL).toBe("string");
    expect(DANGEROUS_SQL.length).toBeGreaterThan(100);
  });

  it("SAFE_SQL is a non-empty string", () => {
    expect(typeof SAFE_SQL).toBe("string");
    expect(SAFE_SQL.length).toBeGreaterThan(100);
  });

  it("DANGEROUS_SQL contains EXEC(@sql) (unsafe pattern)", () => {
    expect(DANGEROUS_SQL).toContain("EXEC(@sql)");
  });

  it("SAFE_SQL contains sp_executesql (safe pattern)", () => {
    expect(SAFE_SQL).toContain("sp_executesql");
  });

  it("SAFE_SQL does not contain EXEC(@sql) (unsafe pattern removed)", () => {
    expect(SAFE_SQL).not.toContain("EXEC(@sql)");
  });
});

// ---------------------------------------------------------------------------
// computeDiff — basic behaviour
// ---------------------------------------------------------------------------
describe("computeDiff", () => {
  it("returns an array of DiffLine objects", () => {
    const lines = computeDiff("a\nb\nc", "a\nb\nc");
    expect(Array.isArray(lines)).toBe(true);
    lines.forEach((l) => {
      expect(["removed", "added", "context", "separator"]).toContain(l.type);
    });
  });

  it("produces only context lines for identical inputs", () => {
    const sql = "SELECT 1;\nSELECT 2;";
    const lines = computeDiff(sql, sql);
    const nonContext = lines.filter((l) => l.type !== "context" && l.type !== "separator");
    expect(nonContext).toHaveLength(0);
  });

  it("produces removed line when a line is deleted", () => {
    const original = "line1\nline2\nline3";
    const modified = "line1\nline3";
    const lines = computeDiff(original, modified);
    const removed = lines.filter((l) => l.type === "removed");
    expect(removed.length).toBeGreaterThanOrEqual(1);
    expect(removed.some((l) => l.text === "line2")).toBe(true);
  });

  it("produces added line when a line is inserted", () => {
    const original = "line1\nline3";
    const modified = "line1\nline2\nline3";
    const lines = computeDiff(original, modified);
    const added = lines.filter((l) => l.type === "added");
    expect(added.length).toBeGreaterThanOrEqual(1);
    expect(added.some((l) => l.text === "line2")).toBe(true);
  });

  it("produces both removed and added lines for a substitution", () => {
    const original = "SELECT * FROM foo;";
    const modified = "SELECT id FROM foo;";
    const lines = computeDiff(original, modified);
    expect(lines.some((l) => l.type === "removed")).toBe(true);
    expect(lines.some((l) => l.type === "added")).toBe(true);
  });

  it("inserts separator lines to collapse long unchanged regions", () => {
    // 20 identical lines followed by a change — separator should appear
    const shared = Array.from({ length: 20 }, (_, i) => `-- line ${i}`).join("\n");
    const original = shared + "\nOLD LINE";
    const modified = shared + "\nNEW LINE";
    const lines = computeDiff(original, modified);
    expect(lines.some((l) => l.type === "separator")).toBe(true);
  });

  it("does not produce separator for short inputs", () => {
    const original = "a\nb\nc\nOLD";
    const modified = "a\nb\nc\nNEW";
    const lines = computeDiff(original, modified);
    // Only 3 context lines before the change — no separator needed
    expect(lines.some((l) => l.type === "separator")).toBe(false);
  });

  it("handles empty strings gracefully", () => {
    expect(() => computeDiff("", "")).not.toThrow();
    expect(() => computeDiff("SELECT 1;", "")).not.toThrow();
    expect(() => computeDiff("", "SELECT 1;")).not.toThrow();
  });

  it("DANGEROUS_SQL vs SAFE_SQL diff contains both removed and added lines", () => {
    const lines = computeDiff(DANGEROUS_SQL, SAFE_SQL);
    expect(lines.some((l) => l.type === "removed")).toBe(true);
    expect(lines.some((l) => l.type === "added")).toBe(true);
  });

  it("context lines in the real diff preserve original text", () => {
    const lines = computeDiff(DANGEROUS_SQL, SAFE_SQL);
    const contextLines = lines.filter((l) => l.type === "context");
    // Every context line should appear verbatim in both originals
    contextLines.forEach((l) => {
      const inDangerous = DANGEROUS_SQL.includes(l.text.trimEnd());
      const inSafe = SAFE_SQL.includes(l.text.trimEnd());
      expect(inDangerous || l.text.trim() === "").toBe(true);
      expect(inSafe || l.text.trim() === "").toBe(true);
    });
  });
});
