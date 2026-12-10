import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useBranch } from "../context/BranchContext";
import { Menu, Settings, FileText, Monitor, Calendar as CalendarIcon, Users, BarChart2, Package, TrendingUp, Search, Bell, LayoutDashboard, Building2, ChevronDown, Globe } from "lucide-react";

export default function Topbar({ auth, sidebarExpanded, onToggleSidebar, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { branches, selectedBranchId, selectedBranchName, setSelectedBranchId, isOwner } = useBranch();
  const [salonName, setSalonName] = useState("");
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isBranchOpen, setIsBranchOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [quickSearch, setQuickSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const permissions = auth?.membership?.permissions || {};
  const featureFlags = auth?.membership?.featureFlags || {};
  const can = (key, action = "view") => Array.isArray(permissions[key]) && permissions[key].includes(action);
  const enabled = (key) => featureFlags[key] !== false;
  const canPos = can("pos") && enabled("pos");
  const canNotifications = true;
  const canGlobalSearch = can("customers") || can("appointments") || can("services");
  const canSettings = can("settings", "edit");
  const canProfile = can("myProfile");

  useEffect(() => {
    let active = true;
    let notifInterval;

    if (canPos) {
      api.get("/owner/pos/context").then(res => {
        if (active && res.data?.salon?.name) setSalonName(res.data.salon.name);
      }).catch(()=> {});
    }

    if (canNotifications) {
      const fetchNotifs = () => {
        api.get("/owner/notifications", { params: { limit: 5 } }).then((res) => {
          if (active && res.data) {
            setNotifications(res.data);
          }
        }).catch(() => {});
      };
      fetchNotifs();
      notifInterval = setInterval(fetchNotifs, 10000); // Poll every 10 seconds for real-time feel
    }

    return () => { 
      active = false; 
      if (notifInterval) clearInterval(notifInterval);
    };
  }, [canNotifications, canPos]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!event.target.closest?.(".skillify-search-wrap")) setSearchOpen(false);
      if (!event.target.closest?.(".skillify-notif-wrap")) setIsNotifOpen(false);
      if (!event.target.closest?.(".skillify-profile-wrap")) setIsProfileOpen(false);
      if (!event.target.closest?.(".skillify-branch-wrap")) setIsBranchOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  useEffect(() => {
    if (!canGlobalSearch) return undefined;
    const term = quickSearch.trim();
    if (term.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return undefined;
    }

    let active = true;
    setSearchLoading(true);
    const timeoutId = setTimeout(async () => {
      try {
        const response = await api.get("/owner/global-search", { params: { q: term } });
        if (!active) return;
        setSearchResults(response.data?.results || []);
        setSearchOpen(true);
      } catch {
        if (active) setSearchResults([]);
      } finally {
        if (active) setSearchLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [canGlobalSearch, quickSearch]);

  const handleMarkAllRead = async (e) => {
    e.stopPropagation();
    try {
      await api.patch("/owner/notifications/read-all");
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
    } catch (error) {
      console.error(error);
    }
  };

  const handleNotificationClick = async (e, notif) => {
    e.stopPropagation();
    if (!notif.isRead) {
      try {
        await api.patch(`/owner/notifications/${notif.id}/read`);
        setNotifications(notifications.map(n => n.id === notif.id ? { ...n, isRead: true } : n));
      } catch {}
    }
    if (notif.linkUrl) {
      setIsNotifOpen(false);
      navigate(notif.linkUrl);
    }
  };

  const today = new Date();
  const dateOpts = { weekday: 'short', day: '2-digit', month: 'short' };
  const dateStr = today.toLocaleDateString('en-GB', dateOpts);

  const tabs = [
    { label: "DASHBOARD", path: "/admin/dashboard", moduleKey: "dashboard", icon: <LayoutDashboard size={14} style={{marginRight: 6}} /> },
    { label: "POS", path: "/admin/pos", moduleKey: "pos", featureKey: "pos", icon: <Monitor size={14} style={{marginRight: 6}} /> },
    { label: "INVOICES", path: "/admin/invoices", moduleKey: "pos", icon: <FileText size={14} style={{marginRight: 6}} /> },
    { label: "POS DASHBOARD", path: "/admin/order-dashboard", moduleKey: "orders", featureKey: "onlineOrders", icon: <Package size={14} style={{marginRight: 6}} /> },
    { label: "APPOINTMENT", path: "/admin/appointments", moduleKey: "appointments", featureKey: "appointments", icon: <CalendarIcon size={14} style={{marginRight: 6}} /> },
    { label: "CRM", path: "/admin/customers", moduleKey: "customers", icon: <Users size={14} style={{marginRight: 6}} /> },
    { label: "REPORTS", path: "/admin/reports", moduleKey: "reports", featureKey: "reports", icon: <BarChart2 size={14} style={{marginRight: 6}} /> },
    { label: "INVENTORY", path: "/admin/inventory", moduleKey: "inventory", featureKey: "inventory", icon: <Package size={14} style={{marginRight: 6}} /> },
    { label: "TRENDS", path: "/admin/trends", moduleKey: "reports", featureKey: "reports", icon: <TrendingUp size={14} style={{marginRight: 6}} /> },
    { label: "MINI WEB", path: "/admin/mini-web", moduleKey: "settings", icon: <Globe size={14} style={{marginRight: 6}} /> }
  ].filter((tab) => can(tab.moduleKey) && (!tab.featureKey || enabled(tab.featureKey)));

  return (
    <div className="skillify-header-container">
      <style>{`
        .skillify-header-container {
          display: flex;
          flex-direction: column;
          width: 100%;
          z-index: 1050;
          position: relative;
        }
        .skillify-top-row {
          background: var(--navbar-bg, white);
          height: 60px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 24px;
          border-bottom: 1px solid #e2e8f0;
          position: relative;
        }
        .skillify-logo-area {
          display: flex;
          align-items: center;
          gap: 16px;
          flex: 1;
        }
        .skillify-logo-wrapper {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          line-height: 1;
        }
        .skillify-brand-image {
          height: 30px;
          max-width: 140px;
          width: auto;
          object-fit: contain;
          display: block;
        }
        .skillify-brand-tagline {
          font-size: 9.5px;
          font-weight: 700;
          letter-spacing: 1.8px;
          text-transform: uppercase;
          color: #0f766e;
          margin-top: 2px;
          line-height: 1;
          white-space: nowrap;
        }
        .skillify-salon-name {
          color: #475569;
          font-size: 0.95rem;
          font-weight: 600;
          border-left: 2px solid #e2e8f0;
          padding-left: 16px;
        }
        
        .skillify-search-bar {
          display: flex;
          align-items: center;
          background: #f1f5f9;
          border-radius: 24px;
          padding: 6px 18px;
          width: 480px;
          border: 1px solid transparent;
          transition: all 0.2s;
          position: relative;
        }
        .skillify-search-bar:focus-within {
          background: white;
          border: 1px solid #cbd5e1;
          box-shadow: none;
        }
        .skillify-search-bar input {
          border: none;
          background: transparent;
          outline: none;
          width: 100%;
          margin-left: 8px;
          font-size: 0.85rem;
          color: #0f172a;
          min-height: auto;
          padding: 0;
          border-radius: 0;
        }
        .skillify-search-bar input::placeholder {
          color: #94a3b8;
        }
        .skillify-search-wrap {
          position: relative;
        }
        .skillify-branch-wrap {
          position: relative;
        }
        .skillify-branch-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          background: #f1f5f9;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          cursor: pointer;
          font-size: 0.82rem;
          color: #334155;
          font-weight: 600;
          white-space: nowrap;
          transition: all 0.15s;
        }
        .skillify-branch-btn:hover {
          background: #e2e8f0;
          border-color: #cbd5e1;
        }
        .skillify-branch-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          left: 0;
          min-width: 200px;
          max-height: 320px;
          overflow-y: auto;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          box-shadow: 0 8px 24px rgba(0,0,0,0.1);
          z-index: 120;
          padding: 6px;
        }
        .skillify-branch-option {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          border: 0;
          background: transparent;
          text-align: left;
          padding: 9px 12px;
          border-radius: 8px;
          cursor: pointer;
          font-size: 0.83rem;
          color: #334155;
          transition: background 0.12s;
        }
        .skillify-branch-option:hover {
          background: #eff6ff;
        }
        .skillify-branch-option.active {
          background: #dbeafe;
          color: #1d4ed8;
          font-weight: 600;
        }
        .skillify-branch-option-check {
          width: 16px;
          height: 16px;
          flex-shrink: 0;
        }
        .skillify-search-dropdown {
          position: absolute;
          top: calc(100% + 10px);
          left: 50%;
          transform: translateX(-50%);
          width: 520px;
          max-height: 480px;
          overflow-y: auto;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          box-shadow: 0 8px 30px rgba(0,0,0,0.12);
          z-index: 120;
          padding: 8px;
        }
        .skillify-search-section-title {
          padding: 8px 12px 4px;
          font-size: 0.68rem;
          font-weight: 800;
          color: #94a3b8;
          text-transform: uppercase;
          letter-spacing: 0.12em;
        }
        .skillify-search-result {
          width: 100%;
          border: 0;
          background: transparent;
          text-align: left;
          padding: 10px 12px;
          border-radius: 10px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 12px;
          transition: background 0.15s;
        }
        .skillify-search-result:hover {
          background: #eff6ff;
        }
        .skillify-search-module-badge {
          font-size: 0.6rem;
          font-weight: 700;
          color: white;
          border-radius: 6px;
          padding: 4px 8px;
          text-align: center;
          white-space: nowrap;
          min-width: 70px;
          flex-shrink: 0;
        }
        .skillify-search-module-badge.crm { background: #3b82f6; }
        .skillify-search-module-badge.services { background: #8b5cf6; }
        .skillify-search-module-badge.inventory { background: #f59e0b; }
        .skillify-search-module-badge.staff { background: #10b981; }
        .skillify-search-module-badge.appointments { background: #06b6d4; }
        .skillify-search-module-badge.invoices { background: #6366f1; }
        .skillify-search-module-badge.memberships { background: #ec4899; }
        .skillify-search-module-badge.packages { background: #f97316; }
        .skillify-search-module-badge.pos { background: #14b8a6; }
        .skillify-search-result-text {
          flex: 1;
          min-width: 0;
        }
        .skillify-search-result-text strong {
          display: block;
          color: #0f172a;
          font-size: 0.88rem;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .skillify-search-result-text small {
          display: block;
          color: #64748b;
          font-size: 0.73rem;
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .skillify-search-result-nav {
          font-size: 0.68rem;
          color: #94a3b8;
          flex-shrink: 0;
        }
        .skillify-search-empty {
          padding: 24px 18px;
          text-align: center;
          color: #94a3b8;
          font-size: 0.85rem;
        }

        .skillify-top-right {
          display: flex;
          align-items: center;
          gap: 16px;
          flex: 1;
          justify-content: flex-end;
        }
        .skillify-date {
          font-size: 0.85rem;
          color: #475569;
          font-weight: 600;
          padding: 6px 12px;
          background: #f8fafc;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
        }
        .skillify-icon-btn {
          width: 40px;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 50%;
          color: #64748b;
          cursor: pointer;
          transition: all 0.2s;
          position: relative;
        }
        .skillify-icon-btn:hover {
          background: #f1f5f9;
          color: #0f172a;
        }
        
        /* Notifications Dropdown */
        .notif-dropdown {
          position: absolute;
          top: 50px;
          right: 0;
          width: 320px;
          background: white;
          border-radius: 12px;
          box-shadow: none;
          border: 1px solid #e2e8f0;
          overflow: hidden;
          z-index: 100;
        }
        .notif-header {
          padding: 16px;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: #f8fafc;
        }
        .notif-header h4 { margin: 0; font-size: 0.95rem; color: #0f172a; }
        .notif-header button { background: none; border: none; color: #3b82f6; font-size: 0.8rem; cursor: pointer; font-weight: 500; }
        .notif-body { max-height: 300px; overflow-y: auto; }
        .notif-item { padding: 12px 16px; border-bottom: 1px solid #f1f5f9; cursor: pointer; display: flex; gap: 12px; transition: background 0.2s; }
        .notif-item:hover { background: #f8fafc; }
        .notif-item.unread { background: #eff6ff; }
        .notif-item.unread:hover { background: #e0f2fe; }
        .notif-item p { margin: 0 0 4px; font-size: 0.85rem; color: #334155; line-height: 1.4; }
        .notif-item span { font-size: 0.75rem; color: #94a3b8; }
        
        /* Profile Dropdown */
        .profile-dropdown {
          position: absolute;
          top: 50px;
          right: 0;
          width: 240px;
          background: white;
          border-radius: 12px;
          box-shadow: none;
          border: 1px solid #e2e8f0;
          padding: 16px;
          z-index: 100;
          cursor: default;
          text-align: left;
        }
        .profile-dropdown-name {
          font-weight: 700;
          color: #0f172a;
          margin: 0 0 4px;
          font-size: 0.95rem;
        }
        .profile-dropdown-role {
          font-size: 0.8rem;
          color: #64748b;
          margin: 0 0 16px;
        }
        .profile-dropdown-btn {
          width: 100%;
          padding: 10px;
          border-radius: 8px;
          font-weight: 600;
          font-size: 0.85rem;
          cursor: pointer;
          transition: all 0.2s;
          display: flex;
          justify-content: center;
          align-items: center;
          margin-bottom: 12px;
        }
        .profile-dropdown-btn.primary {
          background: #3b82f6;
          color: white;
          border: none;
        }
        .profile-dropdown-btn.primary:hover {
          background: #2563eb;
        }
        .profile-dropdown-btn.secondary {
          background: white;
          color: #3b82f6;
          border: 1px solid #3b82f6;
        }
        .profile-dropdown-btn.secondary:hover {
          background: #eff6ff;
        }
        .profile-dropdown-version {
          text-align: center;
          font-size: 0.75rem;
          color: #94a3b8;
          margin: 0;
        }
        
        .skillify-nav-row {
          background: var(--sidebar-bg, #334155); /* Slightly darker and richer than #475569 */
          height: 48px;
          display: flex;
          align-items: center;
          padding: 0;
        }
        .skillify-menu-btn {
          background: transparent;
          border: none;
          color: white;
          height: 100%;
          padding: 0 24px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          border-right: 1px solid rgba(255,255,255,0.1);
        }
        .skillify-menu-btn:hover { background: rgba(255,255,255,0.1); }
        
        .skillify-tabs {
          display: flex;
          height: 100%;
          flex-grow: 1;
        }
        .skillify-tab {
          color: #f8fafc;
          text-decoration: none;
          display: flex;
          align-items: center;
          padding: 0 24px;
          font-size: 0.78rem;
          font-weight: 600;
          letter-spacing: 0.05em;
          border-right: 1px solid rgba(255,255,255,0.1);
          border-bottom: 3px solid transparent;
          transition: all 0.2s;
        }
        .skillify-tab:hover {
          background: rgba(255,255,255,0.05);
        }
        .skillify-tab.active {
          background: #0f172a;
          border-bottom: 3px solid var(--accent, #ef4444);
          color: white;
        }
      `}</style>

      {/* Top White Row */}
      <div className="skillify-top-row">
        <div className="skillify-logo-area">
          <button className="skillify-menu-btn-top" onClick={onToggleSidebar} style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", color: "#64748b", padding: 0 }}>
            <Menu size={24} />
          </button>
          <div className="skillify-logo-wrapper" onClick={() => navigate("/admin/dashboard")} style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", textDecoration: "none" }}>
            <img src="/skillify-logo.png" alt="Skillify" className="skillify-brand-image" />
            <span className="skillify-brand-tagline">Salon POS</span>
          </div>
          <div className="skillify-salon-name">{salonName}</div>
        </div>

        {/* Centered Search Bar */}
        {canGlobalSearch ? (
          <div className="skillify-search-wrap" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)" }}>
            <div className="skillify-search-bar">
              <Search size={16} color="#64748b" />
              <input
                type="text"
                placeholder="Search guests, services, products, staff, invoices..."
                value={quickSearch}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => setQuickSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearchOpen(false);
                  if (event.key === "Enter") {
                    const term = quickSearch.trim();
                    const first = searchResults[0];
                    if (first?.to) {
                      navigate(first.to);
                      setSearchOpen(false);
                      setQuickSearch("");
                    } else if (term) {
                      navigate(`/admin/customers?q=${encodeURIComponent(term)}`);
                      setSearchOpen(false);
                    }
                  }
                }}
              />
            </div>
            {searchOpen && quickSearch.trim().length >= 2 ? (
              <div className="skillify-search-dropdown" onMouseDown={(event) => event.preventDefault()}>
                {searchLoading ? <div className="skillify-search-empty">Searching workspace...</div> : null}
                {!searchLoading && !searchResults.length ? <div className="skillify-search-empty">No results found for "{quickSearch.trim()}"</div> : null}
                {!searchLoading && searchResults.map((item) => (
                  <button
                    type="button"
                    key={`${item.module}-${item.id}`}
                    className="skillify-search-result"
                    onClick={() => {
                      navigate(item.to);
                      setSearchOpen(false);
                      setQuickSearch("");
                    }}
                  >
                    <span className={`skillify-search-module-badge ${(item.module || "").toLowerCase()}`}>{item.module}</span>
                    <span className="skillify-search-result-text">
                      <strong>{item.title}</strong>
                      <small>{item.subtitle || "Open record"}</small>
                    </span>
                    <span className="skillify-search-result-nav">â†’</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="skillify-top-right">
          {/* Branch Selector â€” Owner only */}
          {isOwner ? (
          <div className="skillify-branch-wrap">
            <button className="skillify-branch-btn" onClick={() => setIsBranchOpen(!isBranchOpen)}>
              <Building2 size={14} color="#64748b" style={{ flexShrink: 0 }} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 130 }}>{selectedBranchName}</span>
              <ChevronDown size={14} color="#64748b" style={{ flexShrink: 0 }} />
            </button>
            {isBranchOpen && (
              <div className="skillify-branch-dropdown" onClick={e => e.stopPropagation()}>
                <button className={`skillify-branch-option ${!selectedBranchId ? "active" : ""}`} onClick={() => { setSelectedBranchId(""); setIsBranchOpen(false); }}>
                  <svg className="skillify-branch-option-check" viewBox="0 0 16 16" fill="none">{!selectedBranchId ? <path d="M2 8.5l4 4 8-8" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/> : null}</svg>
                  All Branches
                </button>
                {branches.filter(b => b.isActive).map(branch => (
                  <button key={branch.id} className={`skillify-branch-option ${selectedBranchId === branch.id ? "active" : ""}`} onClick={() => { setSelectedBranchId(branch.id); setIsBranchOpen(false); }}>
                    <svg className="skillify-branch-option-check" viewBox="0 0 16 16" fill="none">{selectedBranchId === branch.id ? <path d="M2 8.5l4 4 8-8" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/> : null}</svg>
                    {branch.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          ) : (
            <div className="skillify-branch-wrap">
              <span className="skillify-branch-btn" style={{ cursor: "default" }}>
                <Building2 size={14} color="#64748b" style={{ flexShrink: 0 }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 130 }}>{selectedBranchName}</span>
              </span>
            </div>
          )}

          <div className="skillify-date">{dateStr}</div>
          
          {/* Notifications */}
          {canNotifications ? <div className="skillify-icon-btn skillify-notif-wrap" onClick={() => setIsNotifOpen(!isNotifOpen)}>
            <Bell size={20} />
            {unreadCount > 0 && (
              <span style={{
                position: "absolute", top: 8, right: 8, width: 10, height: 10,
                backgroundColor: "#ef4444", borderRadius: "50%",
                boxShadow: "none"
              }}></span>
            )}
            
            {isNotifOpen && (
              <div className="notif-dropdown" onClick={e => e.stopPropagation()}>
                <div className="notif-header">
                  <h4>Notifications</h4>
                  {unreadCount > 0 && (
                    <button onClick={handleMarkAllRead}>Mark all as read</button>
                  )}
                </div>
                <div className="notif-body">
                  {notifications.length === 0 ? (
                    <div style={{ padding: "24px", textAlign: "center", color: "#94a3b8", fontSize: "0.85rem" }}>
                      No recent notifications
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <div key={notif.id} className={`notif-item ${!notif.isRead ? "unread" : ""}`} onClick={(e) => handleNotificationClick(e, notif)}>
                        <div style={{ fontSize: "1.2rem" }}>
                          {notif.type === 'APPOINTMENT' ? '\u{1F4C5}' : notif.type === 'PAYMENT' ? '\u{1F4B5}' : notif.type === 'FEEDBACK' ? '\u2B50' : '\u{1F514}'}
                        </div>
                        <div>
                          <p><strong>{notif.title}</strong> - {notif.message}</p>
                          <span>{new Date(notif.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div style={{ padding: "12px", textAlign: "center", background: "#f8fafc", borderTop: "1px solid #e2e8f0", fontSize: "0.85rem", color: "var(--accent, #3b82f6)", cursor: "pointer", fontWeight: 500 }} onClick={() => { setIsNotifOpen(false); navigate("/admin/notifications"); }}>
                  View all alerts
                </div>
              </div>
            )}
          </div> : null}
          
          {/* Settings */}
          {canSettings ? <div className="skillify-icon-btn" onClick={() => navigate('/admin/settings')}>
             <Settings size={20} /> 
          </div> : null}
          
          {/* Profile Logo */}
          {canProfile ? <div 
            className="skillify-profile-wrap"
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            style={{ 
              width: 36, height: 36, borderRadius: '50%', background: "var(--button-bg-solid, #3b82f6)", color: 'white', 
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, 
              fontSize: '0.9rem', cursor: 'pointer', marginLeft: 8, position: 'relative'
            }}
          >
            {auth?.user?.name ? auth.user.name.substring(0, 2).toUpperCase() : "AD"}
            
            {isProfileOpen && (
              <div className="profile-dropdown" onClick={e => e.stopPropagation()}>
                <div className="profile-dropdown-name">{auth?.user?.name || "Admin"}</div>
                <div className="profile-dropdown-role">{salonName}</div>
                <button 
                  className="profile-dropdown-btn primary" 
                  onClick={() => { setIsProfileOpen(false); if(onLogout) onLogout(); }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
                    Logout
                  </span>
                </button>
                {can('auditLogs') && (
                  <button 
                    className="profile-dropdown-btn secondary" 
                    onClick={() => { setIsProfileOpen(false); navigate("/admin/audit-logs"); }}
                  >
                    Activity Log
                  </button>
                )}
                <div className="profile-dropdown-version">
                  Skillify ERP v1.0.0
                </div>
              </div>
            )}
          </div> : null}
        </div>
      </div>

      {/* Dark Tabs Row */}
      {tabs.length > 0 && (
      <div className="skillify-nav-row">
        <div className="skillify-tabs" style={{ paddingLeft: 16 }}>
          {tabs.map(tab => {
             const isActive = location.pathname.startsWith(tab.path);
             return (
               <Link key={tab.path} to={tab.path} className={`skillify-tab ${isActive ? 'active' : ''}`}>
                 {tab.icon} {tab.label}
               </Link>
             )
          })}
        </div>
      </div>
      )}
    </div>
  );
}
