"use client";

import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/editor/edcore.main";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";
import { DOOMSDAY_PALETTE, rgbToHex } from "@/config/tokens";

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

const dark = DOOMSDAY_PALETTE.dark;
const light = DOOMSDAY_PALETTE.light;

monaco.editor.defineTheme("quro-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "", foreground: rgbToHex(dark.fg, false) },
    { token: "comment", foreground: rgbToHex(dark.muted, false), fontStyle: "italic" },
    { token: "comment.sql", foreground: rgbToHex(dark.muted, false), fontStyle: "italic" },
    { token: "keyword", foreground: rgbToHex(dark.green, false), fontStyle: "bold" },
    { token: "keyword.sql", foreground: rgbToHex(dark.green, false), fontStyle: "bold" },
    { token: "string", foreground: rgbToHex(dark.goldInk, false) },
    { token: "string.sql", foreground: rgbToHex(dark.goldInk, false) },
    { token: "number", foreground: rgbToHex(dark.goldInk, false) },
    { token: "number.sql", foreground: rgbToHex(dark.goldInk, false) },
    { token: "predefined", foreground: rgbToHex(dark.steel, false) },
    { token: "predefined.sql", foreground: rgbToHex(dark.steel, false) },
    { token: "type", foreground: rgbToHex(dark.steel, false) },
    { token: "type.sql", foreground: rgbToHex(dark.steel, false) },
    { token: "operator", foreground: rgbToHex(dark.fg, false) },
    { token: "operator.sql", foreground: rgbToHex(dark.fg, false) },
  ],
  colors: {
    "editor.background": rgbToHex(dark.bg),
    "editor.foreground": rgbToHex(dark.fg),
    "editorLineNumber.foreground": rgbToHex(dark.steel),
    "editorLineNumber.activeForeground": rgbToHex(dark.green),
    "editorCursor.foreground": rgbToHex(dark.green),
    "editor.lineHighlightBackground": rgbToHex(dark.surface),
    "editor.selectionBackground": `${rgbToHex(dark.green)}38`,
  },
});

monaco.editor.defineTheme("quro-light", {
  base: "vs",
  inherit: true,
  rules: [
    { token: "", foreground: rgbToHex(light.fg, false) },
    { token: "comment", foreground: rgbToHex(light.muted, false), fontStyle: "italic" },
    { token: "comment.sql", foreground: rgbToHex(light.muted, false), fontStyle: "italic" },
    { token: "keyword", foreground: rgbToHex(light.green, false), fontStyle: "bold" },
    { token: "keyword.sql", foreground: rgbToHex(light.green, false), fontStyle: "bold" },
    { token: "operator", foreground: rgbToHex(light.fg, false) },
    { token: "operator.sql", foreground: rgbToHex(light.fg, false) },
    { token: "delimiter", foreground: rgbToHex(light.fg, false) },
    { token: "delimiter.sql", foreground: rgbToHex(light.fg, false) },
    { token: "identifier", foreground: rgbToHex(light.fg, false) },
    { token: "identifier.sql", foreground: rgbToHex(light.fg, false) },
    { token: "predefined", foreground: rgbToHex(light.greenDeep, false) },
    { token: "predefined.sql", foreground: rgbToHex(light.greenDeep, false) },
    { token: "type", foreground: rgbToHex(light.greenDeep, false) },
    { token: "type.sql", foreground: rgbToHex(light.greenDeep, false) },
    { token: "string", foreground: rgbToHex(light.goldInk, false) },
    { token: "string.sql", foreground: rgbToHex(light.goldInk, false) },
    { token: "number", foreground: rgbToHex(light.goldInk, false) },
    { token: "number.sql", foreground: rgbToHex(light.goldInk, false) },
  ],
  colors: {
    "editor.background": rgbToHex(light.bg),
    "editor.foreground": rgbToHex(light.fg),
    "editorLineNumber.foreground": rgbToHex(light.steel),
    "editorLineNumber.activeForeground": rgbToHex(light.green),
    "editorCursor.foreground": rgbToHex(light.green),
    "editor.lineHighlightBackground": rgbToHex(light.surface2),
    "editor.selectionBackground": `${rgbToHex(light.green)}28`,
  },
});

export default Editor;
