import { useState, useMemo } from "react";
import { Search, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export interface Token {
  index: number;
  tokenType: string;
  text: string;
  line: number;
  column: number;
  offset: number;
  isKeyword: boolean;
}

function getTokenBadgeStyle(tokenType: string, isKeyword: boolean): string {
  if (isKeyword) return "bg-violet-500/15 text-violet-300 border-violet-500/30";
  if (tokenType.includes("String") || tokenType.includes("string")) return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  if (tokenType.includes("Integer") || tokenType.includes("Numeric") || tokenType.includes("number")) return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  if (tokenType.includes("Comment")) return "bg-slate-500/15 text-slate-400 border-slate-500/30";
  if (tokenType.includes("Variable")) return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
  if (tokenType.includes("Identifier")) return "bg-sky-500/15 text-sky-300 border-sky-500/30";
  if (tokenType.includes("WhiteSpace") || tokenType.includes("EndOfFile")) return "bg-slate-500/10 text-slate-500 border-slate-500/20";
  if (tokenType.includes("Dot") || tokenType.includes("Comma") || tokenType.includes("Semicolon")
    || tokenType.includes("Parenthesis") || tokenType.includes("Star")) return "bg-slate-500/10 text-slate-400 border-slate-500/20";
  return "bg-blue-500/15 text-blue-300 border-blue-500/30";
}

function getTokenTextDisplay(token: Token): string {
  if (token.tokenType === "WhiteSpace") return "·".repeat(Math.min(token.text.length, 4));
  if (token.tokenType === "EndOfFile") return "EOF";
  if (token.text === "\n" || token.text === "\r\n") return "↵";
  if (token.text.length > 40) return token.text.slice(0, 37) + "...";
  return token.text;
}

interface TokenListViewProps {
  tokens: Token[];
  className?: string;
}

const TOKEN_CATEGORIES = ["All", "Keywords", "Identifiers", "Literals", "Operators", "Punctuation", "Comments", "Whitespace"];

function categorizeToken(token: Token): string {
  if (token.isKeyword) return "Keywords";
  if (token.tokenType.includes("Identifier")) return "Identifiers";
  if (token.tokenType.includes("String") || token.tokenType.includes("Integer") || token.tokenType.includes("Numeric")) return "Literals";
  if (token.tokenType.includes("Comment")) return "Comments";
  if (token.tokenType.includes("WhiteSpace") || token.tokenType.includes("EndOfFile")) return "Whitespace";
  if (token.tokenType.includes("Dot") || token.tokenType.includes("Comma") || token.tokenType.includes("Semicolon")
    || token.tokenType.includes("Parenthesis") || token.tokenType.includes("Star")
    || token.tokenType.includes("Colon") || token.tokenType.includes("Bracket")) return "Punctuation";
  return "Operators";
}

export function TokenListView({ tokens, className }: TokenListViewProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [hideWhitespace, setHideWhitespace] = useState(true);

  const filteredTokens = useMemo(() => {
    return tokens.filter((t) => {
      if (hideWhitespace && (t.tokenType === "WhiteSpace" || t.tokenType === "EndOfFile")) return false;
      if (category !== "All" && categorizeToken(t) !== category) return false;
      if (search) {
        const q = search.toLowerCase();
        return t.text.toLowerCase().includes(q) || t.tokenType.toLowerCase().includes(q);
      }
      return true;
    });
  }, [tokens, search, category, hideWhitespace]);

  if (tokens.length === 0) {
    return (
      <div className={cn("flex items-center justify-center h-full text-muted-foreground text-sm", className)}>
        <div className="text-center space-y-2">
          <Tag className="w-8 h-8 mx-auto opacity-30" />
          <p>Parse T-SQL to see tokens</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Header */}
      <div className="shrink-0 border-b border-border">
        <div className="flex items-center gap-2 px-3 py-2">
          <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
            Tokens
          </span>
          <span className="text-xs text-muted-foreground ml-1">
            ({filteredTokens.length} / {tokens.length})
          </span>
          <label className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={hideWhitespace}
              onChange={(e) => setHideWhitespace(e.target.checked)}
              className="w-3 h-3 accent-primary"
            />
            Hide whitespace
          </label>
        </div>

        {/* Search */}
        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter tokens..."
              className="pl-8 h-7 text-xs bg-muted/50 border-border"
            />
          </div>
        </div>

        {/* Category filter */}
        <div className="flex gap-1 px-3 pb-2 overflow-x-auto">
          {TOKEN_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                "text-xs px-2 py-0.5 rounded-full border whitespace-nowrap transition-colors",
                category === cat
                  ? "bg-primary/20 text-primary border-primary/40"
                  : "text-muted-foreground border-border hover:border-muted-foreground/40 hover:text-foreground"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Token list */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs font-mono">
          <thead className="sticky top-0 bg-card z-10">
            <tr className="border-b border-border">
              <th className="text-left px-3 py-1.5 text-muted-foreground font-medium w-12">#</th>
              <th className="text-left px-2 py-1.5 text-muted-foreground font-medium">Type</th>
              <th className="text-left px-2 py-1.5 text-muted-foreground font-medium">Text</th>
              <th className="text-right px-3 py-1.5 text-muted-foreground font-medium w-20">Line:Col</th>
            </tr>
          </thead>
          <tbody>
            {filteredTokens.map((token) => (
              <tr
                key={token.index}
                className="border-b border-border/40 hover:bg-accent/50 transition-colors group"
              >
                <td className="px-3 py-1 text-muted-foreground/50 text-right">{token.index}</td>
                <td className="px-2 py-1">
                  <span className={cn(
                    "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] border",
                    getTokenBadgeStyle(token.tokenType, token.isKeyword)
                  )}>
                    {token.tokenType}
                  </span>
                </td>
                <td className="px-2 py-1 max-w-[200px]">
                  <span className={cn(
                    "truncate block",
                    token.tokenType === "WhiteSpace" || token.tokenType === "EndOfFile"
                      ? "text-muted-foreground/40"
                      : "text-foreground"
                  )}>
                    {getTokenTextDisplay(token)}
                  </span>
                </td>
                <td className="px-3 py-1 text-right text-muted-foreground/60">
                  {token.line}:{token.column}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredTokens.length === 0 && (
          <div className="text-center py-8 text-muted-foreground text-xs">
            No tokens match your filter
          </div>
        )}
      </div>
    </div>
  );
}
