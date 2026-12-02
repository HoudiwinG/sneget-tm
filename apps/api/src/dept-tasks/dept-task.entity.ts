import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  ManyToMany,
  JoinTable,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { TaskStatus, TaskPriority } from '@snegpm/shared';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity';
import { TaskActivity } from './task-activity.entity';

@Entity('dept_tasks')
export class DeptTask {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', default: TaskStatus.TODO })
  status: TaskStatus;

  @Column({ type: 'varchar', default: TaskPriority.MEDIUM })
  priority: TaskPriority;

  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  @ManyToOne(() => Department, { eager: true })
  @JoinColumn({ name: 'departmentId' })
  department: Department;

  @Column()
  departmentId: string;

  @ManyToOne(() => User, { eager: true })
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToMany(() => User, { eager: true })
  @JoinTable({ name: 'dept_task_assignees' })
  assignees: User[];

  @ManyToMany(() => User, { eager: true })
  @JoinTable({ name: 'dept_task_participants' })
  participants: User[];

  @ManyToOne(() => User, { nullable: true, eager: true })
  @JoinColumn({ name: 'completedById' })
  completedBy: User | null;

  @Column({ type: 'uuid', nullable: true })
  completedById: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @OneToMany(() => TaskActivity, (a) => a.task)
  activities: TaskActivity[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
