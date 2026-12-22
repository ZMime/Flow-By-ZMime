import { useEffect, useRef } from "react";
import type { Block } from "../../packages/engine";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
export default function Rich({
  block,
  update,
}: {
  block: Block;
  update: (b: Partial<Block>) => void;
}) {
  const callback = useRef(update);
  callback.current = update;
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        link: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        codeBlock: false,
        blockquote: false,
        horizontalRule: false,
        hardBreak: false,
        trailingNode: false,
      }),
    ],
    content: block.rich,
    onUpdate: ({ editor }) =>
      callback.current({ rich: editor.getJSON() as Block["rich"] }),
  });
  useEffect(() => {
    if (!editor) return;
    const content = block.rich ?? {
      type: "doc",
      content: [{ type: "paragraph" }],
    };
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(content))
      editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, block.rich]);
  return (
    <>
      {editor && (
        <div className="row">
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            Bold
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            Italic
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </>
  );
}
