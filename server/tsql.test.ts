import { describe, it, expect, vi, beforeEach } from "vitest";
import axios from "axios";

vi.mock("axios");
const mockedAxios = vi.mocked(axios, true);

// Import router after mocking axios
import { tsqlRouter } from "./routers/tsql";
import type { TrpcContext } from "./_core/context";

function createCtx(): TrpcContext {
  return {
    user: null,
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

const caller = tsqlRouter.createCaller(createCtx());

// ─── Mock data ────────────────────────────────────────────────────────────────

const MOCK_PARSE_SUCCESS = {
  success: true,
  ast: {
    nodeType: "TSqlScript",
    propertyName: null,
    startLine: 1,
    startColumn: 1,
    startOffset: 0,
    fragmentLength: 17,
    isList: false,
    properties: {},
    children: [
      {
        nodeType: "TSqlBatch",
        propertyName: "Batches",
        startLine: 1,
        startColumn: 1,
        startOffset: 0,
        fragmentLength: 17,
        isList: false,
        properties: {},
        children: [],
      },
    ],
  },
  errors: [],
  tokens: [
    { index: 0, tokenType: "Select", text: "SELECT", line: 1, column: 1, offset: 0, isKeyword: true },
    { index: 1, tokenType: "WhiteSpace", text: " ", line: 1, column: 7, offset: 6, isKeyword: false },
    { index: 2, tokenType: "Integer", text: "1", line: 1, column: 8, offset: 7, isKeyword: false },
    { index: 3, tokenType: "Semicolon", text: ";", line: 1, column: 9, offset: 8, isKeyword: false },
    { index: 4, tokenType: "EndOfFile", text: "", line: 1, column: 10, offset: 9, isKeyword: false },
  ],
  statementCount: 1,
};

const MOCK_PARSE_ERRORS = {
  success: false,
  ast: null,
  errors: [
    {
      number: 102,
      message: "Incorrect syntax near 'WHER'.",
      line: 3,
      column: 1,
      offset: 25,
      severity: "Error",
    },
  ],
  tokens: [],
  statementCount: 0,
};

const MOCK_FORMAT_SUCCESS = {
  success: true,
  formattedSql: "SELECT 1;",
  errors: [],
};

const MOCK_HEALTH = {
  status: "ok",
  version: "180.6.0",
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("tsql.parse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns parsed AST and tokens for valid SQL", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_PARSE_SUCCESS });

    const result = await caller.parse({ sql: "SELECT 1;", sqlVersion: "2022" });

    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.ast).not.toBeNull();
    expect(result.ast.nodeType).toBe("TSqlScript");
    expect(result.tokens).toHaveLength(5);
    expect(result.statementCount).toBe(1);
  });

  it("returns parse errors for invalid SQL", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_PARSE_ERRORS });

    const result = await caller.parse({ sql: "SELECT id FROM t WHER id=1", sqlVersion: "2022" });

    expect(result.success).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toContain("WHER");
    expect(result.errors[0]?.line).toBe(3);
    expect(result.errors[0]?.column).toBe(1);
    expect(result.errors[0]?.severity).toBe("Error");
  });

  it("includes keyword tokens in token list", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_PARSE_SUCCESS });

    const result = await caller.parse({ sql: "SELECT 1;", sqlVersion: "2022" });

    const keywords = result.tokens.filter((t) => t.isKeyword);
    expect(keywords.length).toBeGreaterThan(0);
    expect(keywords[0]?.tokenType).toBe("Select");
    expect(keywords[0]?.text).toBe("SELECT");
  });

  it("defaults sqlVersion to 2022 when not specified", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_PARSE_SUCCESS });

    await caller.parse({ sql: "SELECT 1;" });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.stringContaining("/parse"),
      expect.objectContaining({ sqlVersion: "2022" })
    );
  });

  it("throws on network error", async () => {
    mockedAxios.post = vi.fn().mockRejectedValueOnce(new Error("ECONNREFUSED"));

    await expect(caller.parse({ sql: "SELECT 1;" })).rejects.toThrow("ECONNREFUSED");
  });

  it("passes sqlVersion to the .NET API", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_PARSE_SUCCESS });

    await caller.parse({ sql: "SELECT 1;", sqlVersion: "2008" });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ sqlVersion: "2008" })
    );
  });
});

describe("tsql.format", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns formatted SQL for valid input", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_FORMAT_SUCCESS });

    const result = await caller.format({
      sql: "select 1",
      sqlVersion: "2022",
      keywordCasing: "uppercase",
    });

    expect(result.success).toBe(true);
    expect(result.formattedSql).toBe("SELECT 1;");
    expect(result.errors).toHaveLength(0);
  });

  it("passes keyword casing option to .NET API", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_FORMAT_SUCCESS });

    await caller.format({
      sql: "select 1",
      sqlVersion: "2022",
      keywordCasing: "lowercase",
    });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ keywordCasing: "lowercase" })
    );
  });

  it("passes indent size to .NET API", async () => {
    mockedAxios.post = vi.fn().mockResolvedValueOnce({ data: MOCK_FORMAT_SUCCESS });

    await caller.format({
      sql: "SELECT 1",
      sqlVersion: "2022",
      indentSize: 2,
    });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ indentSize: 2 })
    );
  });

  it("throws on network error", async () => {
    mockedAxios.post = vi.fn().mockRejectedValueOnce(new Error("Network error"));

    await expect(
      caller.format({ sql: "SELECT 1", sqlVersion: "2022" })
    ).rejects.toThrow("Network error");
  });
});

describe("tsql.health", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns online status when .NET API is reachable", async () => {
    mockedAxios.get = vi.fn().mockResolvedValueOnce({ data: MOCK_HEALTH });

    const result = await caller.health();

    expect(result.online).toBe(true);
    expect(result.version).toBe("180.6.0");
  });

  it("returns offline status when .NET API is unreachable", async () => {
    mockedAxios.get = vi.fn().mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const result = await caller.health();

    expect(result.online).toBe(false);
    expect(result.version).toBeNull();
  });

  it("handles missing version in health response", async () => {
    mockedAxios.get = vi.fn().mockResolvedValueOnce({ data: { status: "ok" } });

    const result = await caller.health();

    expect(result.online).toBe(true);
    expect(result.version).toBe("unknown");
  });
});
