'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { MarkdownEditor } from '@/components/MarkdownEditor';
import { api } from '@/lib/api';
import { NoteDto } from '@snegpm/shared';

export default function NotesPage() {
  const [notes, setNotes] = useState<NoteDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const selected = useMemo(
    () => notes.find((n) => n.id === selectedId) || null,
    [notes, selectedId],
  );

  const load = useCallback(async () => {
    const items = await api.get<NoteDto[]>('/notes');
    setNotes(items);
    if (!selectedId && items[0]) {
      setSelectedId(items[0].id);
      setTitle(items[0].title);
      setDraft(items[0].markdown);
    }
  }, [selectedId]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    setTitle(selected.title);
    setDraft(selected.markdown);
  }, [selected?.id]);

  useEffect(() => {
    if (!selected) return;
    if (draft === selected.markdown && title === selected.title) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        const updated = await api.patch<NoteDto>(`/notes/${selected.id}`, {
          title,
          markdown: draft,
        });
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setMessage('Сохранено');
      } catch (e) {
        setMessage(e instanceof Error ? e.message : 'Ошибка сохранения');
      } finally {
        setSaving(false);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [draft, title, selected]);

  async function createNote() {
    const note = await api.post<NoteDto>('/notes', {
      title: `Заметка ${notes.length + 1}`,
      markdown: `# Заметка ${notes.length + 1}\n\n`,
    });
    setNotes((prev) => [note, ...prev]);
    setSelectedId(note.id);
  }

  async function removeNote() {
    if (!selected) return;
    if (!confirm('Удалить заметку?')) return;
    await api.delete(`/notes/${selected.id}`);
    const rest = notes.filter((n) => n.id !== selected.id);
    setNotes(rest);
    setSelectedId(rest[0]?.id || null);
  }

  async function openWikiLink(targetTitle: string) {
    let note = notes.find(
      (n) => n.title.toLowerCase() === targetTitle.toLowerCase(),
    );
    if (!note) {
      note = await api.post<NoteDto>('/notes', {
        title: targetTitle,
        markdown: `# ${targetTitle}\n\n`,
      });
      setNotes((prev) => [note!, ...prev]);
    }
    setSelectedId(note.id);
  }

  return (
    <AppShell>
      <h1 className="page-title">Заметки</h1>
      <p className="page-lead">
        Личное пространство в духе Obsidian: Markdown и ссылки [[между заметками]].
      </p>

      <div className="grid-2" style={{ gridTemplateColumns: '280px 1fr' }}>
        <aside className="panel stack">
          <button className="btn" onClick={createNote}>
            Новая заметка
          </button>
          <div className="note-tree stack">
            {notes.map((n) => (
              <button
                key={n.id}
                className={n.id === selectedId ? 'active' : ''}
                onClick={() => setSelectedId(n.id)}
              >
                {n.title}
              </button>
            ))}
            {!notes.length && <div className="muted">Пока пусто</div>}
          </div>
        </aside>

        <section className="panel stack">
          {selected ? (
            <>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <input
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{ maxWidth: 420 }}
                />
                <div className="row">
                  <span className="muted">
                    {saving ? 'Сохранение…' : message}
                  </span>
                  <button className="btn danger" onClick={removeNote}>
                    Удалить
                  </button>
                </div>
              </div>
              <MarkdownEditor
                value={draft}
                onChange={setDraft}
                onWikiLink={openWikiLink}
              />
            </>
          ) : (
            <p className="muted">Создайте первую заметку</p>
          )}
        </section>
      </div>
    </AppShell>
  );
}
