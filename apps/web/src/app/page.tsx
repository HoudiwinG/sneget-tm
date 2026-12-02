'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { api } from '@/lib/api';
import { DashboardDto } from '@snegpm/shared';
import { statusLabel } from '@/lib/labels';

export default function HomePage() {
  const [data, setData] = useState<DashboardDto | null>(null);

  useEffect(() => {
    api.get<DashboardDto>('/dashboard').then(setData).catch(console.error);
  }, []);

  return (
    <AppShell>
      <h1 className="page-title">Мои дела</h1>
      <p className="page-lead">
        Личные текущие дела и задачи отдела, в которых вы участвуете.
      </p>

      <div className="grid-2">
        <section className="panel stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Личные</h2>
            <Link className="btn secondary" href="/personal/tasks">
              Открыть
            </Link>
          </div>
          <ul className="list stack">
            {(data?.personalTasks || []).slice(0, 8).map((t) => (
              <li key={t.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t.title}</span>
                <span className="badge">{statusLabel(t.status)}</span>
              </li>
            ))}
            {!data?.personalTasks?.length && (
              <li className="muted">Пока нет личных дел</li>
            )}
          </ul>
        </section>

        <section className="panel stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Отдел</h2>
            <Link className="btn secondary" href="/department/tasks">
              Открыть
            </Link>
          </div>
          <ul className="list stack">
            {(data?.deptTasks || []).slice(0, 8).map((t) => (
              <li key={t.id} className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t.title}</span>
                <span className="badge">{statusLabel(t.status)}</span>
              </li>
            ))}
            {!data?.deptTasks?.length && (
              <li className="muted">Нет назначенных задач отдела</li>
            )}
          </ul>
        </section>
      </div>

      <p className="muted" style={{ marginTop: 18 }}>
        Заметок в личном пространстве: {data?.notesCount ?? '…'}
      </p>
    </AppShell>
  );
}
