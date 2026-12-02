import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Note } from './note.entity';
import { User } from '../users/user.entity';
import { CreateNoteDto, UpdateNoteDto } from './dto/note.dto';

function slugify(title: string) {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .slice(0, 80);
  return `${base || 'note'}-${Date.now().toString(36)}`;
}

@Injectable()
export class NotesService {
  constructor(@InjectRepository(Note) private notes: Repository<Note>) {}

  list(ownerId: string) {
    return this.notes.find({
      where: { ownerId },
      order: { updatedAt: 'DESC' },
    });
  }

  async get(id: string, user: User) {
    const note = await this.notes.findOne({ where: { id } });
    if (!note) throw new NotFoundException();
    if (note.ownerId !== user.id) throw new ForbiddenException();
    return note;
  }

  async findByTitle(ownerId: string, title: string) {
    return this.notes.findOne({ where: { ownerId, title } });
  }

  create(user: User, dto: CreateNoteDto) {
    const note = this.notes.create({
      title: dto.title,
      slug: slugify(dto.title),
      markdown: dto.markdown || `# ${dto.title}\n\n`,
      parentId: dto.parentId || null,
      ownerId: user.id,
    });
    return this.notes.save(note);
  }

  async update(id: string, user: User, dto: UpdateNoteDto) {
    const note = await this.get(id, user);
    if (dto.title !== undefined) {
      note.title = dto.title;
      note.slug = slugify(dto.title);
    }
    if (dto.markdown !== undefined) note.markdown = dto.markdown;
    if (dto.parentId !== undefined) note.parentId = dto.parentId;
    return this.notes.save(note);
  }

  async remove(id: string, user: User) {
    const note = await this.get(id, user);
    await this.notes.remove(note);
    return { ok: true };
  }

  count(ownerId: string) {
    return this.notes.count({ where: { ownerId } });
  }
}
