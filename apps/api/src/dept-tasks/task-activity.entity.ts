import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { DeptTask } from './dept-task.entity';

@Entity('task_activities')
export class TaskActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => DeptTask, (t) => t.activities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'taskId' })
  task: DeptTask;

  @Column()
  taskId: string;

  @ManyToOne(() => User, { eager: true })
  @JoinColumn({ name: 'actorId' })
  actor: User;

  @Column()
  actorId: string;

  @Column()
  action: string;

  @Column({ type: 'text', default: '' })
  detail: string;

  @CreateDateColumn()
  createdAt: Date;
}
