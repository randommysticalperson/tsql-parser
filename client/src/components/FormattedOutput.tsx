import { useState, useCallback } from "react";
import { Copy, Check, Wand2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface FormattedOutputProps {
  formattedSql: string | null;
  isLoading?: boolean;
  className?: string;
}

export function FormattedOutput({ formattedSql, isLoading, className }: FormattedOutputProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    if (!formattedSql) return;
    try {
      await navigator.clipboard.writeText(formattedSql);
      setCopied(true);
      toast.success("Copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  }, [formattedSql]);

  if (!formattedSql && !isLoading) {
    return (
      <div className={cn("flex items-center justify-center h-full text-muted-foreground text-sm", className)}>
        <div className="text-center space-y-2">
          <Wand2 className="w-8 h-8 mx-auto opacity-30" />
          <p>Format T-SQL to see output</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col h-full", className)}>
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
        <Wand2 className="w-3.5 h-3.5 text-primary" />
        <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
          Formatted Output
        </span>
        {formattedSql && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="ml-auto h-6 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground"
          >
            {copied ? (
              <><Check className="w-3 h-3 text-emerald-400" /> Copied</>
            ) : (
              <><Copy className="w-3 h-3" /> Copy</>
            )}
          </Button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="flex items-center gap-2 text-muted-foreground text-sm">
              <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
              Formatting...
            </div>
          </div>
        ) : (
          <pre className="p-4 text-sm font-mono text-foreground leading-relaxed whitespace-pre-wrap break-words">
            <FormattedSqlHighlight sql={formattedSql!} />
          </pre>
        )}
      </div>
    </div>
  );
}

// Simple syntax highlighting for the formatted output
function FormattedSqlHighlight({ sql }: { sql: string }) {
  const SQL_KEYWORDS = new Set([
    "SELECT", "FROM", "WHERE", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER",
    "ON", "AND", "OR", "NOT", "IN", "EXISTS", "BETWEEN", "LIKE", "IS", "NULL",
    "ORDER", "BY", "GROUP", "HAVING", "DISTINCT", "TOP", "AS", "WITH", "UNION",
    "ALL", "INTERSECT", "EXCEPT", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
    "DELETE", "CREATE", "ALTER", "DROP", "TABLE", "VIEW", "INDEX", "PROCEDURE",
    "FUNCTION", "TRIGGER", "BEGIN", "END", "IF", "ELSE", "WHILE", "RETURN",
    "DECLARE", "EXEC", "EXECUTE", "CASE", "WHEN", "THEN", "ELSE", "CAST", "CONVERT",
    "OVER", "PARTITION", "ROWS", "RANGE", "UNBOUNDED", "PRECEDING", "FOLLOWING",
    "CURRENT", "ROW", "ASC", "DESC", "NULLS", "FIRST", "LAST", "MERGE", "USING",
    "MATCHED", "OUTPUT", "PIVOT", "UNPIVOT", "CROSS", "APPLY", "CTE", "RECURSIVE",
    "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "CONSTRAINT", "DEFAULT", "UNIQUE",
    "CHECK", "IDENTITY", "NOCOUNT", "TRANSACTION", "COMMIT", "ROLLBACK", "THROW",
    "TRY", "CATCH", "RAISERROR", "PRINT", "USE", "GO", "GRANT", "REVOKE", "DENY",
    "TRUNCATE", "BACKUP", "RESTORE", "DBCC", "OPENQUERY", "OPENDATASOURCE",
  ]);

  const tokens = sql.split(/(\s+|'[^']*'|--[^\n]*|\/\*[\s\S]*?\*\/|[,;()[\]])/);

  return (
    <>
      {tokens.map((token, i) => {
        if (!token) return null;
        if (token.startsWith("--") || token.startsWith("/*")) {
          return <span key={i} className="text-slate-500 italic">{token}</span>;
        }
        if (token.startsWith("'")) {
          return <span key={i} className="text-emerald-400">{token}</span>;
        }
        if (SQL_KEYWORDS.has(token.toUpperCase())) {
          return <span key={i} className="text-violet-400 font-medium">{token}</span>;
        }
        if (/^\d+(\.\d+)?$/.test(token)) {
          return <span key={i} className="text-amber-400">{token}</span>;
        }
        if (/^[,;()[\]]$/.test(token)) {
          return <span key={i} className="text-slate-400">{token}</span>;
        }
        return <span key={i}>{token}</span>;
      })}
    </>
  );
}
