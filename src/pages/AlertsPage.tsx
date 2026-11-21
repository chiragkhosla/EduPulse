import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { alertsApi, predictionsApi, studentsApi } from '../services/apiClient';
import type {
  AlertSeverity,
  AlertStatus,
  AlertsListResponse,
  PredictionHistoryItem,
  StudentRecord,
  TeacherAlertItem,
} from '../types';

const focusRingClass =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function getStatusBadge(status: AlertStatus) {
  if (status === 'resolved') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
        <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
        <span>Resolved</span>
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-md">
        <Clock className="w-3 h-3 text-blue-600" aria-hidden="true" />
        <span>In Progress</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md">
      <BellRing className="w-3 h-3 text-amber-600" aria-hidden="true" />
      <span>Open</span>
    </span>
  );
}

export function AlertsPage() {
  const { session } = useAuth();
  const token = session?.accessToken || '';
  const role = session?.user.role || 'student';
  const canManage = role === 'teacher' || role === 'admin';

  const [alertsData, setAlertsData] = useState<AlertsListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Alert Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [atRiskHistory, setAtRiskHistory] = useState<PredictionHistoryItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [createForm, setCreateForm] = useState({
    predictionId: '',
    studentId: '',
    studentName: '',
    codeModule: 'CCC',
    codePresentation: '2014J',
    probability: 0.75,
    severity: 'high' as AlertSeverity,
    title: '',
    initialNote: '',
  });
  const [creating, setCreating] = useState(false);

  const loadAlerts = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await alertsApi.list(
          token,
          { status: statusFilter, severity: severityFilter, search },
          signal,
        );
        setAlertsData(res);
        setSelectedId((prev) => {
          if (prev && res.items.some((a) => a.id === prev)) return prev;
          return res.items[0]?.id || null;
        });
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load teacher alerts.');
      } finally {
        setLoading(false);
      }
    },
    [token, statusFilter, severityFilter, search],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadAlerts(controller.signal);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadAlerts]);

  const openCreateModal = async () => {
    setActionError(null);
    setModalOpen(true);
    if (!token) return;
    try {
      const [histRes, studentList] = await Promise.all([
        predictionsApi.getHistory(token, { risk: 'at_risk', limit: 30 }),
        studentsApi.list(token),
      ]);
      setAtRiskHistory(histRes.items);
      setStudents(studentList);
    } catch {
      // Optional helpers; form still works manually
    }
  };

  const handleSelectPredictionPreset = (predictionId: string) => {
    const found = atRiskHistory.find((p) => p.id === predictionId);
    if (!found) {
      setCreateForm((prev) => ({ ...prev, predictionId: '' }));
      return;
    }
    setCreateForm((prev) => ({
      ...prev,
      predictionId,
      studentId: found.studentId || prev.studentId,
      studentName:
        found.studentName || (found.idStudent ? `OULAD Student #${found.idStudent}` : 'OULAD Student'),
      codeModule: found.codeModule,
      codePresentation: found.codePresentation,
      probability: found.probability,
      severity: found.probability >= 0.7 ? 'high' : 'medium',
      title: `At-risk follow-up (${(found.probability * 100).toFixed(1)}% risk)`,
    }));
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCreating(true);
    setActionError(null);
    try {
      const created = await alertsApi.create(token, {
        predictionId: createForm.predictionId || undefined,
        studentId: createForm.studentId || undefined,
        studentName: createForm.studentName,
        codeModule: createForm.codeModule,
        codePresentation: createForm.codePresentation,
        probability: Number(createForm.probability),
        severity: createForm.severity,
        title: createForm.title || undefined,
        initialNote: createForm.initialNote || undefined,
      });
      setModalOpen(false);
      setCreateForm({
        predictionId: '',
        studentId: '',
        studentName: '',
        codeModule: 'CCC',
        codePresentation: '2014J',
        probability: 0.75,
        severity: 'high',
        title: '',
        initialNote: '',
      });
      await loadAlerts();
      setSelectedId(created.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create alert.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusChange = async (alertId: string, nextStatus: AlertStatus) => {
    if (!token) return;
    setUpdatingStatus(true);
    setActionError(null);
    try {
      const updated = await alertsApi.updateStatus(token, alertId, nextStatus);
      setAlertsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
        };
      });
      await loadAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedAlert || !noteInput.trim()) return;
    setSubmittingNote(true);
    setActionError(null);
    try {
      const updated = await alertsApi.addNote(token, selectedAlert.id, noteInput.trim());
      setNoteInput('');
      setAlertsData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
        };
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add follow-up note.');
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    if (!token) return;
    setActionError(null);
    try {
      await alertsApi.remove(token, id);
      await loadAlerts();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete alert.');
    }
  };

  const items = alertsData?.items || [];
  const counts = alertsData?.counts || {
    total: 0,
    open: 0,
    inProgress: 0,
    resolved: 0,
    highSeverity: 0,
  };
  const selectedAlert: TeacherAlertItem | null =
    items.find((item) => item.id === selectedId) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {canManage ? 'Teacher Alerts & Follow-Up Notes' : 'My Intervention Alerts'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track at-risk student alerts, log faculty intervention follow-up notes, and resolve
            active advising cases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-60 ${focusRingClass}`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => void openCreateModal()}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-2xs cursor-pointer ${focusRingClass}`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Alert</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Open Alerts</p>
          <p className="mt-2 text-2xl font-bold font-mono text-amber-700 tabular-nums">
            {counts.open}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">In Progress</p>
          <p className="mt-2 text-2xl font-bold font-mono text-blue-700 tabular-nums">
            {counts.inProgress}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Active High Severity (&ge;70%)</p>
          <p className="mt-2 text-2xl font-bold font-mono text-red-700 tabular-nums">
            {counts.highSeverity}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Resolved Cases</p>
          <p className="mt-2 text-2xl font-bold font-mono text-emerald-700 tabular-nums">
            {counts.resolved}
          </p>
        </div>
      </section>

      {(error || actionError) && (
        <div
          role="alert"
          className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          <span>{error || actionError}</span>
        </div>
      )}

      {/* Filters */}
      {canManage && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ID, module, title..."
              className={`w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
            className={`px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
          >
            <option value="all">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | AlertSeverity)}
            className={`px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
          >
            <option value="all">All Severities</option>
            <option value="high">High (&ge; 70% risk)</option>
            <option value="medium">Medium (40–69% risk)</option>
          </select>
        </div>
      )}

      {/* Master-Detail Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Alert List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Alerts Queue ({items.length})</h2>
          </div>

          {loading ? (
            <div className="p-5 space-y-3 animate-pulse">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-20 bg-slate-100 rounded-lg" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <BellRing className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800">No alerts found</p>
              <p className="text-xs text-slate-500">
                {canManage
                  ? 'At-risk predictions automatically create alerts, or click New Alert above.'
                  : 'You currently have no intervention alerts linked to your student record.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[580px] overflow-y-auto">
              {items.map((alert) => {
                const isSelected = alert.id === selectedAlert?.id;
                return (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => setSelectedId(alert.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer space-y-2 ${focusRingClass} ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {alert.studentName}
                        </p>
                        <p className="text-xs text-slate-600 truncate mt-0.5">{alert.title}</p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 text-[11px] font-bold uppercase rounded-md border ${
                          alert.severity === 'high'
                            ? 'text-red-800 bg-red-50 border-red-200'
                            : 'text-amber-800 bg-amber-50 border-amber-200'
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        {getStatusBadge(alert.status)}
                        <span className="font-mono text-slate-500">
                          {alert.codeModule} · {(alert.probability * 100).toFixed(1)}%
                        </span>
                      </div>
                      <span className="text-slate-500 font-mono">
                        {alert.notes.length} note{alert.notes.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Follow-up Detail & Notes Panel */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {!selectedAlert ? (
            <div className="p-12 text-center space-y-2">
              <AlertTriangle className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800">Select an alert to inspect</p>
              <p className="text-xs text-slate-500">
                Choose an alert from the left queue to view details, update status, or log follow-up
                notes.
              </p>
            </div>
          ) : (
            <div className="p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{selectedAlert.studentName}</h2>
                    {getStatusBadge(selectedAlert.status)}
                  </div>
                  <p className="text-xs text-slate-600">{selectedAlert.title}</p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Module {selectedAlert.codeModule} ({selectedAlert.codePresentation}) · Risk{' '}
                    {(selectedAlert.probability * 100).toFixed(2)}% · Created{' '}
                    {formatDateTime(selectedAlert.createdAt)}
                  </p>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {selectedAlert.status !== 'in_progress' && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusChange(selectedAlert.id, 'in_progress')}
                        className={`px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 cursor-pointer ${focusRingClass}`}
                      >
                        Start Follow-Up
                      </button>
                    )}
                    {selectedAlert.status !== 'resolved' ? (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusChange(selectedAlert.id, 'resolved')}
                        className={`px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer ${focusRingClass}`}
                      >
                        Mark Resolved
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => void handleStatusChange(selectedAlert.id, 'open')}
                        className={`px-3 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer ${focusRingClass}`}
                      >
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteAlert(selectedAlert.id)}
                      className={`p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded-lg cursor-pointer ${focusRingClass}`}
                      aria-label="Delete alert"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Follow-Up Notes Thread */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Follow-Up Notes ({selectedAlert.notes.length})
                </h3>

                {selectedAlert.notes.length === 0 ? (
                  <div className="p-5 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-500">
                    No follow-up notes recorded yet.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
                    {selectedAlert.notes.map((note, idx) => (
                      <div
                        key={note.id || idx}
                        className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-900">
                            {note.authorName}{' '}
                            <span className="font-normal text-slate-500 capitalize">
                              ({note.authorRole})
                            </span>
                          </span>
                          <span className="font-mono text-slate-500">
                            {formatDateTime(note.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {note.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {canManage && (
                  <form onSubmit={handleAddNote} className="space-y-3 pt-2 border-t border-slate-200">
                    <label className="block text-xs font-semibold text-slate-700">
                      Add Advising / Intervention Note
                    </label>
                    <textarea
                      rows={3}
                      required
                      minLength={2}
                      maxLength={1000}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder="Document mentoring outreach, attendance discussion, or assessment support plan..."
                      className={`w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={submittingNote || noteInput.trim().length < 2}
                        className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{submittingNote ? 'Saving Note...' : 'Save Follow-Up Note'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* New Alert Modal */}
      {modalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-alert-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="create-alert-title" className="text-base font-semibold text-slate-900">
                Create Teacher Alert
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`p-1.5 text-slate-400 hover:text-slate-700 rounded-lg ${focusRingClass}`}
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAlert} className="p-6 space-y-4 text-xs">
              {atRiskHistory.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Prefill from Recent At-Risk Prediction (Optional)
                  </label>
                  <select
                    value={createForm.predictionId}
                    onChange={(e) => handleSelectPredictionPreset(e.target.value)}
                    className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    <option value="">Create standalone alert</option>
                    {atRiskHistory.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.studentName || p.idStudent || 'OULAD'} · {p.codeModule} (
                        {(p.probability * 100).toFixed(1)}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {students.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Link Enrolled Student (Optional)
                  </label>
                  <select
                    value={createForm.studentId}
                    onChange={(e) => {
                      const st = students.find((s) => s.id === e.target.value);
                      setCreateForm((prev) => ({
                        ...prev,
                        studentId: e.target.value,
                        studentName: st ? st.name : prev.studentName,
                      }));
                    }}
                    className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    <option value="">No linked enrolled student</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.rollNo} — {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={createForm.studentName}
                    onChange={(e) => setCreateForm({ ...createForm, studentName: e.target.value })}
                    placeholder="e.g. Aarav Kulkarni"
                    className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Severity *</label>
                  <select
                    value={createForm.severity}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, severity: e.target.value as AlertSeverity })
                    }
                    className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                  >
                    <option value="high">High Severity</option>
                    <option value="medium">Medium Severity</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alert Title *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="e.g. Low VLE engagement after Week 4"
                  className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Initial Follow-Up Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={createForm.initialNote}
                  onChange={(e) => setCreateForm({ ...createForm, initialNote: e.target.value })}
                  placeholder="Initial action plan or outreach note..."
                  className={`w-full px-3 py-2 bg-white border border-slate-300 rounded-lg ${focusRingClass}`}
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={`px-4 py-2 font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer ${focusRingClass}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className={`px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50 ${focusRingClass}`}
                >
                  {creating ? 'Creating...' : 'Create Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
