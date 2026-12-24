import { useEffect, useRef } from "react";
import { editor } from "monaco-editor/editor";
import "monaco-editor/languages/definitions/html/register";
import "monaco-editor/languages/definitions/css/register";
import "monaco-editor/languages/definitions/javascript/register";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
Object.assign(globalThis, {
  MonacoEnvironment: { getWorker: () => new EditorWorker() },
});
export default function CodeEditor({
  value,
  language,
  change,
}: {
  value: string;
  language: string;
  change: (v: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const update = useRef(change);
  update.current = change;
  useEffect(() => {
    const instance = editor.create(host.current!, {
      value,
      language,
      ariaLabel: "Custom code",
      automaticLayout: true,
      wordWrap: "on",
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fontSize: 14,
      theme: "vs-dark",
      tabSize: 2,
      tabFocusMode: true,
      links: false,
      contextmenu: false,
      stickyScroll: { enabled: false },
    });
    const listener = instance.onDidChangeModelContent(() =>
      update.current(instance.getValue()),
    );
    return () => {
      listener.dispose();
      instance.dispose();
    };
  }, []);
  return <div className="flow-source" ref={host} />;
}
