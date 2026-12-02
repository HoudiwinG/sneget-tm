'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/api';
import { PersonalTaskDto, TaskStatus } from '@snegpm/shared';
import { useAuth } from '@/lib/auth';
import { statusLabel } from '@/lib/labels';

export default function PersonalTasksPage() {
  const { isManager } = useAuth();
  const [mine, setMine] = useState<PersonalTaskDto[]>([]);
  const [shared, setShared] = useState<PersonalTaskDto[]>([]);
  const [title, setTitle] = useState('');
  const [visible, setVisible] = useState(false);

  async function reload() {
    const items = await api.get<PersonalTaskDto[]>('/personal-tasks');
    setMine(items);
    if (isManager) {
      const s = await api.get<PersonalTaskDto[]>('/personal-tasks/shared');
      setShared(s);
    }
  }

  useEffect(() => {
    reload().catch(console.error);
  }, [isManager]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await api.post('/personal-tasks', {
      title: title.trim(),
      visibleToManagers: visible,
      status: TaskStatus.TODO,
    });
    setTitle('');
    setVisible(false);
    await reload();
  }

  async function toggleStatus(task: PersonalTaskDto) {
    const next =
      task.status === TaskStatus.DONE ? TaskStatus.TODO : TaskStatus.DONE;
    await api.patch(`/personal-tasks/${task.id}`, { status: next });
    await reload();
  }

  async function toggleVisibility(task: PersonalTaskDto) {
    await api.patch(`/personal-tasks/${task.id}`, {
      visibleToManagers: !task.visibleToManagers,
    });
    await reload();
  }

  async function remove(task: PersonalTaskDto) {
    await api.delete(`/personal-tasks/${task.id}`);
    await reload();
  }

  return (
    <AppShell>
      <h1 className="page-title">Личные дела</h1>
      <p className="page-lead">
        Текущие дела сотрудника. Отметьте «видно руководителю», чтобы поделиться
        статусом.
      </p>

      <form className="panel stack" onSubmit={onCreate} style={{ marginBottom: 18 }}>
        <div className="row">
          <input
            className="input"
            placeholder="Новое дело…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <label className="row">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
            />
            Видно руководителю
          </label>
          <button className="btn">Добавить</button>
        </div>
      </form>

      <div className="grid-2">
        <section className="panel stack">
          <h2 style={{ margin: 0 }}>Мои</h2>
          <ul className="list stack">
            {mine.map((t) => (
              <li key={t.id} className="stack">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong>{t.title}</strong>
                  <span className="badge">{statusLabel(t.status)}</span>
                </div>
                <div className="row">
                  <button className="btn secondary" onClick={() => toggleStatus(t)}>
                    {t.status === TaskStatus.DONE ? 'Вернуть' : 'Готово'}
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() => toggleVisibility(t)}
                  >
                    {t.visibleToManagers ? 'Скрыть от руководителя' : 'Показать руководителю'}
                  </button>
                  <button className="btn ghost" onClick={() => remove(t)}>
                    Удалить
                  </button>
                </div>
              </li>
            ))}
            {!mine.length && <li className="muted">Список пуст</li>}
          </ul>
        </section>

        {isManager && (
          <section className="panel stack">
            <h2 style={{ margin: 0 }}>Открытые командой</h2>
            <ul className="list stack">
              {shared.map((t) => (
                <li key={t.id} className="row" style={{ justifyContent: 'space-between' }}>
                  <div>
                    <strong>{t.title}</strong>
                    <div className="muted">{t.ownerDisplayName}</div>
                  </div>
                  <span className="badge">{statusLabel(t.status)}</span>
                </li>
              ))}
              {!shared.length && (
                <li className="muted">Никто пока не открыл личные дела</li>
              )}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
