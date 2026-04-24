import { Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export interface FormatOptionsState {
  keywordCasing: "uppercase" | "lowercase";
  indentSize: number;
  newLineBeforeFromClause: boolean;
  newLineBeforeWhereClause: boolean;
  newLineBeforeOrderByClause: boolean;
  newLineBeforeGroupByClause: boolean;
  newLineBeforeHavingClause: boolean;
  alignClauseBodies: boolean;
  includeSemicolons: boolean;
}

export const DEFAULT_FORMAT_OPTIONS: FormatOptionsState = {
  keywordCasing: "uppercase",
  indentSize: 4,
  newLineBeforeFromClause: true,
  newLineBeforeWhereClause: true,
  newLineBeforeOrderByClause: true,
  newLineBeforeGroupByClause: true,
  newLineBeforeHavingClause: true,
  alignClauseBodies: true,
  includeSemicolons: false,
};

interface FormatOptionsProps {
  options: FormatOptionsState;
  onChange: (options: FormatOptionsState) => void;
}

export function FormatOptions({ options, onChange }: FormatOptionsProps) {
  const update = (key: keyof FormatOptionsState, value: any) => {
    onChange({ ...options, [key]: value });
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="gap-2 border-border bg-transparent hover:bg-accent text-muted-foreground hover:text-foreground h-8"
        >
          <Settings2 className="w-3.5 h-3.5" />
          Format Options
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-72 bg-popover border-border p-4"
        align="end"
      >
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <Settings2 className="w-3.5 h-3.5 text-primary" />
              Formatter Settings
            </h4>
          </div>

          {/* Keyword casing */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Keyword Casing</Label>
            <div className="flex gap-2">
              {(["uppercase", "lowercase"] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => update("keywordCasing", c)}
                  className={cn(
                    "flex-1 text-xs py-1.5 rounded border transition-colors font-mono",
                    options.keywordCasing === c
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "text-muted-foreground border-border hover:border-muted-foreground/40"
                  )}
                >
                  {c === "uppercase" ? "SELECT" : "select"}
                </button>
              ))}
            </div>
          </div>

          {/* Indent size */}
          <div>
            <Label className="text-xs text-muted-foreground mb-2 block">Indent Size</Label>
            <div className="flex gap-2">
              {[2, 4, 8].map((size) => (
                <button
                  key={size}
                  onClick={() => update("indentSize", size)}
                  className={cn(
                    "flex-1 text-xs py-1.5 rounded border transition-colors",
                    options.indentSize === size
                      ? "bg-primary/20 text-primary border-primary/40"
                      : "text-muted-foreground border-border hover:border-muted-foreground/40"
                  )}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Toggle options */}
          <div className="space-y-3">
            {[
              { key: "newLineBeforeFromClause", label: "New line before FROM" },
              { key: "newLineBeforeWhereClause", label: "New line before WHERE" },
              { key: "newLineBeforeOrderByClause", label: "New line before ORDER BY" },
              { key: "newLineBeforeGroupByClause", label: "New line before GROUP BY" },
              { key: "alignClauseBodies", label: "Align clause bodies" },
              { key: "includeSemicolons", label: "Include semicolons" },
            ].map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between">
                <Label className="text-xs text-foreground/80 cursor-pointer">{label}</Label>
                <Switch
                  checked={options[key as keyof FormatOptionsState] as boolean}
                  onCheckedChange={(v) => update(key as keyof FormatOptionsState, v)}
                  className="scale-75"
                />
              </div>
            ))}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
