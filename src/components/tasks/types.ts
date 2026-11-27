export type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  priority: "low" | "medium" | "high";
  done: boolean;
  done_at: string | null;
  assignee_id: string | null;
  created_by: string | null;
  deal_id: string | null;
  contact_id: string | null;
  created_at: string;
  assignee: { id: string; full_name: string } | null;
  deal: { id: string; title: string } | null;
  contact: { id: string; full_name: string } | null;
};

/** Query string used by pages that list tasks with their related names. */
export const TASK_SELECT =
  "id, title, description, due_at, priority, done, done_at, assignee_id, created_by, deal_id, contact_id, created_at, " +
  "assignee:profiles!assignee_id(id, full_name), deal:deals(id, title), contact:contacts(id, full_name)";

export const PRIORITIES = ["low", "medium", "high"] as const;

export const isOverdue = (task: Pick<TaskRow, "due_at" | "done">, nowMs: number) =>
  !task.done && !!task.due_at && new Date(task.due_at).getTime() < nowMs;
