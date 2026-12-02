export enum UserRole {
  ADMIN = 'admin',
  RUKOVODITEL = 'rukovoditel',
  NACHALNIK = 'nachalnik',
  SPECIALIST = 'specialist',
}

export enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in_progress',
  BLOCKED = 'blocked',
  DONE = 'done',
}

export enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
}

export const MANAGER_ROLES: UserRole[] = [
  UserRole.ADMIN,
  UserRole.RUKOVODITEL,
  UserRole.NACHALNIK,
];

export function isManager(role: UserRole): boolean {
  return MANAGER_ROLES.includes(role);
}

export function canAssignDeptTasks(role: UserRole): boolean {
  return (
    role === UserRole.ADMIN ||
    role === UserRole.RUKOVODITEL ||
    role === UserRole.NACHALNIK
  );
}

export function canManageUsers(role: UserRole): boolean {
  return role === UserRole.ADMIN;
}

export function canViewAllDepartments(role: UserRole): boolean {
  return role === UserRole.ADMIN || role === UserRole.RUKOVODITEL;
}

export interface UserAccess {
  notes: boolean;
  personalTasks: boolean;
  deptTasks: boolean;
  workload: boolean;
  chat: boolean;
}

export function defaultUserAccess(role: UserRole): UserAccess {
  switch (role) {
    case UserRole.ADMIN:
    case UserRole.RUKOVODITEL:
    case UserRole.NACHALNIK:
      return {
        notes: true,
        personalTasks: true,
        deptTasks: true,
        workload: true,
        chat: true,
      };
    case UserRole.SPECIALIST:
    default:
      return {
        notes: true,
        personalTasks: true,
        deptTasks: true,
        workload: false,
        chat: true,
      };
  }
}

export function resolveUserAccess(user: {
  role: UserRole;
  access?: UserAccess | null;
}): UserAccess {
  const base = defaultUserAccess(user.role);
  if (!user.access) return base;
  return { ...base, ...user.access };
}

export function hasAccess(
  user: { role: UserRole; access?: UserAccess | null },
  key: keyof UserAccess,
): boolean {
  return resolveUserAccess(user)[key];
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  access: UserAccess;
  blocked: boolean;
  lastSeenAt?: string | null;
  online?: boolean;
}

export interface UserManagementDto extends AuthUser {
  authSource: string;
  createdAt: string;
}

export interface DepartmentDto {
  id: string;
  name: string;
  userCount: number;
  chatRoomId: string | null;
  chatAdminId: string | null;
  chatAdminName: string | null;
  createdAt: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  user: AuthUser;
}

export interface NoteDto {
  id: string;
  title: string;
  slug: string;
  markdown: string;
  parentId: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersonalTaskDto {
  id: string;
  title: string;
  status: TaskStatus;
  visibleToManagers: boolean;
  dueDate: string | null;
  ownerId: string;
  ownerDisplayName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeptTaskDto {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  departmentId: string;
  parentId: string | null;
  startDate: string | null;
  endDate: string | null;
  createdById: string;
  createdByName?: string;
  assigneeIds: string[];
  participantIds: string[];
  assignees?: { id: string; displayName: string }[];
  participants?: { id: string; displayName: string }[];
  completedById: string | null;
  completedByName?: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  subtasks?: DeptTaskDto[];
}

export interface TaskMessageDto {
  id: string;
  taskId: string;
  authorId: string;
  authorName?: string;
  body: string;
  createdAt: string;
}

export interface TaskAttachmentDto {
  id: string;
  taskId: string;
  uploadedById: string;
  uploadedByName?: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export type ChatRoomType = 'general' | 'department' | 'group' | 'direct';

export interface ChatRoomDto {
  id: string;
  type: ChatRoomType;
  name: string;
  departmentId: string | null;
  chatAdminId: string | null;
  chatAdminName?: string | null;
  createdById: string;
  createdByName?: string;
  memberCount: number;
  unreadCount: number;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageDto {
  id: string;
  roomId: string;
  authorId: string;
  authorName?: string;
  body: string;
  createdAt: string;
}

export interface ChatFileDto {
  id: string;
  roomId: string;
  uploadedById: string;
  uploadedByName?: string;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

export interface ChatNotificationItemDto {
  roomId: string;
  roomName: string;
  roomType: ChatRoomType;
  unreadCount: number;
  lastMessageText: string | null;
  lastMessageAt: string | null;
}

export interface ChatNotificationsDto {
  totalUnread: number;
  items: ChatNotificationItemDto[];
}

export interface WorkloadPersonDto {
  userId: string;
  displayName: string;
  role: UserRole;
  deptTasks: { id: string; title: string; status: TaskStatus }[];
  sharedPersonalTasks: { id: string; title: string; status: TaskStatus }[];
}

export interface DashboardDto {
  personalTasks: PersonalTaskDto[];
  deptTasks: DeptTaskDto[];
  notesCount: number;
}
