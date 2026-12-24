import type { IBaseAttributes, ISoftDeleteAttributes } from "../types.sql";

export enum UserRoleEnum {
  ADMIN = "admin",
  MEMBER = "member",
  VIEWER = "viewer",
}

export enum PermissionEnum {
  AUDIT_LOG_READ = "audit_log.read",
  EXAMPLE_TASK_READ = "example_task.read",
  EXAMPLE_TASK_WRITE = "example_task.write",
  /** Lifts the "own records only" scope. */
  EXAMPLE_TASK_ALL = "example_task.all",
  // scaffold:permissions
}

export const ROLE_PERMISSIONS: Record<UserRoleEnum, readonly PermissionEnum[]> = {
  [UserRoleEnum.ADMIN]: Object.values(PermissionEnum),
  [UserRoleEnum.MEMBER]: [
    PermissionEnum.EXAMPLE_TASK_READ,
    PermissionEnum.EXAMPLE_TASK_WRITE,
    // scaffold:member
  ],
  [UserRoleEnum.VIEWER]: [
    PermissionEnum.EXAMPLE_TASK_READ,
    // scaffold:viewer
  ],
};

export interface IUser extends IBaseAttributes, ISoftDeleteAttributes {
  external_id: string;
  email: string;
  name: string;
  role: UserRoleEnum;
  is_active: boolean;
}

export interface IActor {
  id: string;
  name: string;
  email: string;
  role: UserRoleEnum;
  permissions: readonly PermissionEnum[];
}
