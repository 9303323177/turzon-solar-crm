import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileImage,
  Loader2,
  Plus,
  Upload,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/supabase";
import { getProjectStageMeta, PROJECT_STAGES } from "@/lib/sales";
import { formatCurrencyINR, formatDateOnly } from "@/lib/validators";
import { Modal } from "@/components/ui/Modal";
import type {
  Customer,
  Profile,
  Project,
  ProjectDocumentRef,
  ProjectStage,
} from "@/types/database";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB limit for Free Tier conservation

export function ProjectsPage() {
  const { profile, can } = useAuth();
  const canCreate = can("projects", "create");
  const canEdit = can("projects", "edit");

  const [projects, setProjects] = useState<Project[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [staff, setStaff] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [stageFilter, setStageFilter] = useState<ProjectStage | "all">("all");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create Project Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [capacityKw, setCapacityKw] = useState("5");
  const [siteAddress, setSiteAddress] = useState("");
  const [contractValue, setContractValue] = useState("285000");
  const [assignedLeadId, setAssignedLeadId] = useState("");
  const [assignedTeam, setAssignedTeam] = useState("Solar Install Team A");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  // Project Detail & Storage Upload Modal
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [pRes, cRes, sRes] = await Promise.all([
      supabase.from("projects").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("customers").select("*").order("full_name"),
      supabase.from("profiles").select("*").eq("is_active", true).order("full_name"),
    ]);

    if (pRes.error) setError(pRes.error.message);
    else setProjects((pRes.data as Project[]) ?? []);

    setCustomers((cRes.data as Customer[]) ?? []);
    setStaff((sRes.data as Profile[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const cust = customers.find((c) => c.id === cid);
    if (!cust) return;
    setSiteAddress([cust.address, cust.city, cust.state].filter(Boolean).join(", "));
    if (cust.solar_capacity_kw) setCapacityKw(String(cust.solar_capacity_kw));
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !profile || !customerId) return;
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;

    setSaving(true);
    setError(null);

    const { data, error: insErr } = await supabase
      .from("projects")
      .insert({
        customer_id: cust.id,
        customer_name: cust.full_name,
        solar_capacity_kw: Number(capacityKw) || 1,
        site_address: siteAddress.trim() || "Customer Site",
        stage: "order_confirmed",
        assigned_lead_id: assignedLeadId || profile.id,
        assigned_team: assignedTeam.trim(),
        total_contract_value: Number(contractValue) || 0,
        start_date: startDate || null,
        remarks: remarks.trim(),
        created_by: profile.id,
      })
      .select()
      .single();

    setSaving(false);
    if (insErr) {
      setError(insErr.message);
      return;
    }

    setCreateOpen(false);
    setNotice(`Project ${data?.project_code ?? ""} created.`);
    await loadData();
  };

  const handleStageChange = async (project: Project, nextStage: ProjectStage) => {
    if (!supabase || !canEdit) return;
    const updates: Record<string, unknown> = { stage: nextStage };
    if (nextStage === "installation_completed" || nextStage === "project_closed") {
      updates.completion_date = project.completion_date ?? new Date().toISOString().slice(0, 10);
    }

    const { error: upErr } = await supabase.from("projects").update(updates).eq("id", project.id);
    if (upErr) {
      setError(upErr.message);
      return;
    }
    setNotice(`Updated ${project.project_code} stage to ${getProjectStageMeta(nextStage).label}.`);
    await loadData();
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>, kind: "document" | "photo") => {
    const file = e.target.files?.[0];
    if (!file || !supabase || !activeProject) return;

    if (file.size > MAX_FILE_BYTES) {
      setError("File exceeds 5 MB free-tier upload limit. Please compress and retry.");
      return;
    }

    setUploading(true);
    setError(null);

    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const storagePath = `projects/${activeProject.id}/${Date.now()}_${cleanName}`;

    const { error: upErr } = await supabase.storage
      .from("crm-documents")
      .upload(storagePath, file, { upsert: false });

    if (upErr) {
      setError(upErr.message);
      setUploading(false);
      return;
    }

    const nextDocs: ProjectDocumentRef[] = [
      ...(activeProject.document_paths ?? []),
      {
        name: file.name,
        path: storagePath,
        kind,
        uploaded_at: new Date().toISOString(),
      },
    ];

    const { error: dbErr } = await supabase
      .from("projects")
      .update({ document_paths: nextDocs })
      .eq("id", activeProject.id);

    setUploading(false);
    if (dbErr) {
      setError(dbErr.message);
      return;
    }

    setActiveProject({ ...activeProject, document_paths: nextDocs });
    setNotice(`Uploaded ${file.name} to private Supabase Storage.`);
    await loadData();
  };

  const openSignedDocument = async (path: string) => {
    if (!supabase) return;
    const { data, error: signErr } = await supabase.storage
      .from("crm-documents")
      .createSignedUrl(path, 120);
    if (signErr || !data?.signedUrl) {
      setError(signErr?.message ?? "Failed to generate secure file link.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  };

  const filtered = projects.filter((p) => stageFilter === "all" || p.stage === stageFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Installation &amp; Project Tracking
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Track confirmed solar installations across 9 execution stages with site photos &amp;
            documents
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            New Solar Project
          </button>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Stage Filter Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStageFilter("all")}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
            stageFilter === "all"
              ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
              : "crm-surface text-[var(--text-secondary)]"
          }`}
        >
          All Stages ({projects.length})
        </button>
        {PROJECT_STAGES.map((st) => {
          const cnt = projects.filter((p) => p.stage === st.value).length;
          return (
            <button
              key={st.value}
              type="button"
              onClick={() => setStageFilter(st.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                stageFilter === st.value
                  ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
                  : "crm-surface text-[var(--text-secondary)]"
              }`}
            >
              {st.label} ({cnt})
            </button>
          );
        })}
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="crm-surface rounded-2xl p-12 text-center text-sm text-[var(--text-muted)]">
          <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
          Loading projects...
        </div>
      ) : filtered.length === 0 ? (
        <div className="crm-surface rounded-2xl p-12 text-center text-sm text-[var(--text-muted)]">
          <Wrench className="w-5 h-5 inline mr-2 opacity-60" />
          No projects in this stage yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((proj) => {
            const meta = getProjectStageMeta(proj.stage);
            return (
              <div key={proj.id} className="crm-surface rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-[var(--text-muted)]">
                      {proj.project_code}
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                      {proj.customer_name}
                    </h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <div className="text-xs text-[var(--text-secondary)] space-y-1">
                  <div>
                    Capacity: <strong>{proj.solar_capacity_kw} kW</strong> · Value:{" "}
                    <strong>{formatCurrencyINR(proj.total_contract_value)}</strong>
                  </div>
                  <div>Team: {proj.assigned_team || "Unassigned"}</div>
                  <div className="truncate">Site: {proj.site_address}</div>
                  <div>
                    Start: {formatDateOnly(proj.start_date)} · Completion:{" "}
                    {formatDateOnly(proj.completion_date)}
                  </div>
                </div>

                {canEdit && (
                  <select
                    value={proj.stage}
                    onChange={(e) => void handleStageChange(proj, e.target.value as ProjectStage)}
                    aria-label={`Stage for ${proj.project_code}`}
                    className="crm-input w-full rounded-xl px-3 py-1.5 text-xs"
                  >
                    {PROJECT_STAGES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--text-muted)]">
                    {(proj.document_paths ?? []).length} files uploaded
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveProject(proj)}
                    className="font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Documents &amp; Photos →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Solar Installation Project"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateProject} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Customer *
            </label>
            <select
              required
              value={customerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            >
              <option value="">Select customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.customer_code})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Capacity (kW) *
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                required
                value={capacityKw}
                onChange={(e) => setCapacityKw(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Contract Value (INR)
              </label>
              <input
                type="number"
                min={0}
                value={contractValue}
                onChange={(e) => setContractValue(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Assigned Team
              </label>
              <input
                type="text"
                value={assignedTeam}
                onChange={(e) => setAssignedTeam(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Project Lead
              </label>
              <select
                value={assignedLeadId}
                onChange={(e) => setAssignedLeadId(e.target.value)}
                className="crm-input w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Self</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Site Address *
            </label>
            <input
              type="text"
              required
              value={siteAddress}
              onChange={(e) => setSiteAddress(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Remarks
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="crm-input w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white text-sm font-semibold"
            >
              {saving ? "Creating..." : "Create Project"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Project Documents & Photos Storage Modal */}
      <Modal
        open={Boolean(activeProject)}
        onClose={() => setActiveProject(null)}
        title={activeProject ? `${activeProject.project_code} — Site Documents & Photos` : ""}
        subtitle="Stored securely in private Supabase Storage (max 5 MB per file)"
        maxWidthClass="max-w-lg"
      >
        {activeProject && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="crm-surface-subtle rounded-xl p-3 text-center cursor-pointer hover:border-[var(--accent-primary)]">
                <Upload className="w-5 h-5 mx-auto text-[var(--accent-primary)] mb-1" />
                <div className="text-xs font-semibold">Upload Document (PDF)</div>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  disabled={uploading}
                  onChange={(e) => void handleUploadFile(e, "document")}
                  className="hidden"
                />
              </label>
              <label className="crm-surface-subtle rounded-xl p-3 text-center cursor-pointer hover:border-[var(--accent-primary)]">
                <FileImage className="w-5 h-5 mx-auto text-amber-500 mb-1" />
                <div className="text-xs font-semibold">Upload Site Photo</div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => void handleUploadFile(e, "photo")}
                  className="hidden"
                />
              </label>
            </div>

            {uploading && (
              <div className="text-xs text-[var(--text-muted)] flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Uploading to Supabase Storage...
              </div>
            )}

            <div className="space-y-2">
              {(activeProject.document_paths ?? []).length === 0 ? (
                <p className="text-xs text-center text-[var(--text-muted)] py-4">
                  No documents or site photos uploaded yet.
                </p>
              ) : (
                (activeProject.document_paths ?? []).map((doc, i) => (
                  <div
                    key={`${doc.path}-${i}`}
                    className="crm-surface-subtle rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{doc.name}</div>
                      <div className="text-[var(--text-muted)] capitalize">{doc.kind}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openSignedDocument(doc.path)}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent-primary)] shrink-0"
                    >
                      Open <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
