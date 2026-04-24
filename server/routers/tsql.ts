import { publicProcedure, router } from "../_core/trpc";
import { z } from "zod";
import axios from "axios";

const DOTNET_API_URL = process.env.DOTNET_API_URL || "http://localhost:5105";

// ─── Shared types ─────────────────────────────────────────────────────────────

const ParseErrorSchema = z.object({
  number: z.number(),
  message: z.string(),
  line: z.number(),
  column: z.number(),
  offset: z.number(),
  severity: z.string(),
});

const TokenSchema = z.object({
  index: z.number(),
  tokenType: z.string(),
  text: z.string(),
  line: z.number(),
  column: z.number(),
  offset: z.number(),
  isKeyword: z.boolean(),
});

// AstNode type is used as 'any' since it's deeply recursive
type AstNode = any;

// ─── Router ───────────────────────────────────────────────────────────────────

export const tsqlRouter = router({
  parse: publicProcedure
    .input(
      z.object({
        sql: z.string(),
        sqlVersion: z.string().default("2022"),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const res = await axios.post(`${DOTNET_API_URL}/parse`, {
          sql: input.sql,
          sqlVersion: input.sqlVersion,
        });
        return res.data as {
          success: boolean;
          ast: any;
          errors: Array<{
            number: number;
            message: string;
            line: number;
            column: number;
            offset: number;
            severity: string;
          }>;
          tokens: Array<{
            index: number;
            tokenType: string;
            text: string;
            line: number;
            column: number;
            offset: number;
            isKeyword: boolean;
          }>;
          statementCount: number;
        };
      } catch (err: any) {
        throw new Error(
          err?.response?.data?.error || err?.message || "Parse failed"
        );
      }
    }),

  format: publicProcedure
    .input(
      z.object({
        sql: z.string(),
        sqlVersion: z.string().default("2022"),
        keywordCasing: z.enum(["uppercase", "lowercase"]).default("uppercase"),
        indentSize: z.number().default(4),
        newLineBeforeFromClause: z.boolean().default(true),
        newLineBeforeWhereClause: z.boolean().default(true),
        newLineBeforeOrderByClause: z.boolean().default(true),
        newLineBeforeGroupByClause: z.boolean().default(true),
        newLineBeforeHavingClause: z.boolean().default(true),
        alignClauseBodies: z.boolean().default(true),
        includeSemicolons: z.boolean().default(false),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const res = await axios.post(`${DOTNET_API_URL}/format`, input);
        return res.data as {
          success: boolean;
          formattedSql: string | null;
          errors: Array<{
            number: number;
            message: string;
            line: number;
            column: number;
            offset: number;
            severity: string;
          }>;
        };
      } catch (err: any) {
        throw new Error(
          err?.response?.data?.error || err?.message || "Format failed"
        );
      }
    }),

  health: publicProcedure.query(async () => {
    try {
      const res = await axios.get(`${DOTNET_API_URL}/health`, {
        timeout: 3000,
      });
      return { online: true, version: res.data?.version || "unknown" };
    } catch {
      return { online: false, version: null };
    }
  }),
});
