/**
 * Tests for the permalink encode/decode utility.
 *
 * Imports the actual client/src/lib/permalink.ts module so we exercise the
 * real implementation, not a copy. The module uses browser globals
 * (TextEncoder, TextDecoder, btoa, atob, window) — Vitest's default Node
 * environment provides TextEncoder/TextDecoder natively (Node 18+), and we
 * polyfill window/location/history below for the URL-helper functions.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  encodePermalink,
  decodePermalink,
  buildShareUrl,
  writePermalinkToUrl,
  readPermalinkFromUrl,
  type PermalinkState,
} from "../client/src/lib/permalink";

// ── Minimal browser-global polyfills for Node test environment ────────────────

let savedWindow: typeof globalThis.window | undefined;

beforeAll(() => {
  // Preserve whatever was there (likely undefined in Node)
  savedWindow = (globalThis as any).window;

  // Provide a minimal window.location + window.history stub
  const locationStore = { hash: "", pathname: "/", search: "" };
  const historyEntries: string[] = [];

  (globalThis as any).window = {
    location: {
      get hash() { return locationStore.hash; },
      set hash(v: string) { locationStore.hash = v; },
      get pathname() { return locationStore.pathname; },
      get search() { return locationStore.search; },
      get origin() { return "https://example.com"; },
    },
    history: {
      pushState(_state: unknown, _title: string, url: string) {
        const hashMatch = url.match(/#(.*)$/);
        locationStore.hash = hashMatch ? `#${hashMatch[1]}` : "";
        historyEntries.push(url);
      },
      replaceState(_state: unknown, _title: string, url: string) {
        const hashMatch = url.match(/#(.*)$/);
        locationStore.hash = hashMatch ? `#${hashMatch[1]}` : "";
      },
    },
  };
});

afterAll(() => {
  (globalThis as any).window = savedWindow;
});

// ─────────────────────────────────────────────────────────────────────────────

describe("encodePermalink / decodePermalink", () => {
  it("round-trips a simple SELECT statement", () => {
    const state: PermalinkState = { sql: "SELECT 1 AS n;", version: "2022" };
    expect(decodePermalink(encodePermalink(state))).toEqual(state);
  });

  it("produces a hash that starts with the v1/ prefix", () => {
    const encoded = encodePermalink({ sql: "SELECT 1", version: "2019" });
    expect(encoded.startsWith("v1/")).toBe(true);
  });

  it("produces a URL-safe base64url string (no +, /, or = chars after prefix)", () => {
    const encoded = encodePermalink({ sql: "SELECT * FROM dbo.Users WHERE id = 1;", version: "2017" });
    const b64Part = encoded.slice("v1/".length);
    expect(b64Part).not.toMatch(/[+/=]/);
  });

  it("round-trips multi-line SQL with special characters", () => {
    const sql = `SELECT\n    e.FirstName + ' ' + e.LastName AS FullName\nFROM dbo.Employees\nWHERE e.IsActive = 1;`;
    const state: PermalinkState = { sql, version: "2016" };
    expect(decodePermalink(encodePermalink(state))).toEqual(state);
  });

  it("round-trips SQL with Unicode characters", () => {
    const state: PermalinkState = {
      sql: "SELECT N'héllo wörld — こんにちは' AS greeting;",
      version: "2022",
    };
    expect(decodePermalink(encodePermalink(state))).toEqual(state);
  });

  it("round-trips all supported SQL Server versions", () => {
    const versions = ["2022", "2019", "2017", "2016", "2014", "2012", "2008R2", "2008"];
    for (const version of versions) {
      const state: PermalinkState = { sql: "SELECT 1;", version };
      expect(decodePermalink(encodePermalink(state))?.version).toBe(version);
    }
  });

  it("preserves very long SQL (1000+ characters) without truncation", () => {
    const longSql = Array.from({ length: 50 }, (_, i) =>
      `SELECT ${i} AS col${i} FROM dbo.Table${i} WHERE id = ${i};`
    ).join("\n");
    const state: PermalinkState = { sql: longSql, version: "2022" };
    const decoded = decodePermalink(encodePermalink(state));
    expect(decoded?.sql).toBe(longSql);
    expect(decoded?.sql.length).toBeGreaterThan(1000);
  });

  it("returns null for an empty string", () => {
    expect(decodePermalink("")).toBeNull();
  });

  it("returns null for a hash without the v1/ prefix", () => {
    expect(decodePermalink("somethingelse/abc123")).toBeNull();
  });

  it("returns null for a malformed base64 payload", () => {
    expect(decodePermalink("v1/!!!not-valid-base64!!!")).toBeNull();
  });

  it("returns null for a valid base64 payload that is not a JSON object", () => {
    const b64 = Buffer.from('"just a string"').toString("base64url");
    expect(decodePermalink(`v1/${b64}`)).toBeNull();
  });

  it("returns null for a JSON object missing the sql field", () => {
    const b64 = Buffer.from(JSON.stringify({ version: "2022" })).toString("base64url");
    expect(decodePermalink(`v1/${b64}`)).toBeNull();
  });

  it("returns null for a JSON object missing the version field", () => {
    const b64 = Buffer.from(JSON.stringify({ sql: "SELECT 1" })).toString("base64url");
    expect(decodePermalink(`v1/${b64}`)).toBeNull();
  });
});

describe("buildShareUrl", () => {
  it("returns a full URL with the encoded hash", () => {
    const state: PermalinkState = { sql: "SELECT 1;", version: "2022" };
    const url = buildShareUrl(state);
    expect(url).toMatch(/^https:\/\/example\.com\/#v1\//);
  });

  it("the hash in the URL decodes back to the original state", () => {
    const state: PermalinkState = { sql: "SELECT TOP 10 * FROM dbo.Orders;", version: "2019" };
    const url = buildShareUrl(state);
    const hash = url.split("#")[1];
    expect(decodePermalink(hash!)).toEqual(state);
  });
});

describe("writePermalinkToUrl / readPermalinkFromUrl", () => {
  it("writes a state to the URL hash and reads it back", () => {
    const state: PermalinkState = { sql: "SELECT GETDATE();", version: "2017" };
    writePermalinkToUrl(state);
    const read = readPermalinkFromUrl();
    expect(read).toEqual(state);
  });

  it("does not push a duplicate history entry when the hash is unchanged", () => {
    const state: PermalinkState = { sql: "SELECT 42;", version: "2022" };
    // Write once to set the hash
    writePermalinkToUrl(state);
    const encoded = encodePermalink(state);
    // Manually align window.location.hash to match (simulates the pushState effect)
    (globalThis as any).window.location.hash = `#${encoded}`;
    // Write again — should be a no-op (no new pushState call)
    const before = (globalThis as any).window.history;
    let pushCount = 0;
    const origPush = before.pushState.bind(before);
    before.pushState = (...args: any[]) => { pushCount++; origPush(...args); };
    writePermalinkToUrl(state);
    expect(pushCount).toBe(0);
    before.pushState = origPush;
  });
});
