import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Loader2,
  MessageSquare,
  Plus,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type { CrmTask, Profile, TaskPriority, TaskStatus } from "@/types/database";

export function TasksPage() {
  const { profile, can } = useAuth();
  const canCreate = can("tasks", "create");

  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "pending" | "overdue" | "completed">("all");
  const [notice, setNotice] = useState<string | null>(null);

  // Create Task Modal
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueAt, setDueAt] = useState("");
  const [saving, setSaving] = useState(false);

  // Comment Modal
  const [commentTask, setCommentTask] = useState<CrmTask | null>(null);
  const [commentText, setCommentText] = useState("");

  const loadTasks = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    const [tRes, sRes] = await Promise.all([
      supabase.from("tasks").select("*").order("due_at", { ascending: true }).limit(500),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
    ]);
    setTasks((tRes.data as CrmTask[]) ?? []);
    setStaff((sRes.data as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const nowMs = Date.now();
  const staffName = (uid: string) =>
    staff.find((p) => p.id === uid)?.full_name ?? "Employee";

  const filtered = useMemo(() => {
    return tasks.filter((t) => {
      const isOverdue =
        !["completed", "cancelled"].includes(t.status) && new Date(t.due_at).getTime() < nowMs;
      if (filter === "pending") return t.status === "pending" || t.status === "in_progress";
      if (filter === "overdue") return isOverdue;
      if (filter === "completed") return t.status === "completed";
      return true;
    });
  }, [tasks, filter, nowMs]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !title.trim() || !assignedTo || !dueAt) return;
    setSaving(true);

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        title: title.trim(),
        description: description.trim(),
        assigned_to: assignedTo,
        assigned_by: profile.id,
        priority,
        status: "pending",
        due_at: new Date(dueAt).toISOString(),
      })
      .select()
      .single();

    if (!error && data) {
      await supabase.from("notifications").insert({
        recipient_id: assignedTo,
        category: "task",
        title: `New Task Assigned: ${data.task_code}`,
        message: `${title.trim()} (Due: ${formatDateTime(data.due_at)})`,
        link_path: "/tasks",
        created_by: profile.id,
      });
    }

    setSaving(false);
    setOpen(false);
    setTitle("");
    setDescription("");
    setNotice("Task assigned and employee notified.");
    await loadTasks();
  };

  const updateStatus = async (task: CrmTask, next: TaskStatus) => {
    if (!supabase) return;
    await supabase
      .from("tasks")
      .update({
        status: next,
        completed_at: next === "completed" ? new Date().toISOString() : null,
      })
      .eq("id", task.id);
    await loadTasks();
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !commentTask || !commentText.trim()) return;

    const nextComments = [
      ...(commentTask.comments ?? []),
      {
        author_name: profile.full_name,
        text: commentText.trim(),
        created_at: new Date().toISOString(),
      },
    ];

    await supabase.from("tasks").update({ comments: nextComments }).eq("id", commentTask.id);
    setCommentText("");
    setCommentTask({ ...commentTask, comments: nextComments });
    await loadTasks();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Task Management
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Assign operational tasks with deadlines, priorities, comments &amp; overdue tracking
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setAssignedTo(profile?.id ?? "");
              setOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            Create Task
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: `All (${tasks.length})` },
          {
            key: "pending",
            label: `Active (${tasks.filter((t) => ["pending", "in_progress"].includes(t.status)).length})`,
          },
          {
            key: "overdue",
            label: `Overdue (${
              tasks.filter(
                (t) =>
                  !["completed", "cancelled"].includes(t.status) &&
                  new Date(t.due_at).getTime() < nowMs
              ).length
            })`,
          },
          {
            key: "completed",
            label: `Completed (${tasks.filter((t) => t.status === "completed").length})`,
          },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key as typeof filter)}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border ${
              filter === f.key
                ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
                : "crm-surface text-[var(--text-secondary)]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="crm-surface rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[var(--text-muted)]">
            <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
            Loading tasks...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-sm text-[var(--text-muted)]">
            <CheckSquare className="w-5 h-5 inline mr-2 opacity-60" />
            No tasks found in this filter.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {filtered.map((t) => {
              const overdue =
                !["completed", "cancelled"].includes(t.status) &&
                new Date(t.due_at).getTime() < nowMs;
              return (
                <div
                  key={t.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-[var(--text-muted)]">
                        {t.task_code}
                      </span>
                      <span className="font-semibold text-sm text-[var(--text-primary)]">
                        {t.title}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-subtle)] capitalize">
                        {t.priority}
                      </span>
                      {overdue && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          <AlertTriangle className="w-3 h-3" /> Overdue
                        </span>
                      )}
                    </div>
                    {t.description && (
                      <div className="text-xs text-[var(--text-secondary)]">{t.description}</div>
                    )}
                    <div className="text-xs text-[var(--text-muted)]">
                      Assigned to <strong>{staffName(t.assigned_to)}</strong> · Due:{" "}
                      <strong>{formatDateTime(t.due_at)}</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={t.status}
                      onChange={(e) => void updateStatus(t, e.target.value as TaskStatus)}
                      className="crm-input rounded-xl px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setCommentTask(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {(t.comments ?? []).length}
                    </button>
                    {t.status !== "completed" && (
                      <button
                        type="button"
                        onClick={() => void updateStatus(t, "completed")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Done
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Task Modal */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Assign New Task"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateTask} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Task Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Assign To *
            </label>
            <select
              required
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Deadline *
              </label>
              <input
                type="datetime-local"
                required
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {saving ? "Saving..." : "Assign Task"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Comments Modal */}
      <Modal
        open={Boolean(commentTask)}
        onClose={() => setCommentTask(null)}
        title={commentTask ? `${commentTask.task_code} — Comments` : ""}
        maxWidthClass="max-w-md"
      >
        {commentTask && (
          <div className="space-y-4">
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(commentTask.comments ?? []).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-4">
                  No comments yet.
                </p>
              ) : (
                (commentTask.comments ?? []).map((c, idx) => (
                  <div key={idx} className="crm-surface-subtle rounded-xl p-3 text-xs space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{c.author_name}</span>
                      <span className="text-[var(--text-muted)]">{formatDateTime(c.created_at)}</span>
                    </div>
                    <p>{c.text}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                required
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a status update..."
                className="crm-input flex-1 rounded-xl px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-semibold"
              >
                Post
              </button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
