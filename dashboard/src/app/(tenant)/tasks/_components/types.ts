import type { BadgeProps } from "@/components/ui/badge";

export const TASKS_QUERY_KEY = ["tasks"] as const;

export type TaskKind = "REPAIR" | "CLEANING" | "OTHER";
export type TaskPriority = "LOW" | "NORMAL" | "HIGH" | "URGENT";
export type TaskStatus = "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export interface Task {
  id: string;
  kind: TaskKind;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  room: { id: string; roomNumber: string } | null;
  assignee: { id: string; name: string } | null;
  createdBy: { id: string; name: string } | null;
  dueDate: string | null;
  overdue: boolean;
  roomOutOfService: boolean;
  completedAt: string | null;
  resolution: string | null;
  createdAt: string;
}

export interface Assignee {
  id: string;
  name: string;
  role: string;
}

export const KIND_LABEL: Record<TaskKind, string> = { REPAIR: "Repair", CLEANING: "Cleaning", OTHER: "Other" };
export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};
export const PRIORITY_VARIANT: Record<TaskPriority, NonNullable<BadgeProps["variant"]>> = {
  LOW: "neutral",
  NORMAL: "info",
  HIGH: "warning",
  URGENT: "destructive",
};
export const STATUS_LABEL: Record<TaskStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  CANCELLED: "Cancelled",
};
export const STATUS_VARIANT: Record<TaskStatus, NonNullable<BadgeProps["variant"]>> = {
  OPEN: "warning",
  IN_PROGRESS: "info",
  DONE: "success",
  CANCELLED: "neutral",
};
