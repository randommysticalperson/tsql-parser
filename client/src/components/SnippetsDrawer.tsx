import { useState } from "react";
import { BookOpen, ChevronRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { SNIPPETS, SNIPPET_CATEGORIES, type Snippet } from "@/lib/snippets";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { SafeVersionDiff } from "@/components/SafeVersionDiff";
import { isInjectionSnippet } from "@/lib/safeRewrite";

const CATEGORY_COLORS: Record<string, string> = {
  Query: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  CTE: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  Analytics: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  DDL: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  Programmability: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  DML: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  Security: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  Errors: "bg-red-500/15 text-red-300 border-red-500/30",
};

interface SnippetsDrawerProps {
  onLoad: (sql: string) => void;
}

export function SnippetsDrawer({ onLoad }: SnippetsDrawerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [open, setOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);

  const filtered = selectedCategory === "All"
    ? SNIPPETS
    : SNIPPETS.filter((s) => s.category === selectedCategory);

  const handleLoad = (snippet: Snippet) => {
    onLoad(snippet.sql);
    setOpen(false);
  };

  const handleUseSafe = (sql: string) => {
    onLoad(sql);
    setOpen(false);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 border-border bg-transparent hover:bg-accent text-muted-foreground hover:text-foreground"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Examples
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-[440px] sm:w-[500px] bg-card border-border p-0 flex flex-col"
        >
          <SheetHeader className="px-5 pt-5 pb-4 border-b border-border shrink-0">
            <SheetTitle className="text-base font-semibold flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              T-SQL Snippet Library
            </SheetTitle>
            <p className="text-xs text-muted-foreground mt-1">
              Click any snippet to load it into the editor
            </p>
          </SheetHeader>

          {/* Category filter */}
          <div className="px-4 py-3 border-b border-border shrink-0">
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSelectedCategory("All")}
                className={cn(
                  "text-xs px-2.5 py-1 rounded-full border transition-colors",
                  selectedCategory === "All"
                    ? "bg-primary/20 text-primary border-primary/40"
                    : "text-muted-foreground border-border hover:border-muted-foreground/40 hover:text-foreground"
                )}
              >
                All ({SNIPPETS.length})
              </button>
              {SNIPPET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    "text-xs px-2.5 py-1 rounded-full border transition-colors",
                    selectedCategory === cat
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "text-muted-foreground border-border hover:border-muted-foreground/40 hover:text-foreground"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Snippet list */}
          <div className="flex-1 overflow-auto py-2">
            {filtered.map((snippet) => {
              const isInjection = isInjectionSnippet(snippet.id);

              return (
                <div
                  key={snippet.id}
                  className="border-b border-border/40 last:border-0"
                >
                  <button
                    onClick={() => handleLoad(snippet)}
                    className="w-full text-left px-4 py-3 hover:bg-accent/60 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span className="font-medium text-sm text-foreground group-hover:text-primary transition-colors">
                            {snippet.title}
                          </span>
                          <span className={cn(
                            "text-[10px] px-1.5 py-0.5 rounded border font-medium shrink-0",
                            CATEGORY_COLORS[snippet.category] || "bg-slate-500/15 text-slate-300 border-slate-500/30"
                          )}>
                            {snippet.category}
                          </span>
                          {/* Danger badge on injection snippet */}
                          {isInjection && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded border font-medium shrink-0 bg-red-500/15 text-red-300 border-red-500/30 flex items-center gap-1">
                              <ShieldAlert className="w-2.5 h-2.5" />
                              Contains injection patterns
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {snippet.description}
                        </p>
                        <div className="mt-2 font-mono text-[10px] text-muted-foreground/60 bg-muted/30 rounded px-2 py-1 truncate">
                          {snippet.sql.split("\n")[0]}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground/40 group-hover:text-primary shrink-0 mt-1 transition-colors" />
                    </div>
                  </button>

                  {/* Safe version button — only on injection snippet */}
                  {isInjection && (
                    <div className="px-4 pb-3 -mt-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDiffOpen(true);
                        }}
                        className={cn(
                          "flex items-center gap-1.5 text-xs px-3 py-1.5 rounded",
                          "bg-green-950/40 border border-green-700/40 text-green-300",
                          "hover:bg-green-900/50 hover:border-green-600/50 hover:text-green-200",
                          "transition-colors font-medium"
                        )}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        View safe version — sp_executesql diff
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      {/* Safe version diff modal — rendered outside the Sheet so it can be full-width */}
      <SafeVersionDiff
        open={diffOpen}
        onClose={() => setDiffOpen(false)}
        onUseSafe={handleUseSafe}
      />
    </>
  );
}
