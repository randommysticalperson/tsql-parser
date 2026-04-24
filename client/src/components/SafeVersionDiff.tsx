import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Copy, Check, ShieldAlert, ShieldCheck, ArrowLeftRight } from "lucide-react";
import { computeDiff, DANGEROUS_SQL, SAFE_SQL, type DiffLine } from "@/lib/safeRewrite";
import { toast } from "sonner";

interface SafeVersionDiffProps {
  open: boolean;
  onClose: () => void;
  /** Called when user clicks "Use Safe Version" — loads safe SQL into editor */
  onUseSafe?: (sql: string) => void;
}

function copyToClipboard(text: string, label: string) {
  navigator.clipboard.writeText(text).then(() => {
    toast.success(`${label} copied to clipboard`);
  });
}

/** Render a single diff line with appropriate styling */
function DiffLineRow({ line, showLineNos }: { line: DiffLine; showLineNos: boolean }) {
  if (line.type === "separator") {
    return (
      <div className="flex items-center gap-2 px-4 py-1 bg-zinc-800/40 border-y border-zinc-700/30">
        <span className="text-zinc-500 text-xs font-mono select-none">···</span>
      </div>
    );
  }

  const bg =
    line.type === "removed"
      ? "bg-red-950/40 border-l-2 border-red-500/60"
      : line.type === "added"
        ? "bg-green-950/40 border-l-2 border-green-500/60"
        : "border-l-2 border-transparent";

  const textColor =
    line.type === "removed"
      ? "text-red-200"
      : line.type === "added"
        ? "text-green-200"
        : "text-zinc-300";

  const prefix =
    line.type === "removed" ? "−" : line.type === "added" ? "+" : " ";

  const prefixColor =
    line.type === "removed"
      ? "text-red-400 font-bold"
      : line.type === "added"
        ? "text-green-400 font-bold"
        : "text-zinc-600";

  const lineNo = line.type === "removed" ? line.lineNo : line.type === "added" ? line.safeLineNo : line.lineNo;

  return (
    <div className={`flex items-start gap-0 font-mono text-xs leading-5 ${bg}`}>
      {showLineNos && (
        <span className="w-10 shrink-0 text-right pr-3 text-zinc-600 select-none py-0.5">
          {lineNo ?? ""}
        </span>
      )}
      <span className={`w-4 shrink-0 text-center select-none py-0.5 ${prefixColor}`}>
        {prefix}
      </span>
      <span className={`flex-1 px-2 py-0.5 whitespace-pre-wrap break-all ${textColor}`}>
        {line.text || "\u00a0"}
      </span>
    </div>
  );
}

