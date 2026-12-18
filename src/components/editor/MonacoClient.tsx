"use client";

import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/edcore.main";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";

if (
  typeof window !== "undefined" &&
  !(window as unknown as Record<string, unknown>).MonacoEnvironment
) {
  (window as unknown as Record<string, unknown>).MonacoEnvironment = {
    getWorker() {
      return new Worker(
        new URL("monaco-editor/esm/vs/editor/editor.worker", import.meta.url)
      );
    },
  };
}

loader.config({ monaco });

// Register WCAG AA brand-aligned themes using only Quro's signature palette
monaco.editor.defineTheme("quro-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "comment", foreground: "F2F4F1", fontStyle: "italic" },
    { token: "comment.sql", foreground: "F2F4F1", fontStyle: "italic" },
    { token: "keyword", foreground: "FFC928", fontStyle: "bold" },
    { token: "keyword.sql", foreground: "FFC928", fontStyle: "bold" },
  ],
  colors: {
    "editor.background": "#1C1020",
    "editor.foreground": "#F2F4F1",
  },
});

monaco.editor.defineTheme("quro-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "", foreground: "1C1020" },
    { token: "comment", foreground: "374151", fontStyle: "italic" },
    { token: "comment.sql", foreground: "374151", fontStyle: "italic" },
    { token: "keyword", foreground: "1C1020", fontStyle: "bold" },
    { token: "keyword.sql", foreground: "1C1020", fontStyle: "bold" },
    { token: "operator", foreground: "1C1020" },
    { token: "operator.sql", foreground: "1C1020" },
    { token: "delimiter", foreground: "1C1020" },
    { token: "delimiter.sql", foreground: "1C1020" },
    { token: "identifier", foreground: "1C1020" },
    { token: "identifier.sql", foreground: "1C1020" },
    { token: "predefined", foreground: "5B21B6" },
    { token: "predefined.sql", foreground: "5B21B6" },
    { token: "type", foreground: "5B21B6" },
    { token: "type.sql", foreground: "5B21B6" },
    { token: "string", foreground: "14532D" },
    { token: "string.sql", foreground: "14532D" },
    { token: "number", foreground: "1E40AF" },
    { token: "number.sql", foreground: "1E40AF" },
  ],
  colors: {
    "editor.background": "#F2F4F1",
    "editor.foreground": "#1C1020",
  },
});

export default Editor;
