'use client';

import { useMemo } from 'react';
import { DeptTaskDto, TaskStatus } from '@snegpm/shared';
import { FlatTaskRow, addDays, daysBetween, parseDate } from '@/lib/taskTree';

const ROW_H = 40;
const DAY_W = 28;

const STATUS_BAR: Record<TaskStatus, string> = {
  [TaskStatus.TODO]: '#94a3b8',
  [TaskStatus.IN_PROGRESS]: '#236192',
  [TaskStatus.BLOCKED]: '#d97706',
  [TaskStatus.DONE]: '#1a8754',
};

interface Props {
  rows: FlatTaskRow[];
}

export function GanttChart({ rows }: Props) {
  const { rangeStart, totalDays, months } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let min = addDays(today, -7);
    let max = addDays(today, 30);

    for (const { task } of rows) {
      const s = parseDate(task.startDate);
      const e = parseDate(task.endDate);
      if (s < min) min = s;
      if (e > max) max = e;
    }

    const total = Math.max(daysBetween(min, max) + 1, 14);
    const monthLabels: { label: string; left: number; width: number }[] = [];
    let cursor = new Date(min);
    while (cursor <= max) {
      const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
      const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
      const from = Math.max(0, daysBetween(min, monthStart));
      const to = Math.min(total, daysBetween(min, monthEnd) + 1);
      if (to > from) {
        monthLabels.push({
          label: cursor.toLocaleDateString('ru-RU', {
            month: 'short',
            year: 'numeric',
          }),
          left: from * DAY_W,
          width: (to - from) * DAY_W,
        });
      }
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    }

    return { rangeStart: min, totalDays: total, months: monthLabels };
  }, [rows]);

  const todayOffset =
    daysBetween(rangeStart, new Date()) * DAY_W + DAY_W / 2;
  const chartWidth = totalDays * DAY_W;

  return (
    <div className="gantt-wrap">
      <div className="gantt-header" style={{ width: chartWidth }}>
        {months.map((m, i) => (
          <div
            key={i}
            className="gantt-month"
            style={{ left: m.left, width: m.width }}
          >
            {m.label}
          </div>
        ))}
        <div className="gantt-days">
          {Array.from({ length: totalDays }, (_, i) => {
            const d = addDays(rangeStart, i);
            return (
              <div key={i} className="gantt-day" style={{ width: DAY_W }}>
                {d.getDate()}
              </div>
            );
          })}
        </div>
      </div>
      <div className="gantt-body" style={{ width: chartWidth }}>
        <div
          className="gantt-today"
          style={{ left: todayOffset }}
          title="Сегодня"
        />
        {rows.map(({ task }) => {
          const start = parseDate(task.startDate);
          const end = parseDate(task.endDate);
          const left = daysBetween(rangeStart, start) * DAY_W;
          const width = Math.max(
            (daysBetween(start, end) + 1) * DAY_W - 4,
            DAY_W - 4,
          );
          return (
            <div
              key={task.id}
              className="gantt-row"
              style={{ height: ROW_H }}
            >
              <div
                className="gantt-bar"
                style={{
                  left,
                  width,
                  background: STATUS_BAR[task.status],
                  opacity: task.parentId ? 0.85 : 1,
                }}
                title={`${task.title} (${task.startDate} — ${task.endDate})`}
              >
                <span className="gantt-bar-label">{task.title}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
