import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Phone,
  RefreshCw,
  Scissors,
  Search,
  UserCheck,
  XCircle
} from "lucide-react";
import { api } from "../../api/client";
import { formatApiError } from "../../utils/apiError";

const STATUS_BADGES = {
  PENDING: { label: "Pending Approval", bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  CONFIRMED: { label: "Approved", bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" },
  CHECKED_IN: { label: "Checked In", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  IN_PROGRESS: { label: "In Progress", bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" },
  COMPLETED: { label: "Completed", bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
  CANCELLED: { label: "Cancelled", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" }
};

export default function MiniWebRequestsTab({
  selectedBranchId,
  staffUsers = [],
  onPendingCountChange,
  onApprovedOrUpdated,
  onOpenInCalendar
}) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("PENDING"); // PENDING | CONFIRMED | CANCELLED | ALL
  const [search, setSearch] = useState("");
  const [selectedStaffByAppt, setSelectedStaffByAppt] = useState({});
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState({ error: "", success: "" });
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const loadRequests = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/owner/appointments", {
        params: {
          bookingChannel: "ONLINE_PLACEHOLDER",
          branchId: selectedBranchId || undefined,
          take: 200
        }
      });
      const list = Array.isArray(data) ? data : (data?.data || []);
      // Sort newest / upcoming pending first
      const sorted = [...list].sort((a, b) => new Date(b.createdAt || b.startAt) - new Date(a.createdAt || a.startAt));
      setRequests(sorted);

      const pendingCount = sorted.filter((r) => r.status === "PENDING").length;
      onPendingCountChange?.(pendingCount);

      // Pre-populate assigned stylist dropdowns
      setSelectedStaffByAppt((prev) => {
        const next = { ...prev };
        sorted.forEach((appt) => {
          if (!next[appt.id]) {
            const existingStaffId =
              appt.primaryStaffUserId ||
              appt.items?.[0]?.assignedStaff?.[0]?.userSalonId ||
              "";
            if (existingStaffId) next[appt.id] = existingStaffId;
          }
        });
        return next;
      });
    } catch (err) {
      setFeedback({ error: formatApiError(err, "Failed to load Mini Web requests"), success: "" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [selectedBranchId]);

  const getBranchStaff = (branchId) => {
    if (!branchId) return staffUsers;
    const scoped = staffUsers.filter((s) => !s.branchId || String(s.branchId) === String(branchId));
    return scoped.length > 0 ? scoped : staffUsers;
  };

  const handleApprove = async (appt) => {
    const chosenStaffId = selectedStaffByAppt[appt.id];
    if (!chosenStaffId) {
      setFeedback({
        error: `Please select a stylist for ${appt.customer?.name || "this guest"} before approving.`,
        success: ""
      });
      return;
    }

    setBusyId(appt.id);
    setFeedback({ error: "", success: "" });
    try {
      const items = (appt.items || []).map((item) => ({
        serviceId: item.serviceId,
        staffUserIds: [chosenStaffId],
        startAt: new Date(item.startAt).toISOString(),
        endAt: new Date(item.endAt).toISOString(),
        notes: item.notes || ""
      }));

      const payload = {
        customerId: appt.customerId,
        branchId: appt.branchId,
        bookingChannel: appt.bookingChannel || "ONLINE_PLACEHOLDER",
        status: "CONFIRMED",
        primaryStaffUserId: chosenStaffId,
        title: appt.title || (appt.items || []).map((i) => i.service?.name).filter(Boolean).join(", ") || "Online Appointment",
        startAt: new Date(appt.startAt).toISOString(),
        endAt: new Date(appt.endAt).toISOString(),
        notes: appt.notes || "",
        customerPreferences: appt.customerPreferences || "",
        isWalkIn: false,
        items
      };

      await api.patch(`/owner/appointments/${appt.id}`, payload);
      const staffName = staffUsers.find((s) => s.id === chosenStaffId)?.user?.name || "stylist";
      setFeedback({
        error: "",
        success: `Approved appointment for ${appt.customer?.name || "Guest"} and assigned to ${staffName}.`
      });
      await loadRequests();
      onApprovedOrUpdated?.();
    } catch (err) {
      setFeedback({
        error: formatApiError(err, "Could not approve appointment. Check stylist availability or service assignment."),
        success: ""
      });
    } finally {
      setBusyId("");
    }
  };

  const handleReject = async (appt) => {
    if (!window.confirm(`Cancel / reject appointment request from ${appt.customer?.name || "this guest"}?`)) return;
    setBusyId(appt.id);
    setFeedback({ error: "", success: "" });
    try {
      await api.patch(`/owner/appointments/${appt.id}/status`, {
        status: "CANCELLED",
        note: "Rejected from Mini Web Requests tab"
      });
      setFeedback({
        error: "",
        success: `Appointment request from ${appt.customer?.name || "Guest"} has been cancelled.`
      });
      await loadRequests();
      onApprovedOrUpdated?.();
    } catch (err) {
      setFeedback({
        error: formatApiError(err, "Could not cancel appointment request"),
        success: ""
      });
    } finally {
      setBusyId("");
    }
  };

  const counts = useMemo(() => {
    return {
      PENDING: requests.filter((r) => r.status === "PENDING").length,
      CONFIRMED: requests.filter((r) => ["CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED"].includes(r.status)).length,
      CANCELLED: requests.filter((r) => r.status === "CANCELLED").length,
      ALL: requests.length
    };
  }, [requests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((appt) => {
      const matchStatus =
        filter === "ALL" ||
        (filter === "PENDING" && appt.status === "PENDING") ||
        (filter === "CONFIRMED" && ["CONFIRMED", "CHECKED_IN", "IN_PROGRESS", "COMPLETED"].includes(appt.status)) ||
        (filter === "CANCELLED" && appt.status === "CANCELLED");

      const serviceNames = (appt.items || []).map((i) => i.service?.name || "").join(" ").toLowerCase();
      const matchSearch =
        !q ||
        (appt.customer?.name || "").toLowerCase().includes(q) ||
        (appt.customer?.phone || "").toLowerCase().includes(q) ||
        (appt.branch?.name || "").toLowerCase().includes(q) ||
        serviceNames.includes(q);

      return matchStatus && matchSearch;
    });
  }, [requests, filter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <div style={{ padding: "18px 20px", background: "#f8fafc", minHeight: "calc(100vh - 170px)" }}>
      {/* Header & Filters */}
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          padding: "16px 20px",
          marginBottom: 16
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 14
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Globe size={18} color="#0d3b26" />
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                Mini Web Appointment Requests
              </h3>
            </div>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: "#64748b" }}>
              Assign a stylist and approve incoming online requests for this branch. Approved bookings appear on the Calendar immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "8px 14px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              background: "#fff",
              color: "#0f172a",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <RefreshCw size={14} /> {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Status Filter Pills + Search */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              { id: "PENDING", label: "Pending Approval", count: counts.PENDING },
              { id: "CONFIRMED", label: "Approved", count: counts.CONFIRMED },
              { id: "CANCELLED", label: "Cancelled", count: counts.CANCELLED },
              { id: "ALL", label: "All Requests", count: counts.ALL }
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilter(tab.id);
                    setPage(1);
                  }}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "7px 12px",
                    borderRadius: 8,
                    border: active ? "1px solid #0d3b26" : "1px solid #e2e8f0",
                    background: active ? "#0d3b26" : "#f8fafc",
                    color: active ? "#fff" : "#334155",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  {tab.label}
                  <span
                    style={{
                      padding: "1px 7px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: active ? "rgba(255,255,255,0.2)" : "#e2e8f0",
                      color: active ? "#fff" : "#334155"
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ position: "relative", minWidth: 240, flex: "0 1 280px" }}>
            <Search
              size={14}
              style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }}
            />
            <input
              type="text"
              placeholder="Search guest, phone, or service..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{
                width: "100%",
                padding: "8px 12px 8px 32px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: 13,
                boxSizing: "border-box"
              }}
            />
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {(feedback.error || feedback.success) && (
        <div
          style={{
            padding: "11px 16px",
            borderRadius: 10,
            marginBottom: 14,
            fontSize: 13,
            fontWeight: 600,
            background: feedback.error ? "#fef2f2" : "#f0fdf4",
            border: `1px solid ${feedback.error ? "#fecaca" : "#bbf7d0"}`,
            color: feedback.error ? "#b91c1c" : "#15803d"
          }}
        >
          {feedback.error || feedback.success}
        </div>
      )}

      {/* Request Cards */}
      {loading ? (
        <div style={{ padding: 40, textAlign: "center", color: "#64748b", fontSize: 14 }}>
          Loading Mini Web appointment requests...
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            background: "#fff",
            border: "1px dashed #cbd5e1",
            borderRadius: 12,
            padding: "48px 24px",
            textAlign: "center"
          }}
        >
          <Globe size={32} color="#94a3b8" style={{ marginBottom: 10 }} />
          <div style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>
            {filter === "PENDING" ? "No pending Mini Web requests" : "No matching Mini Web requests"}
          </div>
          <div style={{ fontSize: 13, color: "#64748b" }}>
            When customers request an appointment on your Styluxe Mini Web for this branch, it will appear here for stylist assignment &amp; approval.
          </div>
        </div>
      ) : (
        <>
          <div style={{ display: "grid", gap: 12 }}>
            {paginated.map((appt) => {
              const badge = STATUS_BADGES[appt.status] || STATUS_BADGES.PENDING;
              const isPending = appt.status === "PENDING";
              const isCancelled = appt.status === "CANCELLED";
              const isBusy = busyId === appt.id;
              const availableStaff = getBranchStaff(appt.branchId);
              const assignedStaffName =
                appt.primaryStaff?.user?.name ||
                appt.items?.[0]?.assignedStaff?.[0]?.userSalon?.user?.name ||
                "";

              return (
                <div
                  key={appt.id}
                  style={{
                    background: "#fff",
                    border: isPending ? "1px solid #fcd34d" : "1px solid #e2e8f0",
                    borderRadius: 12,
                    padding: "16px 18px",
                    display: "grid",
                    gridTemplateColumns: "minmax(220px, 1.2fr) minmax(200px, 1.2fr) minmax(260px, 1.3fr)",
                    gap: 16,
                    alignItems: "center"
                  }}
                >
                  {/* Column 1: Guest + Branch + Status */}
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                      <span style={{ fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                        {appt.customer?.name || "Guest"}
                      </span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`
                        }}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#475569", marginBottom: 4 }}>
                      <Phone size={12} /> {appt.customer?.phone || "No phone"}
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b" }}>
                      Branch: <strong style={{ color: "#334155" }}>{appt.branch?.name || "Main Branch"}</strong>
                    </div>
                  </div>

                  {/* Column 2: Services + Date/Time + Notes */}
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#0f172a", marginBottom: 5 }}>
                      <Scissors size={13} color="#0d3b26" />
                      {(appt.items || []).map((i) => i.service?.name).filter(Boolean).join(", ") || appt.title || "Salon Service"}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#334155", marginBottom: 4 }}>
                      <Clock size={12} color="#64748b" />
                      {new Date(appt.startAt).toLocaleString("en-IN", {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </div>
                    {appt.notes && (
                      <div style={{ fontSize: 12, color: "#64748b", fontStyle: "italic" }}>
                        Note: “{appt.notes}”
                      </div>
                    )}
                  </div>

                  {/* Column 3: Assign Stylist + Approve / Reject */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {!isCancelled ? (
                      <>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <UserCheck size={14} color="#0d3b26" style={{ flexShrink: 0 }} />
                          <select
                            value={selectedStaffByAppt[appt.id] || ""}
                            disabled={isBusy || appt.status === "COMPLETED"}
                            onChange={(e) =>
                              setSelectedStaffByAppt((prev) => ({ ...prev, [appt.id]: e.target.value }))
                            }
                            style={{
                              flex: 1,
                              padding: "7px 10px",
                              borderRadius: 8,
                              border: "1px solid #cbd5e1",
                              fontSize: 12,
                              background: "#fff",
                              color: "#0f172a",
                              fontWeight: 600
                            }}
                          >
                            <option value="">-- Select Stylist to Assign --</option>
                            {availableStaff.map((staff) => (
                              <option key={staff.id} value={staff.id}>
                                {staff.user?.name || "Staff"} {staff.salonRole ? `(${staff.salonRole})` : ""}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {isPending ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleApprove(appt)}
                              style={{
                                flex: 1,
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: 5,
                                padding: "8px 12px",
                                borderRadius: 8,
                                border: "none",
                                background: "#0d3b26",
                                color: "#fff",
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: isBusy ? "not-allowed" : "pointer",
                                opacity: isBusy ? 0.7 : 1
                              }}
                            >
                              <CheckCircle2 size={14} /> {isBusy ? "Approving..." : "Assign & Approve"}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy || appt.status === "COMPLETED"}
                                onClick={() => handleApprove(appt)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                  padding: "7px 11px",
                                  borderRadius: 8,
                                  border: "1px solid #cbd5e1",
                                  background: "#fff",
                                  color: "#0f172a",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: isBusy ? "not-allowed" : "pointer"
                                }}
                              >
                                <UserCheck size={13} /> Update Stylist
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenInCalendar?.(appt.startAt)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 5,
                                  padding: "7px 11px",
                                  borderRadius: 8,
                                  border: "1px solid #bbf7d0",
                                  background: "#f0fdf4",
                                  color: "#15803d",
                                  fontSize: 12,
                                  fontWeight: 600,
                                  cursor: "pointer"
                                }}
                              >
                                <Calendar size={13} /> View on Calendar
                              </button>
                            </>
                          )}

                          {appt.status !== "COMPLETED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReject(appt)}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                padding: "8px 11px",
                                borderRadius: 8,
                                border: "1px solid #fecaca",
                                background: "#fef2f2",
                                color: "#dc2626",
                                fontSize: 12,
                                fontWeight: 600,
                                cursor: isBusy ? "not-allowed" : "pointer"
                              }}
                            >
                              <XCircle size={13} /> {isPending ? "Reject" : "Cancel"}
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <div style={{ fontSize: 12, color: "#94a3b8" }}>
                        {assignedStaffName ? `Previously assigned: ${assignedStaffName}` : "Request cancelled"}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 14,
                padding: "10px 14px",
                background: "#fff",
                border: "1px solid #e2e8f0",
                borderRadius: 10,
                fontSize: 13
              }}
            >
              <span style={{ color: "#64748b" }}>
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#0f172a",
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: currentPage <= 1 ? "not-allowed" : "pointer",
                    opacity: currentPage <= 1 ? 0.5 : 1
                  }}
                >
                  Previous
                </button>
                <span style={{ fontWeight: 600, color: "#334155", fontSize: 12 }}>
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{
                    padding: "6px 12px",
                    borderRadius: 8,
                    border: "1px solid #cbd5e1",
                    background: "#fff",
                    color: "#0f172a",
                    fontWeight: 600,
                    fontSize: 12,
                    cursor: currentPage >= totalPages ? "not-allowed" : "pointer",
                    opacity: currentPage >= totalPages ? 0.5 : 1
                  }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
