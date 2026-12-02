'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, ReactNode, useState, useMemo } from 'react';
import { useAuth } from '@/lib/auth';
import { roleLabel } from '@/lib/labels';
import { api } from '@/lib/api';
import { ChatNotificationsDto, UserAccess } from '@snegpm/shared';

const allLinks: {
  href: string;
  label: string;
  icon: string;
  access?: keyof UserAccess;
  adminOnly?: boolean;
}[] = [
  { href: '/', label: 'Обзор', icon: '◉' },
  { href: '/chat', label: 'Чат', icon: '✉', access: 'chat' },
  { href: '/personal/notes', label: 'Заметки', icon: '✎', access: 'notes' },
  { href: '/personal/tasks', label: 'Личные дела', icon: '☑', access: 'personalTasks' },
  { href: '/department/tasks', label: 'Задачи отдела', icon: '▤', access: 'deptTasks' },
  { href: '/department/workload', label: 'Занятость', icon: '◫', access: 'workload' },
  { href: '/admin/users', label: 'Пользователи', icon: '⚙', adminOnly: true },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading, logout, hasAccess, isAdmin } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [notifications, setNotifications] = useState<ChatNotificationsDto | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    const load = () =>
      api
        .get<ChatNotificationsDto>('/chat/notifications')
        .then(setNotifications)
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 12000);
    return () => clearInterval(timer);
  }, [user?.id]);

  const links = useMemo(
    () =>
      allLinks.filter((l) => {
        if (l.adminOnly && !isAdmin) return false;
        if (l.access && !hasAccess(l.access)) return false;
        return true;
      }),
    [isAdmin, hasAccess],
  );

  if (loading || !user) {
    return (
      <div className="login-page">
        <p className="muted">Загрузка…</p>
      </div>
    );
  }

  return (
    <div className="op-layout">
      <header className="op-header">
        <div className="op-header-left">
          <Link href="/" className="op-logo">
            SnegPM
          </Link>
          <span className="op-header-project">Пространство отдела</span>
        </div>
        <div className="op-header-search">
          <input placeholder="Поиск…" className="op-search-input" />
        </div>
        <div className="op-header-right">
          <div className="op-notify-wrap">
            <button
              className="op-bell-btn"
              onClick={() => setNotificationsOpen((v) => !v)}
              aria-label="Уведомления"
            >
              <span>🔔</span>
              {!!notifications?.totalUnread && (
                <span className="op-bell-badge">{notifications.totalUnread}</span>
              )}
            </button>
            {notificationsOpen && (
              <div className="op-notify-popover">
                <div className="op-notify-title">Новые уведомления</div>
                {notifications?.items?.length ? (
                  notifications.items.map((item) => (
                    <Link
                      key={item.roomId}
                      href={`/chat?room=${item.roomId}`}
                      className="op-notify-item"
                      onClick={() => setNotificationsOpen(false)}
                    >
                      <div className="op-notify-room">
                        {item.roomName}
                        <span className="op-notify-count">{item.unreadCount}</span>
                      </div>
                      <div className="op-notify-text">{item.lastMessageText || 'Новое сообщение'}</div>
                    </Link>
                  ))
                ) : (
                  <div className="op-notify-empty">Новых уведомлений нет</div>
                )}
              </div>
            )}
          </div>
          <span className="op-user-name">{user.displayName}</span>
          <button
            className="op-btn-logout"
            onClick={() => {
              logout().finally(() => router.replace('/login'));
            }}
          >
            Выйти
          </button>
        </div>
      </header>

      <div className="op-body">
        <aside className="op-sidebar">
          <nav className="op-nav">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={pathname === l.href ? 'active' : ''}
              >
                <span className="op-nav-icon">{l.icon}</span>
                {l.label}
                {l.href === '/chat' && !!notifications?.totalUnread && (
                  <span className="op-nav-badge">{notifications.totalUnread}</span>
                )}
              </Link>
            ))}
          </nav>
          <div className="op-sidebar-user">
            <div className="op-avatar">{user.displayName[0]}</div>
            <div>
              <div className="op-sidebar-name">{user.displayName}</div>
              <div className="op-sidebar-role">{roleLabel(user.role)}</div>
            </div>
          </div>
        </aside>
        <main className="op-main">{children}</main>
      </div>
    </div>
  );
}
