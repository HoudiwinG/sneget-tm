'use client';

import { useEffect } from 'react';
import { useEditor, EditorContent, Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Link from '@tiptap/extension-link';
import { Markdown } from 'tiptap-markdown';
import { Mark, mergeAttributes, InputRule } from '@tiptap/core';

const WikiLink = Mark.create({
  name: 'wikiLink',
  inclusive: false,
  parseHTML() {
    return [{ tag: 'span[data-wikilink]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-wikilink': 'true',
        class: 'wikilink',
      }),
      0,
    ];
  },
  addInputRules() {
    return [
      new InputRule({
        find: /\[\[([^\]]+)\]\]$/,
        handler: ({ range, match, chain }) => {
          const title = match[1];
          const text = `[[${title}]]`;
          chain()
            .deleteRange(range)
            .insertContentAt(range.from, {
              type: 'text',
              text,
              marks: [{ type: this.name }],
            })
            .run();
        },
      }),
    ];
  },
});

function getMarkdown(editor: Editor): string {
  const storage = editor.storage as {
    markdown?: { getMarkdown: () => string };
  };
  return storage.markdown?.getMarkdown() || '';
}

interface Props {
  value: string;
  onChange: (markdown: string) => void;
  onWikiLink?: (title: string) => void;
}

export function MarkdownEditor({ value, onChange, onWikiLink }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: 'Пишите заметку… Поддерживаются [[вики-ссылки]]',
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Link.configure({ openOnClick: false }),
      WikiLink,
      Markdown.configure({
        html: false,
        transformPastedText: true,
        transformCopiedText: true,
      }),
    ],
    content: value,
    onUpdate: ({ editor: ed }) => {
      onChange(getMarkdown(ed));
    },
  });

  useEffect(() => {
    if (!editor) return;
    const current = getMarkdown(editor);
    if (current !== value) {
      editor.commands.setContent(value);
    }
  }, [value, editor]);

  useEffect(() => {
    if (!editor || !onWikiLink) return;
    const dom = editor.view.dom;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const wikiEl = target.closest('.wikilink');
      if (wikiEl?.textContent) {
        const match = wikiEl.textContent.match(/\[\[(.+)\]\]/);
        if (match) {
          onWikiLink(match[1]);
          return;
        }
      }
      // Fallback: plain [[Title]] text in paragraph
      const raw = target.textContent || '';
      const m = raw.match(/\[\[([^\]]+)\]\]/);
      if (m) onWikiLink(m[1]);
    };
    dom.addEventListener('click', handler);
    return () => dom.removeEventListener('click', handler);
  }, [editor, onWikiLink]);

  if (!editor) return null;

  return (
    <div className="editor-wrap">
      <div className="editor-toolbar">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          B
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          I
        </button>
        <button
          type="button"
          onClick={() =>
            editor.chain().focus().toggleHeading({ level: 2 }).run()
          }
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          Список
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          Чеклист
        </button>
        <button
          type="button"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertContent('[[название заметки]]')
              .run()
          }
        >
          [[ссылка]]
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
