'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/api';
import {
  canViewAllDepartments,
  DepartmentDto,
  WorkloadPersonDto,
} from '@snegpm/shared';
import { useAuth } from '@/lib/auth';
import { roleLabel, statusLabel } from '@/lib/labels';

export default function WorkloadPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<WorkloadPersonDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [selectedDeptId, setSelectedDeptId] = useState('');

  const viewAllDepts = user ? canViewAllDepartments(user.role) : false;

  useEffect(() => {
    if (viewAllDepts) {
      api.get<DepartmentDto[]>('/departments').then(setDepartments).catch(console.error);
    }
  }, [viewAllDepts]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (viewAllDepts && selectedDeptId) {
      params.set('departmentId', selectedDeptId);
    }
    const qs = params.toString();
    api
      .get<WorkloadPersonDto[]>(`/workload${qs ? `?${qs}` : ''}`)
      .then(setItems)
      .catch(console.error);
  }, [selectedDeptId, viewAllDepts]);

  return (
    <AppShell>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="page-title">Занятость отдела</h1>
          <p className="page-lead">
            Кто чем занят: задачи отдела и открытые личные дела (для менеджеров).
          </p>
        </div>
        {viewAllDepts && departments.length > 0 && (
          <select
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
            className="op-search-input"
          >
            <option value="">Мой отдел</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="stack">
        {items.map((person) => {
          const load =
            person.deptTasks.length + person.sharedPersonalTasks.length;
          return (
            <article key={person.userId} className="panel stack">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <h3 style={{ margin: 0 }}>{person.displayName}</h3>
                  <div className="muted">{roleLabel(person.role)}</div>
                </div>
                <span className={`badge ${load > 3 ? 'warn' : ''}`}>
                  {load} активных
                </span>
              </div>

              <div className="grid-2">
                <div className="stack">
                  <strong>Задачи отдела</strong>
                  {person.deptTasks.map((t) => (
                    <div key={t.id} className="card-item row" style={{ justifyContent: 'space-between' }}>
                      <span>{t.title}</span>
                      <span className="badge muted">{statusLabel(t.status)}</span>
                    </div>
                  ))}
                  {!person.deptTasks.length && (
                    <div className="muted">Нет активных</div>
                  )}
                </div>
                <div className="stack">
                  <strong>Личные (открытые)</strong>
                  {person.sharedPersonalTasks.map((t) => (
                    <div key={t.id} className="card-item row" style={{ justifyContent: 'space-between' }}>
                      <span>{t.title}</span>
                      <span className="badge muted">{statusLabel(t.status)}</span>
                    </div>
                  ))}
                  {!person.sharedPersonalTasks.length && (
                    <div className="muted">Нет открытых личных</div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
        {!items.length && <div className="panel muted">Нет данных</div>}
      </div>
    </AppShell>
  );
}
