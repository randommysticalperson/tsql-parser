// CodeMirror 6 T-SQL editor interop
// Loaded via <script type="module"> in index.html

import { EditorView, basicSetup } from "https://esm.sh/codemirror@6.0.1";
import { sql, MSSQL } from "https://esm.sh/@codemirror/lang-sql@6.8.0";
import { oneDark } from "https://esm.sh/@codemirror/theme-one-dark@6.1.2";
import { EditorState } from "https://esm.sh/@codemirror/state@6.4.1";
import { keymap } from "https://esm.sh/@codemirror/view@6.35.3";
import { defaultKeymap, historyKeymap } from "https://esm.sh/@codemirror/commands@6.7.1";

let editorView = null;
let dotnetRef = null;

window.SqlEditor = {
    init(containerId, initialValue, dotnetObjRef) {
        const container = document.getElementById(containerId);
        if (!container) return;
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
                sql({ dialect: MSSQL, upperCaseKeywords: false }),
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
                    ".cm-scroller": {
                        overflow: "auto",
                        fontFamily: "inherit",
                    },
                    ".cm-content": {
                        caretColor: "#58a6ff",
                        padding: "12px 0",
                    },
                    ".cm-line": {
                        padding: "0 16px",
                    },
                    ".cm-focused .cm-cursor": {
                        borderLeftColor: "#58a6ff",
                    },
                    ".cm-gutters": {
                        backgroundColor: "#0f1117",
                        borderRight: "1px solid #30363d",
                        color: "#484f58",
                    },
                    ".cm-activeLineGutter": {
                        backgroundColor: "#161b22",
                    },
                    ".cm-activeLine": {
                        backgroundColor: "rgba(88,166,255,0.04)",
                    },
                    ".cm-selectionBackground, ::selection": {
                        backgroundColor: "#264f78 !important",
                    },
                    ".cm-matchingBracket": {
                        backgroundColor: "rgba(88,166,255,0.2)",
                        outline: "1px solid #58a6ff",
                    },
                    // Override one-dark keyword color to accent blue
                    ".tok-keyword": { color: "#58a6ff", fontWeight: "600" },
                    ".tok-string":  { color: "#3fb950" },
                    ".tok-number":  { color: "#bc8cff" },
                    ".tok-comment": { color: "#8b949e", fontStyle: "italic" },
                    ".tok-typeName": { color: "#ffa657" },
                    ".tok-name":    { color: "#e6edf3" },
                    ".tok-operator": { color: "#d29922" },
                    ".tok-punctuation": { color: "#d29922" },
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
            changes: { from: 0, to: editorView.state.doc.length, insert: value }
        });
    },

    focus() {
        if (editorView) editorView.focus();
    }
};
