import { useState, useCallback, useMemo } from "react";
import { ChevronRight, ChevronDown, Braces, List, Code2, Hash } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AstNode {
  nodeType: string;
  propertyName?: string | null;
  startLine: number;
  startColumn: number;
  startOffset: number;
  fragmentLength: number;
  isList?: boolean;
  properties: Record<string, string | null | undefined>;
  children?: AstNode[] | null;
}

interface AstNodeProps {
  node: AstNode;
  depth: number;
  defaultExpanded?: boolean;
  expandAll?: boolean;
  collapseAll?: boolean;
}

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

function AstNodeRow({ node, depth, defaultExpanded = false, expandAll, collapseAll }: AstNodeProps) {
  const hasChildren = node.children && node.children.length > 0;
  const [isExpanded, setIsExpanded] = useState(defaultExpanded || depth < 2);

  const effectiveExpanded = expandAll ? true : collapseAll ? false : isExpanded;

  const significantProps = useMemo(() => {
    return Object.entries(node.properties).filter(([k, v]) => {
      if (!v) return false;
      if (v.startsWith("[")) return false; // Skip child references shown as children
      return true;
    }).slice(0, 5);
  }, [node.properties]);

  const toggle = useCallback(() => setIsExpanded((e) => !e), []);

  return (
    <div className="select-none">
      <div
        className={cn(
          "flex items-start gap-1.5 py-0.5 px-1 rounded group cursor-pointer",
          "hover:bg-white/5 transition-colors duration-75",
          depth === 0 && "bg-white/3"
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

        {/* Node type */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
          <span className={cn("font-mono text-xs font-medium", getNodeColor(node.nodeType))}>
            {node.propertyName ? (
              <>
                <span className="text-muted-foreground font-normal">{node.propertyName}: </span>
                {node.nodeType}
              </>
            ) : (
              node.nodeType
            )}
          </span>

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
        <div className="ast-children">
          {node.children!.map((child, i) => (
            <AstNodeRow
              key={i}
              node={child}
              depth={depth + 1}
              expandAll={expandAll}
              collapseAll={collapseAll}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface AstTreeViewProps {
  ast: AstNode | null;
  className?: string;
}

export function AstTreeView({ ast, className }: AstTreeViewProps) {
  const [expandAll, setExpandAll] = useState(false);
  const [collapseAll, setCollapseAll] = useState(false);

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
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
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

      {/* Tree */}
      <div className="flex-1 overflow-auto p-2 font-mono">
        <AstNodeRow
          node={ast}
          depth={0}
          defaultExpanded={true}
          expandAll={expandAll}
          collapseAll={collapseAll}
        />
      </div>
    </div>
  );
}
