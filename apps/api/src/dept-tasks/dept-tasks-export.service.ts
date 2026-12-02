import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { TaskStatus } from '@snegpm/shared';
import { DeptTask } from './dept-task.entity';
import { User } from '../users/user.entity';

const FONT = 'Times New Roman';
const TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
};

interface ExportOptions {
  startDate: string;
  endDate: string;
  notes?: string[];
}

interface ExportRow {
  title: string;
  deadline: string;
  assignees: string;
  execution: string;
}

@Injectable()
export class DeptTasksExportService {
  constructor(
    @InjectRepository(DeptTask) private tasks: Repository<DeptTask>,
    private config: ConfigService,
  ) {}

  private formatDate(iso: string) {
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  private formatShortRange(startDate: string, endDate: string) {
    const [sy, sm, sd] = startDate.split('-');
    const [, em, ed] = endDate.split('-');
    return `${sd}.${sm}-${ed}.${em}`;
  }

  private deadlineText(task: DeptTask) {
    if (task.endDate && task.startDate && task.startDate !== task.endDate) {
      return `${this.formatDate(task.startDate)}–${this.formatDate(task.endDate)}`;
    }
    if (task.endDate) return `До ${this.formatDate(task.endDate)}`;
    if (task.startDate) return `С ${this.formatDate(task.startDate)}`;
    return '';
  }

  private executionText(task: DeptTask) {
    if (task.description?.trim()) return task.description.trim();
    switch (task.status) {
      case TaskStatus.DONE:
        if (task.completedBy?.displayName && task.completedAt) {
          const when = task.completedAt.toLocaleDateString('ru-RU');
          return `Выполнено (${task.completedBy.displayName}, ${when})`;
        }
        return 'Выполнено';
      case TaskStatus.IN_PROGRESS:
        return 'Выполняется';
      case TaskStatus.BLOCKED:
        return 'Приостановлено';
      default:
        return '';
    }
  }

  private assigneesText(task: DeptTask) {
    const names = new Set<string>();
    for (const u of task.assignees || []) names.add(u.displayName);
    for (const u of task.participants || []) names.add(u.displayName);
    return [...names].join('\n');
  }

  private overlapsRange(task: DeptTask, startDate: string, endDate: string) {
    const start = task.startDate || '1900-01-01';
    const end = task.endDate || '2999-12-31';
    return start <= endDate && end >= startDate;
  }

  private buildRows(tasks: DeptTask[]): ExportRow[] {
    const byParent = new Map<string | null, DeptTask[]>();
    for (const task of tasks) {
      const key = task.parentId;
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key)!.push(task);
    }

    const sortByTitle = (a: DeptTask, b: DeptTask) =>
      a.title.localeCompare(b.title, 'ru');

    const roots = (byParent.get(null) || []).sort(sortByTitle);
    const rows: ExportRow[] = [];

    const walk = (task: DeptTask, depth: number) => {
      const prefix = depth > 0 ? `${'  '.repeat(depth)}— ` : '';
      rows.push({
        title: `${prefix}${task.title}`,
        deadline: this.deadlineText(task),
        assignees: this.assigneesText(task),
        execution: this.executionText(task),
      });
      for (const child of (byParent.get(task.id) || []).sort(sortByTitle)) {
        walk(child, depth + 1);
      }
    };

    for (const root of roots) walk(root, 0);
    return rows;
  }

  private paragraph(
    text: string,
    opts: {
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      bold?: boolean;
      size?: number;
      spacingAfter?: number;
    } = {},
  ) {
    return new Paragraph({
      alignment: opts.align,
      spacing: { after: opts.spacingAfter ?? 0, line: 240 },
      children: [
        new TextRun({
          text,
          font: FONT,
          size: opts.size ?? 28,
          bold: opts.bold,
        }),
      ],
    });
  }

