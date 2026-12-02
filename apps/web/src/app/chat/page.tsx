'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AuthUser,
  ChatFileDto,
  ChatMessageDto,
  ChatNotificationsDto,
  ChatRoomDto,
  ChatRoomType,
  ChatNotificationItemDto,
  UserRole,
} from '@snegpm/shared';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/lib/auth';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/labels';

const ROOM_TABS: { key: ChatRoomType; title: string }[] = [
  { key: 'general', title: 'Общий' },
  { key: 'department', title: 'Отделы' },
  { key: 'group', title: 'Группы' },
  { key: 'direct', title: 'Личный чат' },
];

function UserAutocomplete({
  users,
  selectedIds,
  query,
  onQueryChange,
  onAdd,
  placeholder,
}: {
  users: AuthUser[];
  selectedIds: string[];
  query: string;
  onQueryChange: (value: string) => void;
  onAdd: (user: AuthUser) => void;
  placeholder: string;
}) {
  const suggestions = users
    .filter((u) => !selectedIds.includes(u.id))
    .filter((u) =>
      `${u.displayName} ${u.username}`.toLowerCase().includes(query.trim().toLowerCase()),
    )
    .slice(0, 6);

  return (
    <div className="chat-autocomplete">
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder={placeholder}
        className="chat-input"
      />
      {!!query.trim() && (
        <div className="chat-autocomplete-list">
          {suggestions.length ? (
            suggestions.map((u) => (
              <button
                key={u.id}
                type="button"
                className="chat-autocomplete-item"
                onClick={() => {
                  onAdd(u);
                  onQueryChange('');
                }}
              >
                <span>{u.displayName}</span>
                <span className="muted">@{u.username}</span>
              </button>
            ))
          ) : (
            <div className="chat-autocomplete-empty">Никого не найдено</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<ChatRoomType>('general');
  const [rooms, setRooms] = useState<ChatRoomDto[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [files, setFiles] = useState<ChatFileDto[]>([]);
  const [allUsers, setAllUsers] = useState<AuthUser[]>([]);
  const [notifications, setNotifications] = useState<ChatNotificationsDto | null>(null);
  const [text, setText] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState('');
  const [directSearch, setDirectSearch] = useState('');
  const [directUserId, setDirectUserId] = useState<string | null>(null);
  const [assignAdminUserId, setAssignAdminUserId] = useState('');
  const [adminSearch, setAdminSearch] = useState('');
  const [roomMembers, setRoomMembers] = useState<
    { userId: string; displayName: string; role: string; online: boolean }[]
  >([]);
  const [memberSearch, setMemberSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadRooms(scope: ChatRoomType) {
    const data = await api.get<ChatRoomDto[]>(`/chat/rooms?scope=${scope}`);
    setRooms(data);
    if (!data.length) {
      setSelectedRoomId(null);
      setMessages([]);
      setFiles([]);
      return;
    }
    const requestedRoom =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('room')
        : null;
    if (requestedRoom && data.some((r) => r.id === requestedRoom)) {
      setSelectedRoomId(requestedRoom);
      return;
    }
    if (!selectedRoomId || !data.some((r) => r.id === selectedRoomId)) {
      setSelectedRoomId(data[0].id);
    }
  }

  async function loadRoomData(roomId: string) {
    const [msg, fs] = await Promise.all([
      api.get<ChatMessageDto[]>(`/chat/rooms/${roomId}/messages`),
      api.get<ChatFileDto[]>(`/chat/rooms/${roomId}/files`),
    ]);
    setMessages(msg);
    setFiles(fs);
  }

  async function loadRoomMembers(roomId: string) {
    try {
      const members = await api.get<
        { userId: string; displayName: string; role: string; online: boolean }[]
      >(`/chat/rooms/${roomId}/members`);
      setRoomMembers(members);
    } catch {
      setRoomMembers([]);
    }
  }

  useEffect(() => {
    loadRooms(tab).catch(console.error);
    api.get<AuthUser[]>('/users/directory').then(setAllUsers).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (!selectedRoomId) return;
    loadRoomData(selectedRoomId).catch(console.error);
    loadRoomMembers(selectedRoomId).catch(console.error);
    const timer = setInterval(() => {
      loadRoomData(selectedRoomId).catch(() => undefined);
    }, 12000);
    return () => clearInterval(timer);
  }, [selectedRoomId]);

  useEffect(() => {
    const load = () =>
      api
        .get<ChatNotificationsDto>('/chat/notifications')
        .then((data) => {
          setNotifications(data);
          document.title = data.totalUnread
            ? `(${data.totalUnread}) SnegPM — Чат`
            : 'SnegPM — рабочая среда отдела';
        })
        .catch(() => undefined);
    load();
    const timer = setInterval(load, 12000);
    return () => clearInterval(timer);
  }, []);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId],
  );

  const isRoomModerator = useMemo(() => {
    if (!user || !selectedRoom) return false;
    return (
      user.role === UserRole.ADMIN || selectedRoom.chatAdminId === user.id
    );
  }, [user, selectedRoom]);

  const chatMembers = useMemo(() => {
    if (!selectedRoom) return [];
    if (selectedRoom.type === 'department') {
      return allUsers.filter((u) => u.departmentId === selectedRoom.departmentId);
    }
    return allUsers;
  }, [allUsers, selectedRoom]);

  const onlineUsers = useMemo(
    () => allUsers.filter((u) => u.online).sort((a, b) => a.displayName.localeCompare(b.displayName, 'ru')),
    [allUsers],
  );

  const unreadMap = useMemo(() => {
    const map = new Map<string, ChatNotificationItemDto>();
    notifications?.items.forEach((item) => map.set(item.roomId, item));
    return map;
  }, [notifications]);

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!selectedRoomId || !text.trim()) return;
    setBusy(true);
    try {
      await api.post(`/chat/rooms/${selectedRoomId}/messages`, { body: text.trim() });
      setText('');
      await Promise.all([loadRoomData(selectedRoomId), loadRooms(tab)]);
    } finally {
      setBusy(false);
    }
  }

  async function createDirect() {
    if (!directUserId) return;
    setBusy(true);
    try {
      const room = await api.post<ChatRoomDto>('/chat/rooms/direct', {
        userId: directUserId,
      });
      if (tab !== 'direct') setTab('direct');
      await loadRooms('direct');
      setSelectedRoomId(room.id);
      setDirectUserId(null);
      setDirectSearch('');
    } finally {
      setBusy(false);
    }
  }

  async function createGroup() {
    if (!groupName.trim() || !groupMembers.length) return;
    setBusy(true);
    try {
      const room = await api.post<ChatRoomDto>('/chat/rooms/group', {
        name: groupName.trim(),
        userIds: groupMembers,
      });
      if (tab !== 'group') setTab('group');
      await loadRooms('group');
      setSelectedRoomId(room.id);
      setGroupName('');
      setGroupMembers([]);
      setGroupSearch('');
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile(file: File) {
    if (!selectedRoomId) return;
    setBusy(true);
    try {
      await api.upload(`/chat/rooms/${selectedRoomId}/files`, file);
      await loadRoomData(selectedRoomId);
    } finally {
      setBusy(false);
    }
  }

  async function deleteFile(fileId: string) {
    if (!selectedRoomId) return;
    await api.delete(`/chat/rooms/${selectedRoomId}/files/${fileId}`);
    await loadRoomData(selectedRoomId);
  }

  async function assignAdmin() {
    if (!selectedRoomId || !assignAdminUserId) return;
    await api.patch(`/chat/rooms/${selectedRoomId}/admin`, {
      userId: assignAdminUserId,
    });
    await loadRooms(tab);
    setAssignAdminUserId('');
    setAdminSearch('');
  }

  async function deleteMessage(messageId: string) {
    if (!selectedRoomId) return;
    await api.delete(`/chat/rooms/${selectedRoomId}/messages/${messageId}`);
    await loadRoomData(selectedRoomId);
  }

  async function addRoomMember(userId: string) {
    if (!selectedRoomId) return;
    await api.post(`/chat/rooms/${selectedRoomId}/members`, { userId });
    setMemberSearch('');
    await Promise.all([
      loadRoomMembers(selectedRoomId),
      loadRooms(tab),
    ]);
  }

  async function removeRoomMember(userId: string) {
    if (!selectedRoomId) return;
    await api.delete(`/chat/rooms/${selectedRoomId}/members/${userId}`);
    await Promise.all([
      loadRoomMembers(selectedRoomId),
      loadRooms(tab),
    ]);
  }

  return (
    <AppShell>
      <div className="page-toolbar chat-toolbar">
        <h1>Чат</h1>
        <div className="chat-toolbar-badge">
          {notifications?.totalUnread ? `Новых сообщений: ${notifications.totalUnread}` : 'Все сообщения прочитаны'}
        </div>
      </div>

      <div className="chat-layout">
        <div className="panel chat-sidebar">
          <div className="chat-tabs">
            {ROOM_TABS.map((t) => (
              <button
                key={t.key}
                className={tab === t.key ? 'active' : ''}
                onClick={() => setTab(t.key)}
                type="button"
              >
                {t.title}
              </button>
            ))}
          </div>

          <div className="chat-room-list">
            <strong className="chat-section-title">Чаты</strong>
            {rooms.map((r) => (
              <button
                key={r.id}
                className={`chat-room-card ${selectedRoomId === r.id ? 'active' : ''}`}
                onClick={() => setSelectedRoomId(r.id)}
                type="button"
              >
                <div className="chat-room-card-top">
                  <span>{r.name}</span>
                  {!!r.unreadCount && <span className="chat-unread-badge">{r.unreadCount}</span>}
                </div>
                <div className="chat-room-card-meta">
                  <span>{r.memberCount} уч.</span>
                  <span>{r.lastMessageAt ? formatDateTime(r.lastMessageAt) : 'Без сообщений'}</span>
                </div>
              </button>
            ))}
            {!rooms.length && <span className="muted">Нет чатов</span>}
          </div>
        </div>

        <div className="panel chat-main">
          {!selectedRoom ? (
            <div className="muted">Выберите чат</div>
          ) : (
            <>
              <div className="chat-main-header">
                <div>
                  <strong className="chat-main-title">{selectedRoom.name}</strong>
                  <div className="muted chat-main-subtitle">
                    Админ чата: {selectedRoom.chatAdminName || 'не назначен'}
                  </div>
                </div>
                {!!unreadMap.get(selectedRoom.id)?.unreadCount && (
                  <span className="chat-unread-pill">
                    {unreadMap.get(selectedRoom.id)?.unreadCount} новых
                  </span>
                )}
              </div>

              <div className="chat-message-list">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`chat-message-bubble ${m.authorId === user?.id ? 'own' : ''}`}
                  >
                    <div className="chat-message-meta">
                      <strong>{m.authorName}</strong>{' '}
                      <span className="muted">{formatDateTime(m.createdAt)}</span>
                      {(m.authorId === user?.id || isRoomModerator) && (
                        <button
                          type="button"
                          className="chat-msg-delete"
                          onClick={() => deleteMessage(m.id).catch(console.error)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                    <div className="chat-message-body">{m.body}</div>
                  </div>
                ))}
                {!messages.length && <div className="muted">Сообщений пока нет</div>}
              </div>

              <form onSubmit={sendMessage} className="chat-compose">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={3}
                  placeholder="Сообщение"
                  className="chat-compose-input"
                />
                <div className="chat-compose-actions">
                  <button type="submit" className="btn-create" disabled={busy || !text.trim()}>
                    Отправить
                  </button>
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadFile(f).catch(console.error);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Файл
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>

        <div className="panel chat-right">
          <strong className="chat-section-title">Файлы</strong>
          <div className="chat-files-list">
            {files.map((f) => (
              <div key={f.id} className="chat-file-card">
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    if (!selectedRoomId) return;
                    api.download(`/chat/rooms/${selectedRoomId}/files/${f.id}/download`, f.originalName).catch(console.error);
                  }}
                >
                  {f.originalName}
                </a>
                <div className="muted chat-file-meta">
                  {f.uploadedByName}, {formatDateTime(f.createdAt)}
                </div>
                <button className="btn-secondary" onClick={() => deleteFile(f.id).catch(console.error)}>
                  Удалить
                </button>
              </div>
            ))}
            {!files.length && <div className="muted">Нет файлов</div>}
          </div>

          <div className="chat-divider" />
          <strong className="chat-section-title">Личный чат</strong>
          <UserAutocomplete
            users={allUsers.filter((u) => u.id !== user?.id)}
            selectedIds={directUserId ? [directUserId] : []}
            query={directSearch}
            onQueryChange={setDirectSearch}
            onAdd={(picked) => setDirectUserId(picked.id)}
            placeholder="Введите имя или фамилию"
          />
          {directUserId && (
            <div className="chat-picked-list">
              {allUsers
                .filter((u) => u.id === directUserId)
                .map((u) => (
                  <button
                    type="button"
                    key={u.id}
                    className="chat-chip"
                    onClick={() => {
                      setDirectUserId(null);
                      setDirectSearch('');
                    }}
                  >
                    {u.displayName} ×
                  </button>
                ))}
            </div>
          )}
          <button className="btn-secondary" disabled={!directUserId || busy} onClick={() => createDirect().catch(console.error)}>
            Создать/Открыть
          </button>

          <strong className="chat-section-title">Групповой чат</strong>
          <input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Название группы"
            className="chat-input"
          />
          <UserAutocomplete
            users={allUsers.filter((u) => u.id !== user?.id)}
            selectedIds={groupMembers}
            query={groupSearch}
            onQueryChange={setGroupSearch}
            onAdd={(picked) =>
              setGroupMembers((prev) =>
                prev.includes(picked.id) ? prev : [...prev, picked.id],
              )
            }
            placeholder="Добавьте участников по имени или фамилии"
          />
          <div className="chat-picked-list">
            {allUsers
              .filter((u) => groupMembers.includes(u.id))
              .map((u) => (
                <button
                  type="button"
                  key={u.id}
                  className="chat-chip"
                  onClick={() =>
                    setGroupMembers((prev) => prev.filter((id) => id !== u.id))
                  }
                >
                  {u.displayName} ×
                </button>
              ))}
          </div>
          <button
            className="btn-secondary"
            disabled={busy || !groupName.trim() || !groupMembers.length}
            onClick={() => createGroup().catch(console.error)}
          >
            Создать группу
          </button>

          <div className="chat-divider" />
          <strong className="chat-section-title">Сотрудники онлайн</strong>
          <div className="chat-online-list">
            {onlineUsers.map((u) => (
              <div key={u.id} className="chat-online-item">
                <span className="chat-online-dot" />
                <span>{u.displayName}</span>
              </div>
            ))}
            {!onlineUsers.length && <div className="muted">Сейчас никого нет онлайн</div>}
          </div>

          {isRoomModerator &&
            selectedRoom &&
            (selectedRoom.type === 'general' || selectedRoom.type === 'department') && (
              <>
                <div className="chat-divider" />
                <strong className="chat-section-title">Модерация</strong>
                <div className="chat-members-list">
                  {roomMembers.map((m) => (
                    <div key={m.userId} className="chat-member-row">
                      <span>{m.displayName}</span>
                      {m.userId !== selectedRoom.chatAdminId && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => removeRoomMember(m.userId).catch(console.error)}
                        >
                          Удалить
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <UserAutocomplete
                  users={allUsers.filter(
                    (u) => !roomMembers.some((m) => m.userId === u.id),
                  )}
                  selectedIds={[]}
                  query={memberSearch}
                  onQueryChange={setMemberSearch}
                  onAdd={(picked) => addRoomMember(picked.id).catch(console.error)}
                  placeholder="Добавить участника"
                />
              </>
            )}

          {user?.role === UserRole.ADMIN &&
            selectedRoom &&
            (selectedRoom.type === 'general' || selectedRoom.type === 'department') && (
              <>
                <div className="chat-divider" />
                <strong className="chat-section-title">Админ чата</strong>
                <UserAutocomplete
                  users={chatMembers}
                  selectedIds={assignAdminUserId ? [assignAdminUserId] : []}
                  query={adminSearch}
                  onQueryChange={setAdminSearch}
                  onAdd={(picked) => setAssignAdminUserId(picked.id)}
                  placeholder="Найти пользователя"
                />
                {assignAdminUserId && (
                  <div className="chat-picked-list">
                    {chatMembers
                      .filter((u) => u.id === assignAdminUserId)
                      .map((u) => (
                        <button
                          type="button"
                          key={u.id}
                          className="chat-chip"
                          onClick={() => {
                            setAssignAdminUserId('');
                            setAdminSearch('');
                          }}
                        >
                          {u.displayName} ×
                        </button>
                      ))}
                  </div>
                )}
                <button
                  className="btn-secondary"
                  disabled={!assignAdminUserId}
                  onClick={() => assignAdmin().catch(console.error)}
                >
                  Назначить админа
                </button>
              </>
            )}
        </div>
      </div>
    </AppShell>
  );
}
