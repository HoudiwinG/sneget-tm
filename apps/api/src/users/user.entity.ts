import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  JoinColumn,
} from 'typeorm';
import { UserAccess, UserRole } from '@snegpm/shared';
import { Department } from '../departments/department.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column()
  displayName: string;

  @Column({ default: '' })
  email: string;

  @Column({ type: 'varchar', default: UserRole.SPECIALIST })
  role: UserRole;

  @Column({ type: 'varchar', nullable: true })
  passwordHash: string | null;

  @Column({ default: 'local' })
  authSource: string;

  @ManyToOne(() => Department, (d) => d.users, { nullable: true, eager: true })
  @JoinColumn({ name: 'departmentId' })
  department: Department | null;

  @Column({ type: 'uuid', nullable: true })
  departmentId: string | null;

  @Column({ type: 'jsonb', nullable: true })
  access: UserAccess | null;

  @Column({ default: false })
  blocked: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