  private cell(
    text: string,
    opts: { center?: boolean; widthPct?: number } = {},
  ) {
    const lines = text.split('\n').filter((l, i, arr) => l || i < arr.length);
    const children =
      lines.length === 0
        ? [new Paragraph({ children: [new TextRun({ text: '', font: FONT, size: 24 })] })]
        : lines.map(
            (line) =>
              new Paragraph({
                alignment: opts.center ? AlignmentType.CENTER : undefined,
                children: [new TextRun({ text: line, font: FONT, size: 24 })],
              }),
          );

    return new TableCell({
      width: opts.widthPct
        ? { size: opts.widthPct, type: WidthType.PERCENTAGE }
        : undefined,
      borders: TABLE_BORDERS,
      verticalAlign: 'center',
      children,
    });
  }

  private async loadTasks(user: User, startDate: string, endDate: string) {
    if (!user.departmentId) return [];
    const items = await this.tasks.find({
      where: { departmentId: user.departmentId },
      relations: ['assignees', 'participants', 'completedBy'],
      order: { title: 'ASC' },
    });
    return items.filter((t) => this.overlapsRange(t, startDate, endDate));
  }

  async generate(user: User, options: ExportOptions): Promise<Buffer> {
    const { startDate, endDate, notes = [] } = options;
    if (!startDate || !endDate) {
      throw new BadRequestException('Укажите период выгрузки');
    }
    if (startDate > endDate) {
      throw new BadRequestException('Дата начала не может быть позже даты окончания');
    }

    const company =
      this.config.get<string>('EXPORT_COMPANY_NAME') ||
      'ООО «Пример»';
    const directorTitle =
      this.config.get<string>('EXPORT_DIRECTOR_TITLE') || 'Генеральный директор';
    const directorName =
      this.config.get<string>('EXPORT_DIRECTOR_NAME') || 'И.И. Иванов';
    const planSubject =
      this.config.get<string>('EXPORT_PLAN_SUBJECT') ||
      'организационно-техническим мероприятиям отдела ИТ';

    const tasks = await this.loadTasks(user, startDate, endDate);
    const rows = this.buildRows(tasks);

    const headerBlock = [
      this.paragraph('УТВЕРЖДАЮ', { align: AlignmentType.RIGHT }),
      this.paragraph(directorTitle, { align: AlignmentType.RIGHT }),
      this.paragraph(company, { align: AlignmentType.RIGHT }),
      this.paragraph(`________________${directorName} `, {
        align: AlignmentType.RIGHT,
      }),
      this.paragraph('«___» ___________2026 г.', { align: AlignmentType.RIGHT }),
      new Paragraph({ spacing: { after: 120 } }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: `План работ по ${planSubject}\nна ${this.formatDate(startDate)}-${this.formatDate(endDate)}`,
            font: FONT,
            size: 28,
            bold: true,
          }),
        ],
      }),
    ];

    const noteParagraphs = notes
      .map((n) => n.trim())
      .filter(Boolean)
      .map((note) => this.paragraph(note, { size: 20, spacingAfter: 0 }));

    const tableHeader = new TableRow({
      children: [
        this.cell('№', { center: true, widthPct: 5 }),
        this.cell('Задача', { center: true, widthPct: 29 }),
        this.cell('Срок исполнения', { center: true, widthPct: 22 }),
        this.cell('Исполнитель', { center: true, widthPct: 16 }),
        this.cell('Исполнение', { center: true, widthPct: 28 }),
      ],
    });

    const tableBody = rows.map(
      (row, index) =>
        new TableRow({
          children: [
            this.cell(String(index + 1), { center: true, widthPct: 5 }),
            this.cell(row.title, { widthPct: 29 }),
            this.cell(row.deadline, { widthPct: 22 }),
            this.cell(row.assignees, { widthPct: 16 }),
            this.cell(row.execution, { widthPct: 28 }),
          ],
        }),
    );

    const table = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [tableHeader, ...tableBody],
    });

    const doc = new Document({
      sections: [
        {
          properties: {
            page: {
              margin: { top: 1134, right: 850, bottom: 709, left: 1701 },
            },
          },
          children: [...headerBlock, ...noteParagraphs, table],
        },
      ],
    });

    return Packer.toBuffer(doc);
  }

  buildFilename(startDate: string, endDate: string) {
    const prefix =
      this.config.get<string>('EXPORT_FILE_PREFIX') || 'ОИТ';
    const short = this.formatShortRange(startDate, endDate);
    return `План работ ${prefix} ${short}.docx`;
  }
}
