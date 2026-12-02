'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  DeptTaskDto,
  TaskAttachmentDto,
  TaskMessageDto,
  TaskPriority,
} from '@snegpm/shared';
import { api } from '@/lib/api';
import { formatDateTime, priorityLabel } from '@/lib/labels';

type Tab = 'chat' | 'files';

export function TaskPanel({
  task,
  canAssign,
  onClose,
  onPriorityChange,
}: {
  task: DeptTaskDto;
  canAssign: boolean;
  onClose: () => void;
  onPriorityChange: (priority: TaskPriority) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>('chat');
  const [messages, setMessages] = useState<TaskMessageDto[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachmentDto[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [priority, setPriority] = useState(task.priority);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function reloadChat() {
    setMessages(await api.get<TaskMessageDto[]>(`/dept-tasks/${task.id}/messages`));
  }

  async function reloadFiles() {
    setAttachments(
      await api.get<TaskAttachmentDto[]>(`/dept-tasks/${task.id}/attachments`),
    );
  }

  useEffect(() => {
    setPriority(task.priority);
    reloadChat().catch(console.error);
    reloadFiles().catch(console.error);
    const timer = setInterval(() => {
      reloadChat().catch(() => undefined);
      reloadFiles().catch(() => undefined);
    }, 15000);
    return () => clearInterval(timer);
  }, [task.id, task.priority]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api.post(`/dept-tasks/${task.id}/messages`, { body: text.trim() });
      setText('');
      await reloadChat();
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile(file: File) {
    setBusy(true);
    try {
      await api.upload(`/dept-tasks/${task.id}/attachments`, file);
      await reloadFiles();
    } finally {
      setBusy(false);
    }
  }

  async function deleteFile(id: string) {
    if (!confirm('Удалить файл?')) return;
    await api.delete(`/dept-tasks/${task.id}/attachments/${id}`);
    await reloadFiles();
  }

  function formatSize(bytes: number) {
    if (bytes < 1024) return `${bytes} Б`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  }

  return (
    <div className="task-panel-overlay" onClick={onClose}>
      <aside className="task-panel" onClick={(e) => e.stopPropagation()}>
        <header className="task-panel-header">
          <div>
            <h2>{task.title}</h2>
            {canAssign ? (
              <label className="task-priority-edit">
                Приоритет:{' '}
                <select
                  value={priority}
                  onChange={async (e) => {
                    const next = e.target.value as TaskPriority;
                    setPriority(next);
                    await onPriorityChange(next);
                  }}
                >
                  <option value="low">{priorityLabel('low')}</option>
                  <option value="medium">{priorityLabel('medium')}</option>
                  <option value="high">{priorityLabel('high')}</option>
                </select>
              </label>
            ) : (
              <span className="muted">{priorityLabel(task.priority)}</span>
            )}
          </div>
          <button type="button" className="task-panel-close" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="task-panel-tabs">
          <button
            type="button"
            className={tab === 'chat' ? 'active' : ''}
            onClick={() => setTab('chat')}
          >
            Чат ({messages.length})
          </button>
          <button
            type="button"
            className={tab === 'files' ? 'active' : ''}
            onClick={() => setTab('files')}
          >
            Файлы ({attachments.length})
          </button>
        </div>

        {tab === 'chat' && (
          <div className="task-panel-chat">
            <div className="task-chat-messages">
              {!messages.length && (
                <p className="muted task-chat-empty">Сообщений пока нет</p>
              )}
              {messages.map((m) => (
                <div key={m.id} className="task-chat-message">
                  <div className="task-chat-meta">
                    <strong>{m.authorName}</strong>
                    <span className="muted">{formatDateTime(m.createdAt)}</span>
                  </div>
                  <div className="task-chat-body">{m.body}</div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form className="task-chat-form" onSubmit={sendMessage}>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Сообщение…"
                rows={2}
              />
              <button type="submit" className="btn-create" disabled={busy || !text.trim()}>
                Отправить
              </button>
            </form>
          </div>
        )}

        {tab === 'files' && (
          <div className="task-panel-files">
            <div className="task-files-toolbar">
              <input
                ref={fileInputRef}
                type="file"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadFile(file).catch(console.error);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn-create"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                Загрузить файл
              </button>
            </div>
            <ul className="task-files-list">
              {!attachments.length && (
                <li className="muted">Файлов пока нет</li>
              )}
              {attachments.map((f) => (
                <li key={f.id} className="task-file-item">
                  <div>
                    <a
                      href="#"
                      onClick={(e) => {
                        e.preventDefault();
                        api
                          .download(
                            `/dept-tasks/${task.id}/attachments/${f.id}/download`,
                            f.originalName,
                          )
                          .catch(console.error);
                      }}
                    >
                      {f.originalName}
                    </a>
                    <div className="muted task-file-meta">
                      {f.uploadedByName} · {formatSize(f.size)} ·{' '}
                      {formatDateTime(f.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => deleteFile(f.id).catch(console.error)}
                  >
                    Удалить
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}
