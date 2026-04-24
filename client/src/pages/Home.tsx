import { useState, useCallback, useRef, useEffect } from "react";
import { Play, Wand2, Copy, Check, Github, Database, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { trpc } from "@/lib/trpc";

import { SqlEditor, type SqlEditorHandle } from "@/components/SqlEditor";
import { AstTreeView } from "@/components/AstTreeView";
import { TokenListView } from "@/components/TokenListView";
import { FormattedOutput } from "@/components/FormattedOutput";
import { ErrorPanel, type ParseError } from "@/components/ErrorPanel";
import { SnippetsDrawer } from "@/components/SnippetsDrawer";
import { VersionSelector, type SqlVersion } from "@/components/VersionSelector";
import { FormatOptions, DEFAULT_FORMAT_OPTIONS, type FormatOptionsState } from "@/components/FormatOptions";
import { ShareButton } from "@/components/ShareButton";
import { readPermalinkFromUrl, writePermalinkToUrl } from "@/lib/permalink";

const INITIAL_SQL = `-- Welcome to the T-SQL Parser
-- Powered by Microsoft.SqlServer.TransactSql.ScriptDom
-- Press Ctrl+Enter or click Parse to analyze your SQL

SELECT
    e.EmployeeID,
    e.FirstName + ' ' + e.LastName AS FullName,
    d.DepartmentName,
    e.Salary,
    AVG(e.Salary) OVER (PARTITION BY e.DepartmentID) AS AvgDeptSalary
FROM dbo.Employees AS e
INNER JOIN dbo.Departments AS d
    ON e.DepartmentID = d.DepartmentID
WHERE e.IsActive = 1
    AND e.HireDate >= '2020-01-01'
ORDER BY d.DepartmentName, e.LastName;
`;

type TabKey = "ast" | "tokens" | "formatted" | "errors";

export default function Home() {
  // Initialise from URL hash if present, otherwise use the default snippet
  const [permalinkLoaded] = useState(() => readPermalinkFromUrl());
  const [sql, setSql] = useState(permalinkLoaded?.sql ?? INITIAL_SQL);
  const [sqlVersion, setSqlVersion] = useState<SqlVersion>(
    (permalinkLoaded?.version as SqlVersion) ?? "2022"
  );
  const [activeTab, setActiveTab] = useState<TabKey>("ast");
  const [formatOptions, setFormatOptions] = useState<FormatOptionsState>(DEFAULT_FORMAT_OPTIONS);

  // Ref to the CodeMirror editor for jump-to-line
  const editorRef = useRef<SqlEditorHandle>(null);

  // Parse state
  const [parseResult, setParseResult] = useState<{
    ast: any;
    errors: ParseError[];
    tokens: any[];
    statementCount: number;
    success: boolean;
  } | null>(null);

  // Format state
  const [formattedSql, setFormattedSql] = useState<string | null>(null);
  const [isFormatting, setIsFormatting] = useState(false);

  // Copy state for AST and tokens
  const [copiedAst, setCopiedAst] = useState(false);
  const [copiedTokens, setCopiedTokens] = useState(false);

  const parseMutation = trpc.tsql.parse.useMutation({
    onSuccess: (data) => {
      setParseResult(data);
      if (data.errors.length > 0) {
        setActiveTab("errors");
        toast.error(`${data.errors.length} parse error${data.errors.length > 1 ? "s" : ""} found`);
      } else {
        setActiveTab("ast");
        toast.success(
          `Parsed successfully — ${data.statementCount} statement${data.statementCount !== 1 ? "s" : ""}`
        );
      }
    },
    onError: (err) => {
      toast.error("Parse failed: " + err.message);
    },
  });

  const formatMutation = trpc.tsql.format.useMutation({
    onSuccess: (data) => {
      setIsFormatting(false);
      if (data.success && data.formattedSql) {
        setFormattedSql(data.formattedSql);
        setActiveTab("formatted");
        toast.success("SQL formatted successfully");
      } else if (data.errors.length > 0) {
        toast.error("Cannot format: " + data.errors[0]?.message);
      }
    },
    onError: (err) => {
      setIsFormatting(false);
      toast.error("Format failed: " + err.message);
    },
  });

  const healthQuery = trpc.tsql.health.useQuery(undefined, {
    refetchInterval: 30000,
    retry: 3,
  });

  // Keep the URL hash in sync whenever the user parses, so the browser
  // back/forward history reflects the current query + version.
  const handleParse = useCallback(() => {
    if (!sql.trim()) {
      toast.warning("Please enter some T-SQL first");
      return;
    }
    writePermalinkToUrl({ sql, version: sqlVersion });
    parseMutation.mutate({ sql, sqlVersion });
  }, [sql, sqlVersion, parseMutation]);

  const handleFormat = useCallback(() => {
    if (!sql.trim()) {
      toast.warning("Please enter some T-SQL first");
      return;
    }
    setIsFormatting(true);
    formatMutation.mutate({ sql, sqlVersion, ...formatOptions });
  }, [sql, sqlVersion, formatOptions, formatMutation]);

  const handleLoadSnippet = useCallback((snippetSql: string) => {
    setSql(snippetSql);
    setParseResult(null);
    setFormattedSql(null);
    // Clear the hash when loading a snippet so the URL doesn't misrepresent state
    window.history.replaceState(null, "", window.location.pathname);
    toast.info("Snippet loaded — click Parse to analyze");
  }, []);

  const handleApplyFormatted = useCallback(() => {
    if (formattedSql) {
      setSql(formattedSql);
      setFormattedSql(null);
      toast.success("Formatted SQL applied to editor");
    }
  }, [formattedSql]);

  // If a permalink was present on load, show a subtle welcome toast
  useEffect(() => {
    if (permalinkLoaded) {
      toast.info("Query loaded from shared link", {
        description: `SQL Server ${permalinkLoaded.version} · click Parse to analyze`,
        duration: 4000,
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Jump to line in editor when clicking an error
  const handleErrorClick = useCallback((error: ParseError) => {
    editorRef.current?.jumpToLine(error.line, error.column);
    toast.info(`Jumped to line ${error.line}, column ${error.column}`);
  }, []);

  // Copy AST JSON to clipboard
  const handleCopyAst = useCallback(async () => {
    if (!parseResult?.ast) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(parseResult.ast, null, 2));
      setCopiedAst(true);
      toast.success("AST JSON copied to clipboard");
      setTimeout(() => setCopiedAst(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  }, [parseResult?.ast]);

  // Copy token list JSON to clipboard
  const handleCopyTokens = useCallback(async () => {
    if (!parseResult?.tokens?.length) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(parseResult.tokens, null, 2));
      setCopiedTokens(true);
      toast.success("Token list copied to clipboard");
      setTimeout(() => setCopiedTokens(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  }, [parseResult?.tokens]);

  const isOnline = healthQuery.data?.online ?? false;
  const isLoading = parseMutation.isPending;
  const errorCount = parseResult?.errors.length ?? 0;
  const tokenCount = parseResult?.tokens.length ?? 0;

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">
      {/* ─── Header ─────────────────────────────────────────────────────────── */}
      <header className="shrink-0 border-b border-border bg-card/60 backdrop-blur-sm">
        <div className="flex items-center gap-3 px-4 h-12">
          {/* Logo */}
          <div className="flex items-center gap-2.5 mr-2">
            <div className="w-7 h-7 rounded-md bg-primary/20 border border-primary/30 flex items-center justify-center">
              <Database className="w-3.5 h-3.5 text-primary" />
            </div>
            <div>
              <span className="font-semibold text-sm text-foreground tracking-tight">T-SQL Parser</span>
              <span className="hidden sm:inline text-xs text-muted-foreground ml-2">SqlScriptDOM</span>
            </div>
          </div>

          {/* API status indicator */}
          <div className="flex items-center gap-1.5 text-xs">
            <div
              className={cn(
                "w-1.5 h-1.5 rounded-full",
                healthQuery.isLoading
                  ? "bg-amber-400 animate-pulse"
                  : isOnline
                  ? "bg-emerald-400"
                  : "bg-red-400"
              )}
            />
            <span className="text-muted-foreground hidden sm:inline">
              {healthQuery.isLoading
                ? "Connecting..."
                : isOnline
                ? `v${healthQuery.data?.version}`
                : "Offline"}
            </span>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <VersionSelector value={sqlVersion} onChange={setSqlVersion} />
            <ShareButton sql={sql} version={sqlVersion} />
            <SnippetsDrawer onLoad={handleLoadSnippet} />
            <a
              href="https://github.com/microsoft/sqlscriptdom"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded hover:bg-accent"
            >
              <Github className="w-3.5 h-3.5" />
              SqlScriptDOM
            </a>
          </div>
        </div>
      </header>

      {/* ─── Main layout ────────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* ── Left: Editor panel ──────────────────────────────────────────── */}
        <div className="flex flex-col w-1/2 border-r border-border min-w-0">
          {/* Editor toolbar */}
          <div className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-border bg-card/40">
            <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
              Editor
            </span>
            <span className="text-xs text-muted-foreground/50">Ctrl+Enter to parse</span>
            <div className="ml-auto flex items-center gap-2">
              <FormatOptions options={formatOptions} onChange={setFormatOptions} />
              <Button
                variant="outline"
                size="sm"
                onClick={handleFormat}
                disabled={isFormatting || formatMutation.isPending}
                className="h-7 gap-1.5 text-xs border-border bg-transparent hover:bg-accent text-muted-foreground hover:text-foreground"
              >
                {isFormatting ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3" />
                )}
                Format
              </Button>
              <Button
                size="sm"
                onClick={handleParse}
                disabled={isLoading}
                className="h-7 gap-1.5 text-xs bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {isLoading ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Play className="w-3 h-3 fill-current" />
                )}
                Parse
              </Button>
            </div>
          </div>

          {/* Editor */}
          <div className="flex-1 overflow-hidden">
            <SqlEditor
              ref={editorRef}
              value={sql}
              onChange={setSql}
              onParse={handleParse}
              errors={parseResult?.errors}
              height="100%"
            />
          </div>

          {/* Error panel below editor */}
          {parseResult && (
            <div className="shrink-0 border-t border-border bg-card/40 max-h-40 overflow-auto p-3">
              <ErrorPanel
                errors={parseResult.errors}
                isSuccess={parseResult.success}
                statementCount={parseResult.statementCount}
                onErrorClick={handleErrorClick}
              />
            </div>
          )}
        </div>

        {/* ── Right: Results panel ─────────────────────────────────────────── */}
        <div className="flex flex-col w-1/2 min-w-0">
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as TabKey)}
            className="flex flex-col h-full"
          >
            {/* Tab bar */}
            <div className="shrink-0 border-b border-border bg-card/40 px-3 pt-2">
              <div className="flex items-center justify-between">
                <TabsList className="h-8 bg-transparent gap-0 p-0">
                  <TabsTrigger
                    value="ast"
                    className="h-7 text-xs px-3 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-muted-foreground hover:text-foreground transition-colors"
                  >
                    AST Tree
                  </TabsTrigger>
                  <TabsTrigger
                    value="tokens"
                    className="h-7 text-xs px-3 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Tokens
                    {tokenCount > 0 && (
                      <span className="ml-1.5 text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">
                        {tokenCount}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger
                    value="formatted"
                    className="h-7 text-xs px-3 rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Formatted
                  </TabsTrigger>
                  <TabsTrigger
                    value="errors"
                    className={cn(
                      "h-7 text-xs px-3 rounded-none border-b-2 border-transparent data-[state=active]:bg-transparent data-[state=active]:shadow-none text-muted-foreground hover:text-foreground transition-colors",
                      errorCount > 0
                        ? "data-[state=active]:border-destructive data-[state=active]:text-destructive"
                        : "data-[state=active]:border-primary data-[state=active]:text-primary"
                    )}
                  >
                    Errors
                    {errorCount > 0 && (
                      <span className="ml-1.5 text-[10px] bg-destructive/20 text-destructive px-1.5 py-0.5 rounded-full">
                        {errorCount}
                      </span>
                    )}
                  </TabsTrigger>
                </TabsList>

                {/* Contextual action buttons per tab */}
                <div className="flex items-center gap-1 pb-1">
                  {activeTab === "ast" && parseResult?.ast && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyAst}
                      className="h-6 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    >
                      {copiedAst ? (
                        <><Check className="w-3 h-3 text-emerald-400" /> Copied</>
                      ) : (
                        <><Copy className="w-3 h-3" /> Copy AST</>
                      )}
                    </Button>
                  )}
                  {activeTab === "tokens" && tokenCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyTokens}
                      className="h-6 px-2 text-xs gap-1 text-muted-foreground hover:text-foreground"
                    >
                      {copiedTokens ? (
                        <><Check className="w-3 h-3 text-emerald-400" /> Copied</>
                      ) : (
                        <><Copy className="w-3 h-3" /> Copy JSON</>
                      )}
                    </Button>
                  )}
                  {activeTab === "formatted" && formattedSql && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleApplyFormatted}
                      className="h-6 text-xs gap-1 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
                    >
                      Apply to Editor
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-hidden">
              <TabsContent value="ast" className="h-full m-0 data-[state=active]:flex flex-col">
                <AstTreeView ast={parseResult?.ast ?? null} className="h-full" />
              </TabsContent>

              <TabsContent value="tokens" className="h-full m-0 data-[state=active]:flex flex-col">
                <TokenListView tokens={parseResult?.tokens ?? []} className="h-full" />
              </TabsContent>

              <TabsContent value="formatted" className="h-full m-0 data-[state=active]:flex flex-col">
                <FormattedOutput
                  formattedSql={formattedSql}
                  isLoading={isFormatting}
                  className="h-full"
                />
              </TabsContent>

              <TabsContent
                value="errors"
                className="h-full m-0 data-[state=active]:flex flex-col overflow-auto"
              >
                <div className="p-4">
                  {parseResult ? (
                    <ErrorPanel
                      errors={parseResult.errors}
                      isSuccess={parseResult.success}
                      statementCount={parseResult.statementCount}
                      onErrorClick={handleErrorClick}
                    />
                  ) : (
                    <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                      Parse T-SQL to see errors
                    </div>
                  )}
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>

      {/* ─── Status bar ─────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-t border-border bg-card/40 px-4 py-1 flex items-center gap-4 text-xs text-muted-foreground">
        <span>
          {parseResult
            ? parseResult.errors.length === 0
              ? `✓ ${parseResult.statementCount} statement${parseResult.statementCount !== 1 ? "s" : ""} · ${tokenCount} tokens`
              : `✗ ${parseResult.errors.length} error${parseResult.errors.length !== 1 ? "s" : ""}`
            : "Ready"}
        </span>
        <span className="ml-auto">
          SQL Server {sqlVersion} · SqlScriptDOM {healthQuery.data?.version ?? "…"}
        </span>
      </div>
    </div>
  );
}
