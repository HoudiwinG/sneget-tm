import { DeptTaskDto } from '@snegpm/shared';

export interface FlatTaskRow {
  task: DeptTaskDto;
  depth: number;
}

export function buildTaskTree(tasks: DeptTaskDto[]): DeptTaskDto[] {
  const map = new Map<string, DeptTaskDto>();
  for (const t of tasks) {
    map.set(t.id, { ...t, subtasks: [] });
  }
  const roots: DeptTaskDto[] = [];
  for (const t of map.values()) {
    if (t.parentId && map.has(t.parentId)) {
      map.get(t.parentId)!.subtasks!.push(t);
    } else {
      roots.push(t);
    }
  }
  return roots;
}

export function flattenTaskTree(
  nodes: DeptTaskDto[],
  expanded: Set<string>,
  depth = 0,
): FlatTaskRow[] {
  const rows: FlatTaskRow[] = [];
  for (const node of nodes) {
    rows.push({ task: node, depth });
    if (node.subtasks?.length && expanded.has(node.id)) {
      rows.push(...flattenTaskTree(node.subtasks, expanded, depth + 1));
    }
  }
  return rows;
}

export function taskShortId(id: string) {
  return id.slice(0, 4).toUpperCase();
}

export function parseDate(s: string | null | undefined): Date {
  if (!s) return new Date();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}
