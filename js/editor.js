// CodeMirror 6 T-SQL editor — imports from local self-hosted bundle
// to avoid the "multiple @codemirror/state instances" CDN issue.
import {
  EditorView,
  basicSetup,
  EditorState,
  sql,
  MSSQL,
  oneDark,
  keymap,
  defaultKeymap,
  historyKeymap,
} from "./codemirror-bundle.js";

let editorView = null;
let dotnetRef = null;

window.SqlEditor = {
  init(containerId, initialValue, dotnetObjRef) {
    const container = document.getElementById(containerId);
    if (!container || editorView) return;
    dotnetRef = dotnetObjRef;

    const updateListener = EditorView.updateListener.of(update => {
      if (update.docChanged && dotnetRef) {
        dotnetRef.invokeMethodAsync("OnEditorChanged", update.state.doc.toString());
      }
    });

    const state = EditorState.create({
      doc: initialValue || "",
      extensions: [
        basicSetup,
        sql({ dialect: MSSQL }),
        oneDark,
        updateListener,
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.theme({
          "&": {
            height: "100%",
            fontSize: "13.5px",
            fontFamily: "'Cascadia Code','Fira Code','Consolas','Monaco',monospace",
            backgroundColor: "#0f1117",
          },
          ".cm-scroller": { overflow: "auto", fontFamily: "inherit" },
          ".cm-content": { caretColor: "#58a6ff", padding: "12px 0" },
          ".cm-line": { padding: "0 16px" },
          ".cm-focused .cm-cursor": { borderLeftColor: "#58a6ff" },
          ".cm-gutters": {
            backgroundColor: "#0f1117",
            borderRight: "1px solid #30363d",
            color: "#484f58",
          },
          ".cm-activeLineGutter": { backgroundColor: "#161b22" },
          ".cm-activeLine": { backgroundColor: "rgba(88,166,255,0.04)" },
          ".cm-selectionBackground, ::selection": {
            backgroundColor: "#264f78 !important",
          },
          ".cm-matchingBracket": {
            backgroundColor: "rgba(88,166,255,0.2)",
            outline: "1px solid #58a6ff",
          },
        }),
      ],
    });

    editorView = new EditorView({ state, parent: container });
  },

  getValue() {
    return editorView ? editorView.state.doc.toString() : "";
  },

  setValue(value) {
    if (!editorView) return;
    editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: value },
    });
  },

  focus() {
    if (editorView) editorView.focus();
  },
};
