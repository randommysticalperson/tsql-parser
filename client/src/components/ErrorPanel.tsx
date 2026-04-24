import { AlertCircle, CheckCircle2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ParseError {
  number: number;
  message: string;
  line: number;
  column: number;
  offset: number;
  severity: string;
}

interface ErrorPanelProps {
  errors: ParseError[];
  isSuccess: boolean;
  statementCount?: number;
  onErrorClick?: (error: ParseError) => void;
  className?: string;
}

export function ErrorPanel({ errors, isSuccess, statementCount, onErrorClick, className }: ErrorPanelProps) {
  if (errors.length === 0 && isSuccess) {
    return (
      <div className={cn("flex items-center gap-3 px-4 py-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5", className)}>
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <div>
          <p className="text-sm font-medium text-emerald-300">Parsed successfully</p>
          {statementCount !== undefined && (
            <p className="text-xs text-muted-foreground mt-0.5">
              {statementCount} statement{statementCount !== 1 ? "s" : ""} found
            </p>
          )}
        </div>
      </div>
    );
  }

  if (errors.length === 0) {
    return null;
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-2 mb-2">
        <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
        <span className="text-sm font-medium text-destructive">
          {errors.length} parse error{errors.length !== 1 ? "s" : ""}
        </span>
      </div>
      {errors.map((error, i) => (
        <div
          key={i}
          onClick={() => onErrorClick?.(error)}
          className={cn(
            "flex items-start gap-3 px-3 py-2.5 rounded-lg border",
            "border-destructive/20 bg-destructive/5",
            onErrorClick && "cursor-pointer hover:bg-destructive/10 transition-colors"
          )}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-destructive shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-foreground/90 leading-snug">{error.message}</p>
            <div className="flex items-center gap-3 mt-1">
              <span className="text-xs font-mono text-muted-foreground">
                Line {error.line}, Column {error.column}
              </span>
              {error.number > 0 && (
                <span className="text-xs text-muted-foreground/60">
                  SQL{error.number}
                </span>
              )}
              <span className={cn(
                "text-xs px-1.5 py-0.5 rounded border",
                error.severity === "Error"
                  ? "text-destructive border-destructive/30 bg-destructive/10"
                  : "text-amber-400 border-amber-500/30 bg-amber-500/10"
              )}>
                {error.severity}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
