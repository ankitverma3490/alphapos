import { useCallback, useEffect, useState } from "react";
import CustomDropdown from '../../components/common/CustomDropdown';
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import EmptyState from "../../components/EmptyState";
import { formatApiError } from "../../utils/apiError";
import PageLoader from "../../components/PageLoader";
import { downloadFromApi } from "../../utils/download";
import { useBranch } from '../../context/BranchContext';
import PosReceipt from "../../components/PosReceipt";
import { Eye, Download, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import "./InvoicesPage.css";


export default function InvoicesPage() {
  const { id: routeInvoiceId } = useParams();
  const navigate = useNavigate();
  const { selectedBranchId } = useBranch();
  const [rows, setRows] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState({ q: "", status: "" });
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [mobileTab, setMobileTab] = useState(routeInvoiceId ? "details" : "list");
  const [paymentForm, setPaymentForm] = useState({ mode: "CASH", amount: 0, note: "" });
  const [reminderPreview, setReminderPreview] = useState("");
  const [status, setStatus] = useState({ error: "", success: "", loading: true });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(filters.q.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.q]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedBranchId, debouncedQuery, filters.status]);

  const load = async (branchId = selectedBranchId, page = currentPage) => {
    try {
      const params = {
        ...(branchId ? { branchId } : {}),
        ...(debouncedQuery ? { q: debouncedQuery } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        take: itemsPerPage,
        skip: (Math.max(1, page) - 1) * itemsPerPage
      };
      const response = await api.get("/owner/invoices", { params });
      const data = Array.isArray(response.data) ? response.data : (response.data?.data || []);
      const total = typeof response.data?.total === "number" ? response.data.total : data.length;
      setRows(data);
      setTotalCount(total);
      setStatus((current) => ({ ...current, loading: false, error: "" }));
    } catch (error) {
      setStatus((current) => ({ ...current, loading: false, error: formatApiError(error, "Failed to load invoices") }));
    }
  };

  useEffect(() => {
    let active = true;
    setStatus((current) => ({ ...current, loading: true }));
    const params = {
      ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
      ...(debouncedQuery ? { q: debouncedQuery } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      take: itemsPerPage,
      skip: (currentPage - 1) * itemsPerPage
    };
    api.get("/owner/invoices", { params }).then((response) => {
      if (!active) return;
      const data = Array.isArray(response.data) ? response.data : (response.data?.data || []);
      const total = typeof response.data?.total === "number" ? response.data.total : data.length;
      setRows(data);
      setTotalCount(total);
      setStatus((current) => ({ ...current, loading: false, error: "" }));
    }).catch((error) => {
      if (!active) return;
      setStatus((current) => ({ ...current, loading: false, error: formatApiError(error, "Failed to load invoices") }));
    });
    return () => {
      active = false;
    };
  }, [selectedBranchId, debouncedQuery, filters.status, currentPage]);

  const openDetail = useCallback(async (invoiceId) => {
    try {
      setStatus(curr => ({ ...curr, error: "", success: "" }));
      setReminderPreview("");
      const response = await api.get(`/owner/invoices/${invoiceId}`);
      setSelectedInvoice(response.data);
      setMobileTab("details");
      navigate(`/admin/invoices/${invoiceId}`, { replace: true });
      if (typeof window !== "undefined" && window.innerWidth <= 1024) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      setStatus((current) => ({ ...current, error: formatApiError(error, "Failed to load invoice detail") }));
    }
  }, [navigate]);

  useEffect(() => {
    let active = true;
    if (!routeInvoiceId) {
      setSelectedInvoice(null);
      return () => { active = false; };
    }
    setMobileTab("details");
    (async () => {
      try {
        const response = await api.get(`/owner/invoices/${routeInvoiceId}`);
        if (!active) return;
        setSelectedInvoice(response.data);
      } catch (err) {
        if (!active) return;
        console.error(err);
      }
    })();
    return () => {
      active = false;
    };
  }, [routeInvoiceId]);

  const addPayment = async (invoiceId) => {
    setStatus({ error: "", success: "" });
    const amt = Number(paymentForm.amount);
    if (!amt || amt <= 0) {
      setStatus({ error: "Please enter a valid payment amount greater than zero.", success: "" });
      return;
    }
    const balanceAmt = Number(selectedInvoice?.balanceAmount || 0);
    if (balanceAmt > 0 && amt > balanceAmt + 0.01) {
      setStatus({ error: `Payment amount (NZ$${amt}) exceeds balance due (NZ$${balanceAmt}). Please check the amount.`, success: "" });
      return;
    }
    try {
      await api.post("/owner/payments", { invoiceId, ...paymentForm, amount: amt });
      setPaymentForm({ mode: "CASH", amount: 0, note: "" });
      await load(selectedBranchId);
      await openDetail(invoiceId);
      setStatus({ error: "", success: "Payment added." });
    } catch (error) {
      setStatus({ error: formatApiError(error, "Could not add payment"), success: "" });
    }
  };

  const cancelInvoice = async (invoiceId) => {
    setStatus({ error: "", success: "" });
    try {
      await api.patch(`/owner/invoices/${invoiceId}/cancel`);
      await load(selectedBranchId);
      setSelectedInvoice(null);
      navigate("/admin/invoices", { replace: true });
      setStatus({ error: "", success: "Invoice cancelled." });
    } catch (error) {
      setStatus({ error: formatApiError(error, "Could not cancel invoice"), success: "" });
    }
  };

  const sendReminder = async (invoiceId) => {
    setStatus({ error: "", success: "" });
    try {
      const response = await api.post(`/owner/invoices/${invoiceId}/payment-reminder`);
      setReminderPreview(response.data.reminderPreview || "");
      await openDetail(invoiceId);
      setStatus({ error: "", success: "Payment reminder email sent." });
    } catch (error) {
      setStatus({ error: formatApiError(error, "Could not send reminder email"), success: "" });
    }
  };

  // Server-side pagination logic
  const totalPages = Math.max(1, Math.ceil(totalCount / itemsPerPage));
  const currentRows = rows;
  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
  const rangeEnd = Math.min(totalCount, (currentPage - 1) * itemsPerPage + rows.length);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="page-shell invoices-page-shell">
      <div className="invoices-page-header">
        <h2 className="invoices-page-title">Invoices & Billing</h2>
        <p className="invoices-page-subtitle">
          View comprehensive invoice snapshots that remain stable over time. Manage payments, track cancellations, and download receipts directly from this dashboard.
        </p>
      </div>

      <div className="invoices-filter-bar">
        <div className="invoices-search-col">
          <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '8px' }}>Search</div>
          <input 
            value={filters.q} 
            placeholder="Search by invoice number or customer name..." 
            onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
            style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', outline: 'none', transition: 'border-color 0.2s', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)', boxSizing: 'border-box' }}
            onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
            onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
          />
        </div>
        <div className="invoices-status-col">
          <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '8px' }}>Status</div>
          <CustomDropdown 
            value={filters.status} 
            onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
            style={{ width: '100%', padding: '12px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.95rem', outline: 'none', backgroundColor: '#fff', cursor: 'pointer', appearance: 'none', backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23475569%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 16px top 50%', backgroundSize: '0.65em auto', boxSizing: 'border-box' }}
          >
            <option value="">All statuses</option>
            <option value="STARTED">On Hold</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIAL">Partial</option>
            <option value="PAID">Paid</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="REFUNDED">Refunded</option>
          </CustomDropdown>
        </div>
        <div className="invoices-reset-col">
          <button 
            type="button" 
            className="invoices-reset-btn"
            onClick={() => setFilters({ q: "", status: "" })} 
          >
            Reset Filters
          </button>
        </div>
      </div>

      {status.error && <div style={{ backgroundColor: '#fef2f2', color: '#991b1b', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #fecaca' }}>{status.error}</div>}
      {status.success && <div style={{ backgroundColor: '#f0fdf4', color: '#166534', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid #bbf7d0' }}>{status.success}</div>}

      {/* Mobile Tab Switcher */}
      <div className="invoices-mobile-tabs">
        <button 
          type="button" 
          className={`invoices-mobile-tab-btn ${mobileTab === 'list' ? 'active' : ''}`}
          onClick={() => setMobileTab('list')}
        >
          Invoice List ({rows.length})
        </button>
        <button 
          type="button" 
          className={`invoices-mobile-tab-btn ${mobileTab === 'details' ? 'active' : ''}`}
          onClick={() => setMobileTab('details')}
        >
          {selectedInvoice ? `${selectedInvoice.invoiceNumber}` : 'Invoice Preview'}
        </button>
      </div>

      <div className="invoices-grid-container">
        <div className={`invoices-list-column ${mobileTab === 'list' ? 'mobile-visible' : ''}`}>
          {status.loading ? <PageLoader compact title="Loading invoices" message="Preparing invoice list..." /> : null}
          <div className="no-print" style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', boxSizing: 'border-box' }}>
            {currentRows.map((row) => {
              const isSelected = selectedInvoice?.id === row.id;
              return (
              <div 
                key={row.id} 
                onClick={() => openDetail(row.id)}
                className={`invoice-list-card ${isSelected ? "selected" : ""}`}
              >
                {isSelected && <div className="invoice-list-card-accent" />}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px', gap: '8px' }}>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.invoiceNumber}</h3>
                    </div>
                    <div style={{ color: '#64748b', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <span style={{ fontWeight: '600', color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.customer?.name || "Walk-in"}</span>
                      <span>•</span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.branch?.name || "Main cafe"}</span>
                    </div>
                  </div>
                  <span className={`badge badge-${String(row.status).toLowerCase()}`} style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: '20px', fontWeight: '700', letterSpacing: '0.5px', whiteSpace: 'nowrap', flexShrink: 0 }}>{row.status === "STARTED" ? "ON HOLD" : row.status}</span>
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: '10px 14px', borderRadius: '10px', marginBottom: '14px', border: '1px solid #f1f5f9' }}>
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Total Amount</span>
                    <span style={{ fontSize: '1.05rem', fontWeight: '800', color: '#0f172a' }}>NZ${String(row.total)}</span>
                  </div>
                  <div style={{ width: '1px', height: '28px', backgroundColor: '#cbd5e1' }}></div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', fontWeight: '700', letterSpacing: '0.5px' }}>Amount Paid</span>
                    <span style={{ fontSize: '1.05rem', fontWeight: '800', color: row.paidAmount < row.total ? '#eab308' : '#10b981' }}>NZ${String(row.paidAmount)}</span>
                  </div>
                </div>

                <div className="invoice-actions-row" onClick={(e) => e.stopPropagation()}>
                  <button type="button" className="invoice-action-btn" onClick={() => openDetail(row.id)}>
                    <Eye size={15} color="#64748b" /> View
                  </button>
                  <button type="button" className="invoice-action-btn" onClick={() => downloadFromApi(`/owner/invoices/${row.id}/pdf`, { fallbackFilename: `receipt-${row.invoiceNumber || row.id}.pdf` })}>
                    <Download size={15} color="#64748b" /> Receipt
                  </button>
                  <button type="button" className="invoice-action-btn" onClick={() => downloadFromApi(`/owner/invoices/${row.id}/pdf`, { fallbackFilename: `invoice-${row.invoiceNumber || row.id}.pdf` })}>
                    <FileText size={15} color="#64748b" /> PDF
                  </button>
                </div>
              </div>
            )})}
            {!status.loading && !rows.length && <EmptyState title="No invoices found" message="Try another branch or status filter to find matching invoices." />}
          </div>
          
          {/* Pagination Controls */}
          {totalCount > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 24, paddingTop: 16, borderTop: "1px solid #e2e8f0", width: '100%', boxSizing: 'border-box', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: "0.85rem", color: '#64748b', fontWeight: '500' }}>
                Showing <strong style={{ color: '#0f172a' }}>{rangeStart}–{rangeEnd}</strong> of <strong style={{ color: '#0f172a' }}>{totalCount}</strong> • Page <strong style={{ color: '#0f172a' }}>{currentPage}</strong> of <strong style={{ color: '#0f172a' }}>{totalPages}</strong>
              </span>
              {totalPages > 1 && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    style={{ width: '36px', height: '36px', display: "flex", alignItems: "center", justifyContent: 'center', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', opacity: currentPage === 1 ? 0.5 : 1 }}
                    disabled={currentPage === 1 || status.loading}
                    onClick={() => setCurrentPage(c => Math.max(1, c - 1))}
                  >
                    <ChevronLeft size={18} color="#334155" />
                  </button>
                  <button
                    type="button"
                    style={{ width: '36px', height: '36px', display: "flex", alignItems: "center", justifyContent: 'center', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', opacity: currentPage === totalPages ? 0.5 : 1 }}
                    disabled={currentPage === totalPages || status.loading}
                    onClick={() => setCurrentPage(c => Math.min(totalPages, c + 1))}
                  >
                    <ChevronRight size={18} color="#334155" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={`invoices-detail-column ${mobileTab === 'details' ? 'mobile-visible' : ''}`}>
          {/* Mobile Back Button */}
          <button 
            type="button" 
            className="invoices-back-btn" 
            onClick={() => {
              setMobileTab("list");
              navigate("/admin/invoices", { replace: true });
            }}
          >
            <ChevronLeft size={16} /> Back to Invoices List
          </button>

          {!selectedInvoice && (
            <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: '40px 24px', border: '1px dashed #cbd5e1', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '380px', width: '100%', boxSizing: 'border-box' }}>
              <FileText size={48} color="#94a3b8" style={{ marginBottom: '16px', opacity: 0.5 }} />
              <h3 style={{ margin: '0 0 8px 0', color: '#334155', fontSize: '1.2rem' }}>No Invoice Selected</h3>
              <p style={{ color: '#64748b', margin: 0, fontSize: '0.9rem', maxWidth: '250px' }}>Choose an invoice from the list to view its complete receipt and record payments.</p>
            </div>
          )}
          {selectedInvoice && (
            <>
              {/* PosReceipt container with aligned action header */}
              <div style={{ background: '#ffffff', padding: '0', borderRadius: '16px', marginBottom: '20px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.05)', overflow: 'hidden', border: '1px solid #e2e8f0', width: '100%', boxSizing: 'border-box' }}>
                <div className="invoice-detail-header no-print">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>{selectedInvoice.invoiceNumber}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{selectedInvoice.customer?.name || "Walk-in Guest"}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {selectedInvoice.status !== "PAID" && selectedInvoice.status !== "CANCELLED" && (
                      <button type="button" className="invoice-btn-reminder" onClick={() => sendReminder(selectedInvoice.id)}>
                        Send Reminder
                      </button>
                    )}
                    {selectedInvoice.status !== "CANCELLED" && selectedInvoice.payments.length === 0 && (
                      <button type="button" className="invoice-btn-cancel" onClick={() => cancelInvoice(selectedInvoice.id)}>
                        Cancel Invoice
                      </button>
                    )}
                  </div>
                </div>
                {reminderPreview && <p className="muted no-print" style={{ margin: '10px 20px 0', textAlign: 'right', fontSize: '0.85rem' }}>{reminderPreview}</p>}
                <div style={{ padding: '16px', background: '#f8fafc' }}>
                  <PosReceipt 
                    invoice={selectedInvoice} 
                    inline={true} 
                    onPrint={handlePrint}
                    onDownload={() => downloadFromApi(`/owner/invoices/${selectedInvoice.id}/pdf`, { fallbackFilename: `receipt-${selectedInvoice.invoiceNumber || selectedInvoice.id}.pdf` })}
                  />
                </div>
              </div>

              {selectedInvoice.status !== "PAID" && selectedInvoice.status !== "CANCELLED" && (
                <div className="invoice-payment-container no-print">
                  <h4 style={{ marginTop: 0, fontSize: '1.15rem', color: '#0f172a', marginBottom: '8px' }}>Record Payment</h4>
                  <div style={{ fontSize: "0.88rem", color: "#64748b", marginBottom: '18px', paddingBottom: '14px', borderBottom: '1px solid #f1f5f9' }}>
                    Outstanding Balance: <strong style={{ color: "#dc2626", fontSize: '1.05rem' }}>NZ${String(selectedInvoice.balanceAmount)}</strong>
                  </div>
                  <div className="invoice-payment-grid">
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Method</div>
                      <CustomDropdown 
                        value={paymentForm.mode} 
                        onChange={(event) => setPaymentForm({ ...paymentForm, mode: event.target.value })}
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none', backgroundColor: '#f8fafc', cursor: 'pointer', appearance: 'none', backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23475569%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right 14px top 50%', backgroundSize: '0.65em auto', boxSizing: 'border-box' }}
                      >
                        <option value="CASH">Cash</option>
                        <option value="CARD">Card</option>
                        <option value="UPI">UPI</option>
                        <option value="BANK_TRANSFER">Bank Tx</option>
                      </CustomDropdown>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Amount</div>
                      <input 
                        type="number" min="0" step="0.01" inputMode="decimal" 
                        max={Number(selectedInvoice?.balanceAmount || 0) || undefined} 
                        value={paymentForm.amount || ""} 
                        onFocus={(e) => {
                          e.target.style.borderColor = '#3b82f6';
                          const balanceAmt = Number(selectedInvoice?.balanceAmount || 0);
                          if (balanceAmt > 0 && !paymentForm.amount) setPaymentForm(prev => ({ ...prev, amount: balanceAmt }));
                        }} 
                        onChange={(event) => {
                          const balanceAmt = Number(selectedInvoice?.balanceAmount || 0);
                          const val = Math.min(Number(event.target.value) || 0, balanceAmt || Infinity);
                          setPaymentForm({ ...paymentForm, amount: val });
                        }} 
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none', backgroundColor: '#fff', transition: 'border-color 0.2s', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)', boxSizing: 'border-box' }}
                        onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: '600', color: '#475569', marginBottom: '6px' }}>Internal Note <span style={{ color: '#94a3b8', fontWeight: '400' }}>(Optional)</span></div>
                      <input 
                        value={paymentForm.note} 
                        onChange={(event) => setPaymentForm({ ...paymentForm, note: event.target.value })} 
                        style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none', backgroundColor: '#fff', transition: 'border-color 0.2s', boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.02)', boxSizing: 'border-box' }}
                        onFocus={(e) => e.target.style.borderColor = '#3b82f6'}
                        onBlur={(e) => e.target.style.borderColor = '#cbd5e1'}
                        placeholder="e.g. Txn ID"
                      />
                    </div>
                    <button 
                      type="button" 
                      className="invoice-btn-pay"
                      onClick={() => addPayment(selectedInvoice.id)} 
                    >
                      Pay
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
