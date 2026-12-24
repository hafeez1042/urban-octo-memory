export interface IAuditLog {
  id: string;
  event: string;
  entity_id: string | null;
  /** Names of the changed fields; values are left out so secrets never land in the log. */
  changed: string[];
  actor_id: string | null;
  actor_name: string;
  request_id: string | null;
  created_at: Date;
}
