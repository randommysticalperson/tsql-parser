import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { ChevronRight, ChevronDown, Braces, List, Code2, Hash, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { searchAst, highlightMatch, type AstSearchResult, type HighlightSegment } from "@/lib/astSearch";
import type { AstNode } from "@/lib/astSearch";

// Re-export AstNode so callers don't need to change their imports
export type { AstNode };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getNodeColor(nodeType: string): string {
  if (nodeType.includes("Statement") || nodeType.includes("Script")) return "text-blue-400";
  if (nodeType.includes("Expression") || nodeType.includes("Scalar")) return "text-emerald-400";
  if (nodeType.includes("Reference") || nodeType.includes("Identifier")) return "text-violet-400";
  if (nodeType.includes("Clause") || nodeType.includes("Specification")) return "text-amber-400";
  if (nodeType.includes("Fragment") || nodeType.includes("Literal")) return "text-rose-400";
  if (nodeType.includes("List") || nodeType.includes("[")) return "text-slate-400";
  return "text-sky-400";
}

function getNodeIcon(node: AstNode) {
  if (node.isList) return <List className="w-3.5 h-3.5 shrink-0 text-slate-400" />;
  if (node.nodeType.includes("Statement")) return <Code2 className="w-3.5 h-3.5 shrink-0 text-blue-400" />;
  if (node.nodeType.includes("Expression")) return <Braces className="w-3.5 h-3.5 shrink-0 text-emerald-400" />;
  return <Hash className="w-3.5 h-3.5 shrink-0 opacity-50" />;
}

/** Render a type name with the matching substring highlighted in amber. */
function HighlightedType({
  text,
  query,
  baseClass,
}: {
  text: string;
  query: string;
  baseClass: string;
}) {
  const segments = highlightMatch(text, query);
  return (
    <span className={cn("font-mono text-xs font-medium", baseClass)}>
      {segments.map((seg, i) =>
        typeof seg === "string" ? (
          <span key={i}>{seg}</span>
        ) : (
          <mark
            key={i}
            className="bg-amber-400/30 text-amber-200 rounded-sm px-0.5 not-italic"
          >
            {seg.match}
          </mark>
        )
      )}
    </span>
  );
}

// ─── AstNodeRow ───────────────────────────────────────────────────────────────

interface AstNodeRowProps {
  node: AstNode;
  depth: number;
  pathId: string;
  defaultExpanded?: boolean;
  expandAll?: boolean;
  collapseAll?: boolean;
  searchQuery: string;
  searchResult: AstSearchResult | null;
}

function AstNodeRow({
  node,
  depth,
  pathId,
  defaultExpanded = false,
  expandAll,
  collapseAll,
  searchQuery,
  searchResult,
}: AstNodeRowProps) {
  const hasChildren = node.children && node.children.length > 0;

  const isMatch = searchResult ? searchResult.matchIds.has(pathId) : false;
  const isAncestor = searchResult ? searchResult.ancestorIds.has(pathId) : false;

  // When a search is active, hide nodes that are neither a match nor an ancestor
  const isSearchActive = searchQuery.trim().length > 0;
  const isVisible = !isSearchActive || isMatch || isAncestor;

  // Auto-expand ancestors of matches; respect manual expand/collapse otherwise
  const [isExpanded, setIsExpanded] = useState(defaultExpanded || depth < 2);

  // When search result changes, auto-expand ancestors
  useEffect(() => {
    if (isSearchActive && isAncestor) {
      setIsExpanded(true);
    }
  }, [isSearchActive, isAncestor]);

  const effectiveExpanded = expandAll ? true : collapseAll ? false : isExpanded;

  const significantProps = useMemo(() => {
    return Object.entries(node.properties)
      .filter(([, v]) => {
        if (!v) return false;
        if (v.startsWith("[")) return false;
        return true;
      })
      .slice(0, 5);
  }, [node.properties]);

  const toggle = useCallback(() => setIsExpanded((e) => !e), []);

  if (!isVisible) return null;

  return (
    <div className="select-none">
      <div
        className={cn(
          "flex items-start gap-1.5 py-0.5 px-1 rounded group cursor-pointer",
          "hover:bg-white/5 transition-colors duration-75",
          depth === 0 && "bg-white/3",
          isMatch && isSearchActive && "bg-amber-500/10 ring-1 ring-amber-500/20"
        )}
        style={{ paddingLeft: `${depth * 16 + 4}px` }}
        onClick={hasChildren ? toggle : undefined}
      >
        {/* Expand/collapse icon */}
        <div className="w-4 h-4 flex items-center justify-center shrink-0 mt-0.5">
          {hasChildren ? (
            effectiveExpanded ? (
              <ChevronDown className="w-3 h-3 text-muted-foreground" />
            ) : (
              <ChevronRight className="w-3 h-3 text-muted-foreground" />
            )
          ) : (
            <span className="w-3 h-3 block" />
          )}
        </div>

        {/* Node icon */}
        <div className="mt-0.5">{getNodeIcon(node)}</div>

        {/* Node type — highlighted when search is active */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          {node.propertyName && (
            <span className="font-mono text-xs text-muted-foreground">{node.propertyName}:</span>
          )}
          {isSearchActive && searchQuery ? (
            <HighlightedType
              text={node.nodeType}
              query={searchQuery}
              baseClass={getNodeColor(node.nodeType)}
            />
          ) : (
            <span className={cn("font-mono text-xs font-medium", getNodeColor(node.nodeType))}>
              {node.nodeType}
            </span>
          )}

          {/* Inline significant properties */}
          {significantProps.map(([key, val]) => (
            <span key={key} className="text-xs font-mono">
              <span className="text-muted-foreground">{key}=</span>
              <span className="text-amber-300/80">{val}</span>
            </span>
          ))}

          {/* Position info */}
          <span className="text-xs text-muted-foreground/50 ml-auto shrink-0">
            L{node.startLine}:{node.startColumn}
          </span>
        </div>
      </div>

      {/* Children */}
      {hasChildren && effectiveExpanded && (
        <div>
          {node.children!.map((child, i) => (
            <AstNodeRow
              key={i}
              node={child}
              depth={depth + 1}
              pathId={`${pathId}-${i}`}
              expandAll={expandAll}
              collapseAll={collapseAll}
              searchQuery={searchQuery}
              searchResult={searchResult}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── AstTreeView ──────────────────────────────────────────────────────────────

interface AstTreeViewProps {
  ast: AstNode | null;
  className?: string;
}

export function AstTreeView({ ast, className }: AstTreeViewProps) {
  const [expandAll, setExpandAll] = useState(false);
  const [collapseAll, setCollapseAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleExpandAll = useCallback(() => {
    setExpandAll(true);
    setCollapseAll(false);
    setTimeout(() => setExpandAll(false), 100);
  }, []);

  const handleCollapseAll = useCallback(() => {
    setCollapseAll(true);
    setExpandAll(false);
    setTimeout(() => setCollapseAll(false), 100);
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  }, []);

  // Debounced search — recompute only when query or ast changes
  const searchResult = useMemo<AstSearchResult | null>(() => {
    if (!ast || !searchQuery.trim()) return null;
    return searchAst(ast, searchQuery);
  }, [ast, searchQuery]);

  const isSearchActive = searchQuery.trim().length > 0;
  const matchCount = searchResult?.matchCount ?? 0;

  if (!ast) {
    return (
      <div className={cn("flex items-center justify-center h-full text-muted-foreground text-sm", className)}>
        <div className="text-center space-y-2">
          <Braces className="w-8 h-8 mx-auto opacity-30" />
          <p>Parse T-SQL to see the AST</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* ── Toolbar ── */}
      <div className="shrink-0 border-b border-border bg-card/30">
        {/* Top row: title + expand/collapse */}
        <div className="flex items-center gap-2 px-3 pt-2 pb-1">
          <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
            Abstract Syntax Tree
          </span>
          <div className="ml-auto flex gap-1">
            <button
              onClick={handleExpandAll}
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-0.5 rounded hover:bg-accent transition-colors"
            >
              Expand All
            </button>
            <button
              onClick={handleCollapseAll}
              className="text-xs text-muted-foreground hover:text-foreground px-2 py-0.5 rounded hover:bg-accent transition-colors"
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Search row */}
        <div className="px-3 pb-2">
          <div className="relative flex items-center">
            <Search className="absolute left-2.5 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by node type… (e.g. SelectStatement)"
              className={cn(
                "w-full h-7 pl-8 pr-8 text-xs font-mono rounded-md border bg-background/50",
                "placeholder:text-muted-foreground/50 text-foreground",
                "focus:outline-none focus:ring-1 focus:ring-primary/50",
                "transition-colors",
                isSearchActive
                  ? "border-primary/40 bg-primary/5"
                  : "border-border hover:border-border/80"
              )}
            />
            {/* Match count badge */}
            {isSearchActive && (
              <div className="absolute right-7 flex items-center">
                <span
                  className={cn(
                    "text-[10px] font-medium px-1.5 py-0.5 rounded-full",
                    matchCount > 0
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {matchCount > 0 ? `${matchCount} match${matchCount !== 1 ? "es" : ""}` : "no matches"}
                </span>
              </div>
            )}
            {/* Clear button */}
            {isSearchActive && (
              <button
                onClick={handleClearSearch}
                className="absolute right-2 text-muted-foreground hover:text-foreground transition-colors"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Tree ── */}
      <div className="flex-1 overflow-auto p-2 font-mono">
        {isSearchActive && matchCount === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-muted-foreground text-sm">
            <Search className="w-6 h-6 opacity-30" />
            <p>No nodes matching <span className="font-mono text-xs text-foreground/70">"{searchQuery}"</span></p>
          </div>
        ) : (
          <AstNodeRow
            node={ast}
            depth={0}
            pathId="0"
            defaultExpanded={true}
            expandAll={expandAll}
            collapseAll={collapseAll}
            searchQuery={searchQuery}
            searchResult={searchResult}
          />
        )}
      </div>
    </div>
  );
}