/** Unified diff view */
function UnifiedDiff({ lines }: { lines: DiffLine[] }) {
  const [showLineNos, setShowLineNos] = useState(true);
  const removed = lines.filter((l) => l.type === "removed").length;
  const added = lines.filter((l) => l.type === "added").length;

  return (
    <div className="flex flex-col h-full">
      {/* Diff stats bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-700/50 bg-zinc-900/60 shrink-0">
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="text-red-400 border-red-500/40 bg-red-950/30 text-xs">
            −{removed} removed
          </Badge>
          <Badge variant="outline" className="text-green-400 border-green-500/40 bg-green-950/30 text-xs">
            +{added} added
          </Badge>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-zinc-400 hover:text-zinc-200 text-xs h-6 px-2"
          onClick={() => setShowLineNos((v) => !v)}
        >
          {showLineNos ? "Hide" : "Show"} line nos.
        </Button>
      </div>

      <ScrollArea className="flex-1 min-h-0">
        <div className="py-1">
          {lines.map((line, idx) => (
            <DiffLineRow key={idx} line={line} showLineNos={showLineNos} />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}

/** Side-by-side split view */
function SplitDiff({ lines }: { lines: DiffLine[] }) {
  const leftLines: DiffLine[] = [];
  const rightLines: DiffLine[] = [];

  // Pair up removed/added lines; context goes to both sides
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.type === "separator") {
      leftLines.push(line);
      rightLines.push(line);
      i++;
    } else if (line.type === "context") {
      leftLines.push(line);
      rightLines.push({ ...line });
      i++;
    } else if (line.type === "removed") {
      // Look ahead for a matching "added"
      const next = lines[i + 1];
      if (next && next.type === "added") {
        leftLines.push(line);
        rightLines.push(next);
        i += 2;
      } else {
        leftLines.push(line);
        rightLines.push({ type: "context", lineNo: null, safeLineNo: null, text: "" });
        i++;
      }
    } else if (line.type === "added") {
      leftLines.push({ type: "context", lineNo: null, safeLineNo: null, text: "" });
      rightLines.push(line);
      i++;
    } else {
      i++;
    }
  }

  return (
    <div className="flex h-full min-h-0 divide-x divide-zinc-700/50">
      {/* Left: dangerous */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-red-950/20 border-b border-zinc-700/50 shrink-0">
          <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
          <span className="text-red-300 text-xs font-medium">Dangerous (concatenated)</span>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <div className="py-1">
            {leftLines.map((line, idx) => (
              <DiffLineRow key={idx} line={line} showLineNos={false} />
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Right: safe */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-green-950/20 border-b border-zinc-700/50 shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-green-400 shrink-0" />
          <span className="text-green-300 text-xs font-medium">Safe (sp_executesql)</span>
        </div>
        <ScrollArea className="flex-1 min-h-0">
          <div className="py-1">
            {rightLines.map((line, idx) => (
              <DiffLineRow key={idx} line={line} showLineNos={false} />
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

export function SafeVersionDiff({ open, onClose, onUseSafe }: SafeVersionDiffProps) {
  const [copiedDangerous, setCopiedDangerous] = useState(false);
  const [copiedSafe, setCopiedSafe] = useState(false);

  const diffLines = computeDiff(DANGEROUS_SQL, SAFE_SQL);

  function handleCopy(text: string, which: "dangerous" | "safe") {
    navigator.clipboard.writeText(text).then(() => {
      if (which === "dangerous") {
        setCopiedDangerous(true);
        setTimeout(() => setCopiedDangerous(false), 2000);
      } else {
        setCopiedSafe(true);
        setTimeout(() => setCopiedSafe(false), 2000);
      }
      toast.success(`${which === "safe" ? "Safe" : "Dangerous"} SQL copied`);
    });
  }

  function handleUseSafe() {
    onUseSafe?.(SAFE_SQL);
    onClose();
    toast.success("Safe version loaded into editor");
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className="max-w-5xl w-[95vw] h-[85vh] flex flex-col p-0 gap-0 bg-zinc-900 border-zinc-700/60"
        style={{ maxHeight: "85vh" }}
      >
        {/* Header */}
        <DialogHeader className="px-5 pt-5 pb-3 shrink-0 border-b border-zinc-700/50">
          <div className="flex items-start justify-between gap-4">
            <div>
              <DialogTitle className="text-zinc-100 text-base font-semibold flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-amber-400" />
                Safe Version Diff
              </DialogTitle>
              <p className="text-zinc-400 text-xs mt-1 leading-relaxed">
                The left side shows the dangerous concatenated SQL. The right side shows the exact same
                logic rewritten with{" "}
                <code className="text-amber-300 bg-zinc-800 px-1 rounded text-[11px]">sp_executesql</code>{" "}
                typed parameters — structurally immune to injection.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="ghost"
                size="sm"
                className="text-red-400 hover:text-red-300 hover:bg-red-950/30 text-xs h-7 px-2 gap-1"
                onClick={() => handleCopy(DANGEROUS_SQL, "dangerous")}
              >
                {copiedDangerous ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                Copy dangerous
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-green-400 hover:text-green-300 hover:bg-green-950/30 text-xs h-7 px-2 gap-1"
                onClick={() => handleCopy(SAFE_SQL, "safe")}
              >
                {copiedSafe ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                Copy safe
              </Button>
              {onUseSafe && (
                <Button
                  size="sm"
                  className="bg-green-700 hover:bg-green-600 text-white text-xs h-7 px-3 gap-1"
                  onClick={handleUseSafe}
                >
                  <ShieldCheck className="w-3 h-3" />
                  Use safe version
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        {/* Diff tabs */}
        <Tabs defaultValue="split" className="flex flex-col flex-1 min-h-0">
          <div className="px-5 pt-2 pb-0 shrink-0">
            <TabsList className="bg-zinc-800/60 h-7">
              <TabsTrigger value="split" className="text-xs h-6 px-3">
                Split view
              </TabsTrigger>
              <TabsTrigger value="unified" className="text-xs h-6 px-3">
                Unified diff
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="split" className="flex-1 min-h-0 m-0 px-0 pb-0 mt-2">
            <SplitDiff lines={diffLines} />
          </TabsContent>

          <TabsContent value="unified" className="flex-1 min-h-0 m-0 px-0 pb-0 mt-2">
            <UnifiedDiff lines={diffLines} />
          </TabsContent>
        </Tabs>

        {/* Footer legend */}
        <div className="flex items-center gap-4 px-5 py-2.5 border-t border-zinc-700/50 bg-zinc-900/80 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-red-950/60 border border-red-500/40 inline-block" />
            <span className="text-zinc-500 text-xs">Removed (dangerous)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-green-950/60 border border-green-500/40 inline-block" />
            <span className="text-zinc-500 text-xs">Added (safe)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-zinc-800/60 border border-zinc-600/40 inline-block" />
            <span className="text-zinc-500 text-xs">Unchanged context</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
