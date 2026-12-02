'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { roleLabel } from '@/lib/labels';
import {
  DepartmentDto,
  UserAccess,
  UserManagementDto,
  UserRole,
} from '@snegpm/shared';

const ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.RUKOVODITEL,
  UserRole.NACHALNIK,
  UserRole.SPECIALIST,
];

const ACCESS_LABELS: { key: keyof UserAccess; label: string }[] = [
  { key: 'notes', label: 'Заметки' },
  { key: 'personalTasks', label: 'Личные дела' },
  { key: 'deptTasks', label: 'Задачи отдела' },
  { key: 'workload', label: 'Занятость' },
  { key: 'chat', label: 'Чат' },
];

function matchFio(user: UserManagementDto, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = `${user.displayName} ${user.username} ${user.email}`.toLowerCase();
  return q.split(/\s+/).every((part) => hay.includes(part));
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<UserManagementDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [newDeptName, setNewDeptName] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [chatAdminSearch, setChatAdminSearch] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const [u, d] = await Promise.all([
      api.get<UserManagementDto[]>('/users/admin'),
      api.get<DepartmentDto[]>('/departments'),
    ]);
    setUsers(u);
    setDepartments(d);
  }, []);

  useEffect(() => {
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role !== UserRole.ADMIN) {
      router.replace('/');
      return;
    }
    load().catch(console.error);
  }, [user, router, load]);

  const filteredUsers = useMemo(
    () => users.filter((u) => matchFio(u, userSearch)),
    [users, userSearch],
  );

  async function updateUser(
    id: string,
    patch: { role?: UserRole; departmentId?: string | null; access?: Partial<UserAccess> },
  ) {
    setBusy(id);
    try {
      const updated = await api.patch<UserManagementDto>(`/users/${id}`, patch);
      setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
    } finally {
      setBusy(null);
    }
  }

  async function createDepartment(e: FormEvent) {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    setBusy('dept-create');
    try {
      await api.post('/departments', { name: newDeptName.trim() });
      setNewDeptName('');
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function renameDepartment(id: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    setBusy(`dept-${id}`);
    try {
      await api.patch(`/departments/${id}`, { name: trimmed });
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function deleteDepartment(id: string) {
    if (!confirm('Удалить отдел? Сначала переместите всех сотрудников.')) return;
    setBusy(`dept-del-${id}`);
    try {
      await api.delete(`/departments/${id}`);
      await load();
    } catch (err) {
      alert((err as Error).message || 'Не удалось удалить отдел');
    } finally {
      setBusy(null);
    }
  }

  async function assignChatAdmin(dept: DepartmentDto, adminUserId: string) {
    setBusy(`chat-${dept.id}`);
    try {
      await api.post(`/departments/${dept.id}/chat-admin`, { userId: adminUserId });
      setChatAdminSearch((prev) => ({ ...prev, [dept.id]: '' }));
      await load();
    } catch (err) {
      alert((err as Error).message || 'Не удалось назначить администратора чата');
    } finally {
      setBusy(null);
    }
  }

  async function toggleBlock(u: UserManagementDto) {
    if (!user || u.id === user.id) {
      alert('Нельзя заблокировать свой аккаунт');
      return;
    }
    const action = u.blocked ? 'разблокировать' : 'заблокировать';
    if (!confirm(`${action[0].toUpperCase()}${action.slice(1)} пользователя ${u.displayName}?`)) {
      return;
    }
    setBusy(u.id);
    try {
      const updated = await api.post<UserManagementDto>(
        `/users/${u.id}/${u.blocked ? 'unblock' : 'block'}`,
      );
      setUsers((prev) => prev.map((row) => (row.id === u.id ? updated : row)));
    } catch (err) {
      alert((err as Error).message || 'Не удалось изменить блокировку');
    } finally {
      setBusy(null);
    }
  }

  async function deleteUser(u: UserManagementDto) {
    if (!user || u.id === user.id) {
      alert('Нельзя удалить свой аккаунт');
      return;
    }
    if (
      !confirm(
        `Удалить пользователя ${u.displayName} (@${u.username}) безвозвратно?\nЕго личные заметки и дела будут удалены.`,
      )
    ) {
      return;
    }
    setBusy(u.id);
    try {
      await api.delete(`/users/${u.id}`);
      setUsers((prev) => prev.filter((row) => row.id !== u.id));
    } catch (err) {
      alert((err as Error).message || 'Не удалось удалить пользователя');
    } finally {
      setBusy(null);
    }
  }

  if (!user || user.role !== UserRole.ADMIN) {
    return (
      <div className="login-page">
        <p className="muted">Переход…</p>
      </div>
    );
  }

  return (
    <AppShell>
      <h1 className="page-title">Пользователи и отделы</h1>
      <p className="page-lead">
        Управление ролями, доступом к разделам, отделами и администраторами чатов отделов.
        Новые пользователи из AD автоматически получают роль «Специалист».
      </p>

      <section className="panel admin-section">
        <h2>Отделы</h2>
        <form className="row admin-dept-form" onSubmit={createDepartment}>
          <input
            value={newDeptName}
            onChange={(e) => setNewDeptName(e.target.value)}
            placeholder="Название нового отдела"
            className="admin-input"
          />
          <button type="submit" className="btn-create" disabled={busy === 'dept-create'}>
            Создать отдел
          </button>
        </form>

        <div className="admin-dept-list">
          {departments.map((dept) => {
            const q = (chatAdminSearch[dept.id] || '').trim();
            const matches = q
              ? users.filter((u) => matchFio(u, q)).slice(0, 8)
              : [];

            return (
              <div key={dept.id} className="admin-dept-card">
                <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
                  <input
                    className="admin-input"
                    defaultValue={dept.name}
                    onBlur={(e) => {
                      if (e.target.value.trim() !== dept.name) {
                        renameDepartment(dept.id, e.target.value);
                      }
                    }}
                  />
                  <span className="badge">{dept.userCount} сотр.</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => deleteDepartment(dept.id)}
                    disabled={!!busy}
                  >
                    Удалить
                  </button>
                </div>
                <div className="admin-chat-admin">
                  <label>Админ чата отдела</label>
                  <div className="admin-chat-admin-name">
                    {dept.chatAdminName || 'не назначен'}
                  </div>
                  <div className="admin-picker">
                    <input
                      className="admin-input"
                      placeholder="Поиск по ФИО…"
                      value={chatAdminSearch[dept.id] || ''}
                      onChange={(e) =>
                        setChatAdminSearch((prev) => ({
                          ...prev,
                          [dept.id]: e.target.value,
                        }))
                      }
                    />
                    {!!q && (
                      <div className="admin-picker-list">
                        {matches.length ? (
                          matches.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              className="admin-picker-item"
                              disabled={busy === `chat-${dept.id}`}
                              onClick={() => assignChatAdmin(dept, u.id)}
                            >
                              <span className="admin-picker-name">{u.displayName}</span>
                              <span className="admin-picker-meta">
                                @{u.username}
                                {u.departmentId !== dept.id ? ' · другой отдел' : ''}
                              </span>
                              <span className="admin-picker-action">Назначить</span>
                            </button>
                          ))
                        ) : (
                          <div className="admin-picker-empty">Никого не найдено</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel admin-section">
        <div className="row" style={{ justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>Пользователи</h2>
          <input
            className="admin-input admin-user-search"
            placeholder="Поиск по ФИО, логину…"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
          />
        </div>
        <div className="workbench-table">
          <table className="task-table admin-users-table">
            <thead>
              <tr>
                <th>Сотрудник</th>
                <th>Роль</th>
                <th>Отдел</th>
                <th>Доступ</th>
                <th>Источник</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id} className={u.blocked ? 'admin-user-blocked' : ''}>
                  <td>
                    <div className="admin-user-name">{u.displayName}</div>
                    <div className="muted">@{u.username}</div>
                    {u.blocked && <span className="badge warn">Заблокирован</span>}
                  </td>
                  <td>
                    <select
                      value={u.role}
                      disabled={busy === u.id || u.id === user.id || u.blocked}
                      onChange={(e) =>
                        updateUser(u.id, { role: e.target.value as UserRole })
                      }
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {roleLabel(r)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={u.departmentId || ''}
                      disabled={busy === u.id || u.blocked}
                      onChange={(e) =>
                        updateUser(u.id, {
                          departmentId: e.target.value || null,
                        })
                      }
                    >
                      <option value="">— без отдела —</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="admin-access-grid">
                      {ACCESS_LABELS.map(({ key, label }) => (
                        <label key={key} className="admin-access-item">
                          <input
                            type="checkbox"
                            checked={u.access[key]}
                            disabled={busy === u.id || u.blocked}
                            onChange={(e) =>
                              updateUser(u.id, {
                                access: { [key]: e.target.checked },
                              })
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className="badge muted">
                      {u.authSource === 'ldap' ? 'AD' : 'Локальный'}
                    </span>
                  </td>
                  <td>
                    <div className="admin-user-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy === u.id || u.id === user.id}
                        onClick={() => toggleBlock(u)}
                      >
                        {u.blocked ? 'Разблокировать' : 'Блокировать'}
                      </button>
                      <button
                        type="button"
                        className="btn-danger"
                        disabled={busy === u.id || u.id === user.id}
                        onClick={() => deleteUser(u)}
                      >
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!filteredUsers.length && (
                <tr>
                  <td colSpan={6} className="muted">
                    Пользователи не найдены
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
