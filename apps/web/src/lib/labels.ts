export function roleLabel(role: string) {
  switch (role) {
    case 'admin':
      return 'Админ';
    case 'rukovoditel':
      return 'Руководитель';
    case 'nachalnik':
      return 'Начальник';
    case 'specialist':
      return 'Специалист';
    default:
      return role;
  }
}

export function statusLabel(status: string) {
  switch (status) {
    case 'todo':
      return 'К выполнению';
    case 'in_progress':
      return 'В работе';
    case 'blocked':
      return 'Блокер';
    case 'done':
      return 'Готово';
    default:
      return status;
  }
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function priorityLabel(priority: string) {
  switch (priority) {
    case 'low':
      return 'Низкий';
    case 'medium':
      return 'Средний';
    case 'high':
      return 'Высокий';
    default:
      return priority;
  }
}
