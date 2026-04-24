import { useEffect, useRef, useImperativeHandle, forwardRef } from "react";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { sql, MSSQL } from "@codemirror/lang-sql";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  syntaxHighlighting,
  defaultHighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
} from "@codemirror/language";
import { lintGutter, linter, type Diagnostic, setDiagnostics } from "@codemirror/lint";

export interface ParseError {
  line: number;
  column: number;
  message: string;
}

export interface SqlEditorHandle {
  jumpToLine: (line: number, column?: number) => void;
}

interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onParse?: () => void;
  errors?: ParseError[];
  readOnly?: boolean;
  height?: string;
}

const themeExtension = EditorView.theme(
  {
    "&": {
      backgroundColor: "oklch(0.115 0.008 250)",
      color: "oklch(0.92 0.008 250)",
      height: "100%",
    },
    ".cm-content": {
      caretColor: "oklch(0.62 0.20 255)",
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: "13px",
      lineHeight: "1.65",
      padding: "8px 0",
    },
    ".cm-gutters": {
      backgroundColor: "oklch(0.135 0.008 250)",
      borderRight: "1px solid oklch(0.22 0.008 250)",
      color: "oklch(0.38 0.008 250)",
      minWidth: "48px",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 8px 0 4px",
      minWidth: "40px",
      textAlign: "right",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "oklch(0.175 0.008 250)",
      color: "oklch(0.55 0.008 250)",
    },
    ".cm-activeLine": {
      backgroundColor: "oklch(0.155 0.008 250)",
    },
    ".cm-selectionBackground": {
      backgroundColor: "oklch(0.62 0.20 255 / 0.22) !important",
    },
    "&.cm-focused .cm-selectionBackground": {
      backgroundColor: "oklch(0.62 0.20 255 / 0.28) !important",
    },
    ".cm-matchingBracket": {
      backgroundColor: "oklch(0.62 0.20 255 / 0.22)",
      outline: "1px solid oklch(0.62 0.20 255 / 0.5)",
    },
    ".cm-cursor": {
      borderLeftColor: "oklch(0.62 0.20 255)",
      borderLeftWidth: "2px",
    },
    ".cm-foldGutter": { width: "14px" },
    ".cm-foldPlaceholder": {
      backgroundColor: "oklch(0.22 0.008 250)",
      border: "1px solid oklch(0.30 0.008 250)",
      color: "oklch(0.55 0.008 250)",
      borderRadius: "3px",
      padding: "0 4px",
      margin: "0 2px",
    },
    ".cm-lintRange-error": {
      backgroundImage:
        "url(\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='6' height='3'><path d='m0 2.5 l2 -1.5 l2 1.5 l2 -1.5' stroke='%23f87171' fill='none' stroke-width='1.2'/></svg>\")",
      backgroundRepeat: "repeat-x",
      backgroundPosition: "bottom",
    },
    ".cm-diagnostic-error": {
      borderLeft: "3px solid oklch(0.58 0.22 25)",
      paddingLeft: "4px",
    },
  },
  { dark: true }
);

export const SqlEditor = forwardRef<SqlEditorHandle, SqlEditorProps>(
  function SqlEditor(
    { value, onChange, onParse, errors = [], readOnly = false, height = "100%" },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const onChangeRef = useRef(onChange);
    const onParseRef = useRef(onParse);

    useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
    useEffect(() => { onParseRef.current = onParse; }, [onParse]);

    // Expose jumpToLine via ref
    useImperativeHandle(ref, () => ({
      jumpToLine(line: number, column = 1) {
        const view = viewRef.current;
        if (!view) return;
        const doc = view.state.doc;
        const lineObj = doc.line(Math.min(line, doc.lines));
        const pos = lineObj.from + Math.max(0, column - 1);
        view.dispatch({
          selection: { anchor: pos, head: pos },
          scrollIntoView: true,
          effects: EditorView.scrollIntoView(pos, { y: "center" }),
        });
        view.focus();
      },
    }));

    useEffect(() => {
      if (!containerRef.current) return;

      const parseKeymap = keymap.of([
        {
          key: "Ctrl-Enter",
          run: () => { onParseRef.current?.(); return true; },
        },
        {
          key: "Mod-Enter",
          run: () => { onParseRef.current?.(); return true; },
        },
      ]);

      // Empty linter — diagnostics are pushed externally
      const emptyLinter = linter(() => []);

      const state = EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          history(),
          bracketMatching(),
          foldGutter(),
          lintGutter(),
          emptyLinter,
          sql({ dialect: MSSQL }),
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          themeExtension,
          parseKeymap,
          keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, indentWithTab]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              onChangeRef.current(update.state.doc.toString());
            }
          }),
          EditorView.editable.of(!readOnly),
          EditorView.lineWrapping,
          EditorState.tabSize.of(4),
        ],
      });

      const view = new EditorView({ state, parent: containerRef.current });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, []); // Create once

    // Sync external value changes (e.g. loading snippets)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== value) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      }
    }, [value]);

    // Push parse error diagnostics into CodeMirror
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;

      const diagnostics: Diagnostic[] = errors
        .map((err) => {
          const doc = view.state.doc;
          const lineNum = Math.max(1, Math.min(err.line, doc.lines));
          const lineObj = doc.line(lineNum);
          const from = lineObj.from + Math.max(0, (err.column || 1) - 1);
          const to = Math.min(from + 1, lineObj.to);
          return {
            from,
            to,
            severity: "error" as const,
            message: err.message,
          };
        });

      view.dispatch(setDiagnostics(view.state, diagnostics));
    }, [errors]);

    return (
      <div
        ref={containerRef}
        style={{ height }}
        className="overflow-hidden"
      />
    );
  }
);
