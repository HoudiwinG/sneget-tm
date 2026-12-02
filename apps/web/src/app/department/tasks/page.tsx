'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { GanttChart } from '@/components/GanttChart';
import { api } from '@/lib/api';
import {
  AuthUser,
  canViewAllDepartments,
  DeptTaskDto,
  DepartmentDto,
  TaskPriority,
  TaskStatus,
} from '@snegpm/shared';
import { useAuth } from '@/lib/auth';
import { formatDateTime, priorityLabel, statusLabel } from '@/lib/labels';
import {
  buildTaskTree,
  flattenTaskTree,
  taskShortId,
} from '@/lib/taskTree';

function TaskModal({
  title,
  initial,
  people,
  onClose,
  onSave,
}: {
  title: string;
  initial?: Partial<{
    taskTitle: string;
    description: string;
    assigneeIds: string[];
    startDate: string;
    endDate: string;
  }>;
  people: AuthUser[];
  onClose: () => void;
  onSave: (data: {
    title: string;
    description: string;
    assigneeIds: string[];
    startDate: string;
    endDate: string;
  }) => Promise<void>;
}) {
  const [taskTitle, setTaskTitle] = useState(initial?.taskTitle || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [assigneeIds, setAssigneeIds] = useState<string[]>(
    initial?.assigneeIds || [],
  );
  const [startDate, setStartDate] = useState(
    initial?.startDate || new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(() => {
    if (initial?.endDate) return initial.endDate;
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave({
        title: taskTitle,
        description,
        assigneeIds,
        startDate,
        endDate,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{title}</h2>
        <div className="form-field">
          <label>Название</label>
          <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} required />
        </div>
        <div className="form-field">
          <label>Описание</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="row">
          <div className="form-field" style={{ flex: 1 }}>
            <label>Начало</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="form-field" style={{ flex: 1 }}>
            <label>Окончание</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        {people.length > 0 && (
          <div className="form-field">
            <label>Исполнитель (необязательно)</label>
            <div className="row">
              {people.map((p) => (
                <label key={p.id} className="row" style={{ fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={assigneeIds.includes(p.id)}
                    onChange={() =>
                      setAssigneeIds((prev) =>
                        prev.includes(p.id)
                          ? prev.filter((x) => x !== p.id)
                          : [...prev, p.id],
                      )
                    }
                  />
                  {p.displayName}
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn-create" disabled={busy}>
            {busy ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </form>
    </div>
  );
}

function weekRange() {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { startDate: fmt(monday), endDate: fmt(friday) };
}

function ExportModal({
  onClose,
  onExport,
}: {
  onClose: () => void;
  onExport: (data: {
    startDate: string;
    endDate: string;
    notes: string;
  }) => Promise<void>;
}) {
  const initial = weekRange();
  const [startDate, setStartDate] = useState(initial.startDate);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onExport({ startDate, endDate, notes });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>Выгрузка в DOCX</h2>
        <p className="muted" style={{ marginBottom: 12, fontSize: '0.88rem' }}>
          Формат как в «План работ ОИТ»: шапка, таблица с задачами, сроками,
          исполнителями и исполнением.
        </p>
        <div className="row">
          <div className="form-field" style={{ flex: 1 }}>
            <label>Период с</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div className="form-field" style={{ flex: 1 }}>
            <label>по</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>
        <div className="form-field">
          <label>Примечания (необязательно)</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={'Гапоненко Е.Ю. – совмещение секретаря руководителя\nГавриленко А.Е. – отсутствие 27.07 по семейным обстоятельствам'}
            rows={4}
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn-create" disabled={busy}>
            {busy ? 'Формирование…' : 'Скачать DOCX'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function DeptTasksPage() {
  const { user, canAssign } = useAuth();
  const [tasks, setTasks] = useState<DeptTaskDto[]>([]);
  const [people, setPeople] = useState<AuthUser[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState<string>('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<
    | null
    | { type: 'create' }
    | { type: 'subtask'; parentId: string; parentTitle: string }
    | { type: 'export' }
  >(null);

  const viewAllDepts = user ? canViewAllDepartments(user.role) : false;

  async function reload() {
    const params = new URLSearchParams();
    if (viewAllDepts && selectedDeptId) {
      params.set('departmentId', selectedDeptId);
    }
    const qs = params.toString();
    setTasks(await api.get<DeptTaskDto[]>(`/dept-tasks${qs ? `?${qs}` : ''}`));
  }

  useEffect(() => {
    reload().catch(console.error);
    api.get<AuthUser[]>('/users').then(setPeople).catch(console.error);
    if (viewAllDepts) {
      api.get<DepartmentDto[]>('/departments').then(setDepartments).catch(console.error);
    }
  }, [selectedDeptId, viewAllDepts]);

  const tree = useMemo(() => buildTaskTree(tasks), [tasks]);
  const rows = useMemo(
    () => flattenTaskTree(tree, expanded),
    [tree, expanded],
  );

  useEffect(() => {
    const parents = tasks.filter((t) => tasks.some((c) => c.parentId === t.id));
    if (parents.length) {
      setExpanded((prev) => {
        const next = new Set(prev);
        parents.forEach((p) => next.add(p.id));
        return next;
      });
    }
  }, [tasks]);

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function claim(id: string) {
    await api.post(`/dept-tasks/${id}/claim`);
    await reload();
  }

  async function complete(id: string) {
    await api.post(`/dept-tasks/${id}/complete`);
    await reload();
  }

  async function changePriority(id: string, priority: TaskPriority) {
    await api.patch(`/dept-tasks/${id}`, { priority });
    await reload();
  }

  return (
    <AppShell>
      <div className="page-toolbar">
        <h1>Все открытые</h1>
        <div className="page-toolbar-actions">
          {viewAllDepts && departments.length > 0 && (
            <select
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="op-search-input"
            >
              <option value="">Все отделы</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
          <button
            className="btn-secondary"
            onClick={() => setModal({ type: 'export' })}
          >
            Выгрузить DOCX
          </button>
          {canAssign && (
            <button className="btn-create" onClick={() => setModal({ type: 'create' })}>
              + Создать
            </button>
          )}
        </div>
      </div>

      <div className="workbench">
        <div className="workbench-table">
          <table className="task-table">
            <thead>
              <tr>
                <th style={{ width: 70 }}>Тип</th>
                <th style={{ width: 50 }}>#</th>
                <th>Тема</th>
                <th style={{ width: 120 }}>Статус</th>
                <th style={{ width: 130 }}>Исполнитель</th>
                <th style={{ width: 90 }}>Приоритет</th>
                <th style={{ width: 140 }}>Действия</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ task, depth }) => {
                const hasChildren = tasks.some((t) => t.parentId === task.id);
                const isAssignee = task.assigneeIds.includes(user?.id || '');
                const isUnassigned = task.assigneeIds.length === 0;
                const isDone = task.status === TaskStatus.DONE;
                const assignee = task.assignees?.[0];

                return (
                  <tr key={task.id}>
                    <td>
                      <span className={`type-badge ${task.parentId ? 'subtask' : 'task'}`}>
                        {task.parentId ? 'SUB' : 'TASK'}
                      </span>
                    </td>
                    <td className="muted">{taskShortId(task.id)}</td>
                    <td>
                      <div
                        className="task-subject"
                        style={{ paddingLeft: depth * 20 }}
                      >
                        {hasChildren ? (
                          <button
                            type="button"
                            className="task-expand"
                            onClick={() => toggleExpand(task.id)}
                          >
                            {expanded.has(task.id) ? '▼' : '▶'}
                          </button>
                        ) : (
                          <span style={{ width: 18, flexShrink: 0 }} />
                        )}
                        <span>{task.title}</span>
                      </div>
                    </td>
                    <td>
                      <span className={`status-dot ${task.status}`}>
                        {statusLabel(task.status)}
                      </span>
                    </td>
                    <td>
                      {assignee ? (
                        <span className="assignee-chip">
                          <span className="assignee-avatar">
                            {assignee.displayName[0]}
                          </span>
                          {assignee.displayName}
                        </span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {canAssign ? (
                        <select
                          className="priority-select"
                          value={task.priority}
                          onChange={(e) =>
                            changePriority(
                              task.id,
                              e.target.value as TaskPriority,
                            ).catch(console.error)
                          }
                        >
                          <option value="low">{priorityLabel('low')}</option>
                          <option value="medium">{priorityLabel('medium')}</option>
                          <option value="high">{priorityLabel('high')}</option>
                        </select>
                      ) : (
                        <span className={`priority-dot priority-${task.priority}`}>
                          {priorityLabel(task.priority)}
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        {!isDone && isUnassigned && (
                          <button onClick={() => claim(task.id)}>Подобрать</button>
                        )}
                        {!isDone && isAssignee && (
                          <button onClick={() => complete(task.id)}>Закрыть</button>
                        )}
                        {canAssign && (
                          <button
                            onClick={() =>
                              setModal({
                                type: 'subtask',
                                parentId: task.id,
                                parentTitle: task.title,
                              })
                            }
                          >
                            + Подзадача
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={7} className="muted" style={{ padding: 24, textAlign: 'center' }}>
                    Задач пока нет. {canAssign && 'Нажмите «+ Создать».'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="workbench-gantt">
          <GanttChart rows={rows} />
        </div>
      </div>

      {tasks.filter((t) => t.status === TaskStatus.DONE).length > 0 && (
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--op-border)' }}>
          <strong style={{ fontSize: '0.88rem' }}>Недавно закрытые</strong>
          <div className="stack" style={{ marginTop: 8 }}>
            {tasks
              .filter((t) => t.status === TaskStatus.DONE)
              .slice(0, 5)
              .map((t) => (
                <div key={t.id} className="completion-info">
                  <strong>{t.title}</strong>
                  {t.completedByName && t.completedAt && (
                    <span className="muted">
                      {' '}
                      — закрыто {t.completedByName},{' '}
                      {formatDateTime(t.completedAt)}
                    </span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {modal?.type === 'create' && (
        <TaskModal
          title="Новая задача"
          people={people.filter((p) => p.id !== user?.id)}
          onClose={() => setModal(null)}
          onSave={async (data) => {
            await api.post('/dept-tasks', {
              title: data.title,
              description: data.description,
              assigneeIds: data.assigneeIds.length ? data.assigneeIds : undefined,
              startDate: data.startDate,
              endDate: data.endDate,
            });
            await reload();
          }}
        />
      )}

      {modal?.type === 'export' && (
        <ExportModal
          onClose={() => setModal(null)}
          onExport={async ({ startDate, endDate, notes }) => {
            const params = new URLSearchParams({ startDate, endDate });
            if (notes.trim()) params.set('notes', notes);
            await api.download(`/dept-tasks/export/docx?${params.toString()}`);
          }}
        />
      )}

      {modal?.type === 'subtask' && (
        <TaskModal
          title={`Подзадача: ${modal.parentTitle}`}
          people={people}
          onClose={() => setModal(null)}
          onSave={async (data) => {
            await api.post(`/dept-tasks/${modal.parentId}/subtasks`, {
              title: data.title,
              description: data.description,
              assigneeIds: data.assigneeIds.length ? data.assigneeIds : undefined,
              startDate: data.startDate,
              endDate: data.endDate,
            });
            setExpanded((prev) => new Set(prev).add(modal.parentId));
            await reload();
          }}
        />
      )}
    </AppShell>
  );
}
