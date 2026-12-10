import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Globe,
  Calendar,
  MapPin,
  Tag,
  Star,
  FileText,
  Building2,
  Plus,
  Trash2,
  Save,
  ExternalLink,
  Copy,
  Check,
  Image as ImageIcon,
  Sparkles
} from "lucide-react";
import { api } from "../../api/client";
import { formatApiError } from "../../utils/apiError";
import PageLoader from "../../components/PageLoader";
import MiniWebBlogEditor from "./MiniWebBlogEditor";
import MiniWebReviewsEditor from "./MiniWebReviewsEditor";

const DEFAULT_MINI_WEB = {
  siteUrl: "",
  hero: {
    eyebrow: "WELCOME TO STYLUXE",
    titleMain: "Confidence",
    titleItalic: "Begins With Care",
    pillars: "Luxury Hair • Beauty • Grooming",
    description:
      "Discover a salon experience designed around expert care, modern style, and confidence that lasts beyond your appointment.",
    heroImage: "",
    primaryCtaText: "Book Appointment",
    secondaryCtaText: "Explore Franchise"
  },
  contact: {
    phone: "",
    whatsappNumber: "",
    email: "",
    address: "",
    instagramUrl: "",
    facebookUrl: "",
    youtubeUrl: ""
  },
  branchDetails: {},
  offers: [],
  reviews: [],
  blogs: [],
  moments: [],
  franchiseOpportunities: []
};

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const TABS = [
  { id: "overview", label: "Overview", icon: Globe },
  { id: "brand", label: "Home & Brand", icon: Sparkles },
  { id: "branches", label: "Branch Studios", icon: MapPin },
  { id: "offers", label: "Offers", icon: Tag },
  { id: "reviews", label: "Reviews", icon: Star },
  { id: "blogs", label: "News & Blogs", icon: FileText },
  { id: "franchise", label: "Franchise", icon: Building2 }
];

export default function MiniWebPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState({ error: "", success: "" });
  const [meta, setMeta] = useState({
    salon: null,
    branches: [],
    categories: [],
    services: [],
    recentBookings: []
  });
  const [config, setConfig] = useState(DEFAULT_MINI_WEB);
  const [rawSettings, setRawSettings] = useState(null);
  const [newMomentUrl, setNewMomentUrl] = useState("");
  const [pages, setPages] = useState({ bookings: 1, offers: 1, franchise: 1 });
  const PAGE_SIZE = 5;

  const renderPagination = (key, totalItems) => {
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (totalPages <= 1) return null;
    const current = Math.min(pages[key] || 1, totalPages);
    return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, paddingTop: 12, borderTop: "1px solid #e2e8f0", fontSize: 13 }}>
        <span style={{ color: "#64748b" }}>
          Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, totalItems)} of {totalItems}
        </span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            disabled={current <= 1}
            onClick={() => setPages((p) => ({ ...p, [key]: Math.max(1, current - 1) }))}
            style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", fontWeight: 600, fontSize: 12, cursor: current <= 1 ? "not-allowed" : "pointer", opacity: current <= 1 ? 0.5 : 1 }}
          >
            Previous
          </button>
          <span style={{ fontWeight: 600, color: "#334155", fontSize: 12 }}>
            Page {current} of {totalPages}
          </span>
          <button
            type="button"
            disabled={current >= totalPages}
            onClick={() => setPages((p) => ({ ...p, [key]: Math.min(totalPages, current + 1) }))}
            style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", fontWeight: 600, fontSize: 12, cursor: current >= totalPages ? "not-allowed" : "pointer", opacity: current >= totalPages ? 0.5 : 1 }}
          >
            Next
          </button>
        </div>
      </div>
    );
  };

  useEffect(() => {
    let active = true;
    const loadFromExistingEndpoints = async () => {
      // Try /owner/mini-web first (returns exact salon.slug from DB), fallback to /owner/settings
      let miniWebResData = null;
      try {
        const res = await api.get("/owner/mini-web");
        miniWebResData = res.data;
      } catch {
        miniWebResData = null;
      }

      const [settingsRes, branchesRes, servicesRes, appointmentsRes] = await Promise.allSettled([
        api.get("/owner/settings"),
        miniWebResData?.branches ? Promise.resolve({ data: miniWebResData.branches }) : api.get("/owner/branches"),
        miniWebResData?.services ? Promise.resolve({ data: miniWebResData.services }) : api.get("/owner/services"),
        miniWebResData?.recentBookings ? Promise.resolve({ data: miniWebResData.recentBookings }) : api.get("/owner/appointments")
      ]);
      const settingRow = settingsRes.status === "fulfilled" ? settingsRes.value.data : null;
      const branches = branchesRes.status === "fulfilled" && Array.isArray(branchesRes.value.data) ? branchesRes.value.data : [];
      const services = servicesRes.status === "fulfilled" && Array.isArray(servicesRes.value.data) ? servicesRes.value.data : [];
      const allAppointments = appointmentsRes.status === "fulfilled" && Array.isArray(appointmentsRes.value.data) ? appointmentsRes.value.data : [];
      const recentBookings = miniWebResData?.recentBookings
        ? miniWebResData.recentBookings
        : allAppointments.filter((a) => a.bookingChannel === "ONLINE_PLACEHOLDER").slice(0, 20);

      const adv = settingRow?.advancedSettings && typeof settingRow.advancedSettings === "object" ? settingRow.advancedSettings : {};
      const gen = adv.genericSettings && typeof adv.genericSettings === "object" ? adv.genericSettings : {};
      const mw = (miniWebResData?.miniWeb && typeof miniWebResData.miniWeb === "object" && Object.keys(miniWebResData.miniWeb).length > 0
        ? miniWebResData.miniWeb
        : null) ||
        (gen.miniWeb && typeof gen.miniWeb === "object" ? gen.miniWeb : null) ||
        (adv.miniWeb && typeof adv.miniWeb === "object" ? adv.miniWeb : {});

      if (!active) return;
      setRawSettings(settingRow);
      setMeta({
        salon: miniWebResData?.salon || {
          name: gen.salonName || "Salon",
          slug: gen.salonSlug || mw.salonSlug || "styluxe-unisex-salon",
          phone: gen.phone || "",
          email: gen.email || "",
          address: gen.address || "",
          city: gen.city || ""
        },
        branches,
        categories: Array.from(new Set(services.map((s) => s.category?.name).filter(Boolean))).map((name, i) => ({ id: String(i), name })),
        services,
        recentBookings
      });
      setConfig({
        ...DEFAULT_MINI_WEB,
        ...mw,
        hero: { ...DEFAULT_MINI_WEB.hero, ...(mw.hero || {}) },
        contact: {
          ...DEFAULT_MINI_WEB.contact,
          phone: gen.phone || "",
          email: gen.email || "",
          address: gen.address || "",
          ...(mw.contact || {})
        },
        branchDetails: mw.branchDetails && typeof mw.branchDetails === "object" ? mw.branchDetails : {},
        offers: Array.isArray(mw.offers) ? mw.offers : [],
        reviews: Array.isArray(mw.reviews) ? mw.reviews : [],
        blogs: Array.isArray(mw.blogs) ? mw.blogs : [],
        moments: Array.isArray(mw.moments) ? mw.moments : [],
        franchiseOpportunities: Array.isArray(mw.franchiseOpportunities) ? mw.franchiseOpportunities : []
      });
    };

    loadFromExistingEndpoints()
      .catch((err) => {
        if (!active) return;
        setStatus({ error: formatApiError(err, "Failed to load Mini Web settings"), success: "" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setStatus({ error: "", success: "" });
    try {
      const prevAdv = rawSettings?.advancedSettings && typeof rawSettings.advancedSettings === "object"
        ? rawSettings.advancedSettings
        : {};
      const prevGen = prevAdv.genericSettings && typeof prevAdv.genericSettings === "object"
        ? prevAdv.genericSettings
        : {};

      const miniWebPayload = {
        ...config,
        branchesSnapshot: meta.branches.map((b) => ({
          id: b.id,
          name: b.name,
          address: b.address || "",
          phone: b.phone || ""
        }))
      };

      // 1. Save directly via /owner/mini-web (always writes to global branchId: null SalonSetting)
      try {
        await api.put("/owner/mini-web", miniWebPayload);
      } catch (miniErr) {
        if (miniErr?.response?.status !== 404) throw miniErr;
        // 2. Fallback to /owner/settings if /owner/mini-web is not deployed
        const settingsPayload = {
          branchId: null,
          invoicePrefix: rawSettings?.invoicePrefix || "INV",
          invoiceFooter: rawSettings?.invoiceFooter || "",
          taxLabel: rawSettings?.taxLabel || "GST",
          paymentModes: rawSettings?.paymentModes || undefined,
          whatsappNumber: rawSettings?.whatsappNumber || undefined,
          bookingNotes: rawSettings?.bookingNotes || undefined,
          cancellationPolicy: rawSettings?.cancellationPolicy || undefined,
          allowNegativeStock: Boolean(rawSettings?.allowNegativeStock),
          paymentGatewaySettings: rawSettings?.paymentGatewaySettings || undefined,
          smsSettings: rawSettings?.smsSettings || undefined,
          advancedSettings: {
            ...prevAdv,
            miniWeb: miniWebPayload,
            genericSettings: {
              ...prevGen,
              miniWeb: miniWebPayload
            }
          }
        };
        const { data: savedRow } = await api.post("/owner/settings", settingsPayload);
        if (savedRow) setRawSettings(savedRow);
      }
      setStatus({ error: "", success: "Mini Web changes published! Styluxe Web now reflects your updates." });
    } catch (err) {
      setStatus({ error: formatApiError(err, "Could not publish Mini Web changes"), success: "" });
    } finally {
      setSaving(false);
    }
  };

  const copySlug = () => {
    const slug = meta.salon?.slug || "";
    if (!slug) return;
    navigator.clipboard?.writeText(slug).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  const updateBranchDetail = (branchId, field, value) => {
    setConfig((prev) => ({
      ...prev,
      branchDetails: {
        ...prev.branchDetails,
        [branchId]: {
          ...(prev.branchDetails[branchId] || {}),
          [field]: value
        }
      }
    }));
  };

  const addOffer = () => {
    setConfig((prev) => ({
      ...prev,
      offers: [
        {
          id: `offer-${Date.now()}`,
          title: "",
          subtitle: "",
          badge: "LIMITED OFFER",
          discountText: "",
          code: "",
          description: "",
          image: "",
          isPrimary: prev.offers.length === 0,
          isActive: true
        },
        ...prev.offers
      ]
    }));
  };

  const updateOffer = (index, field, value) => {
    setConfig((prev) => {
      const next = [...prev.offers];
      if (field === "isPrimary" && value) {
        next.forEach((item, i) => {
          next[i] = { ...item, isPrimary: i === index };
        });
      } else {
        next[index] = { ...next[index], [field]: value };
      }
      return { ...prev, offers: next };
    });
  };

  const removeOffer = (index) => {
    setConfig((prev) => ({
      ...prev,
      offers: prev.offers.filter((_, i) => i !== index)
    }));
  };

  const addFranchise = () => {
    setConfig((prev) => ({
      ...prev,
      franchiseOpportunities: [
        {
          id: `fran-${Date.now()}`,
          franchiseName: "",
          slug: "",
          country: "India",
          state: "",
          city: "",
          status: "active",
          minBudget: "₹12.5 Lakhs*",
          spaceRequired: "600 – 1,000 sq.ft",
          timelineDays: "35 – 45 Days",
          royalty: "Zero Royalty (100% Profits to You)",
          margins: "55% – 65% Gross Margins",
          primaryImage: "",
          shortDescription: "",
          description: ""
        },
        ...prev.franchiseOpportunities
      ]
    }));
  };

  const updateFranchise = (index, field, value) => {
    setConfig((prev) => {
      const next = [...prev.franchiseOpportunities];
      const updated = { ...next[index], [field]: value };
      if (field === "franchiseName" && !next[index].slug) {
        updated.slug = slugify(value);
      }
      next[index] = updated;
      return { ...prev, franchiseOpportunities: next };
    });
  };

  const removeFranchise = (index) => {
    setConfig((prev) => ({
      ...prev,
      franchiseOpportunities: prev.franchiseOpportunities.filter((_, i) => i !== index)
    }));
  };

  if (loading) return <PageLoader title="Loading Mini Web console..." />;

  const inputStyle = {
    width: "100%",
    padding: "9px 12px",
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    fontSize: 13,
    background: "#ffffff",
    color: "#0f172a",
    boxSizing: "border-box"
  };

  const labelStyle = {
    display: "block",
    fontSize: 12,
    fontWeight: 600,
    color: "#475569",
    marginBottom: 5
  };

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 20,
    marginBottom: 16
  };

  return (
    <div style={{ padding: "24px 28px", maxWidth: 1280, margin: "0 auto", fontFamily: "'Poppins', system-ui, sans-serif" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "linear-gradient(135deg, #0d3b26, #14532d)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Globe size={20} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0f172a" }}>Mini Web</h1>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "#64748b" }}>
                Manage your Styluxe Web storefront globally while appointments stay connected per branch.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {meta.salon?.slug && (
            <button
              type="button"
              onClick={copySlug}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#f8fafc", color: "#334155", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              title="Copy Salon Slug for NEXT_PUBLIC_SALON_SLUG"
            >
              {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
              Slug: <code>{meta.salon.slug}</code>
            </button>
          )}
          {config.siteUrl && (
            <a
              href={config.siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", color: "#0f172a", fontSize: 13, fontWeight: 600, textDecoration: "none" }}
            >
              <ExternalLink size={14} /> Open Live Site
            </a>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 18px", borderRadius: 8, border: "none", background: "#0d3b26", color: "#fff", fontSize: 13, fontWeight: 600, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1 }}
          >
            <Save size={15} /> {saving ? "Publishing..." : "Publish Changes"}
          </button>
        </div>
      </div>

      {/* Status banner */}
      {(status.error || status.success) && (
        <div style={{
          padding: "12px 16px",
          borderRadius: 10,
          marginBottom: 16,
          fontSize: 13,
          fontWeight: 600,
          background: status.error ? "#fef2f2" : "#f0fdf4",
          border: `1px solid ${status.error ? "#fecaca" : "#bbf7d0"}`,
          color: status.error ? "#b91c1c" : "#15803d"
        }}>
          {status.error || status.success}
        </div>
      )}

      {/* Sub-Tabs */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 20, borderBottom: "1px solid #e2e8f0", paddingBottom: 12 }}>
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                padding: "8px 14px",
                borderRadius: 8,
                border: active ? "1px solid #0d3b26" : "1px solid #e2e8f0",
                background: active ? "#0d3b26" : "#ffffff",
                color: active ? "#ffffff" : "#475569",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GLOBAL STOREFRONT OVERVIEW */}
      {activeTab === "overview" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 20 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>LIVE BRANCH STUDIOS</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "#0f172a", marginTop: 4 }}>{meta.branches.length}</div>
              <div style={{ fontSize: 12, color: "#16a34a", marginTop: 4 }}>Synced with Skillify Branches</div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>PUBLIC SERVICES</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "#0f172a", marginTop: 4 }}>
                {meta.services.filter((s) => s.isPublicVisible !== false).length}
              </div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>Across {meta.categories.length} categories</div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>PUBLISHED REVIEWS</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "#0f172a", marginTop: 4 }}>{config.reviews.length}</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>Global client &amp; partner voices</div>
            </div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>PUBLISHED BLOGS</div>
              <div style={{ fontSize: 26, fontWeight: 700, color: "#0d3b26", marginTop: 4 }}>{config.blogs.length}</div>
              <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>News &amp; beauty articles</div>
            </div>
          </div>

          <div style={{ ...cardStyle, background: "#f0fdf4", borderColor: "#bbf7d0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0d3b26" }}>
                  Branch Appointment Requests Are Managed Per Branch
                </h3>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#166534" }}>
                  Mini Web manages global storefront content shared across all branches. Incoming online appointment requests are routed directly to each branch&apos;s{" "}
                  <strong>Appointments → Mini Web Requests</strong> tab, where your branch team assigns a stylist and approves the booking.
                </p>
              </div>
              <Link
                to="/admin/appointments?tab=mini-web"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 16px",
                  borderRadius: 8,
                  background: "#0d3b26",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  textDecoration: "none",
                  whiteSpace: "nowrap"
                }}
              >
                <Calendar size={14} /> Open Mini Web Requests →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HOME & BRAND (GLOBAL) */}
      {activeTab === "brand" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Live Website URL & Hero Content</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 14 }}>
              <div>
                <label style={labelStyle}>Live Styluxe Web URL</label>
                <input
                  style={inputStyle}
                  placeholder="https://styluxesalons.com"
                  value={config.siteUrl}
                  onChange={(e) => setConfig({ ...config, siteUrl: e.target.value })}
                />
              </div>
              <div>
                <label style={labelStyle}>Hero Eyebrow</label>
                <input
                  style={inputStyle}
                  value={config.hero.eyebrow}
                  onChange={(e) => setConfig({ ...config, hero: { ...config.hero, eyebrow: e.target.value } })}
                />
              </div>
              <div>
                <label style={labelStyle}>Hero Main Title</label>
                <input
                  style={inputStyle}
                  value={config.hero.titleMain}
                  onChange={(e) => setConfig({ ...config, hero: { ...config.hero, titleMain: e.target.value } })}
                />
              </div>
              <div>
                <label style={labelStyle}>Hero Italic Title</label>
                <input
                  style={inputStyle}
                  value={config.hero.titleItalic}
                  onChange={(e) => setConfig({ ...config, hero: { ...config.hero, titleItalic: e.target.value } })}
                />
              </div>
              <div>
                <label style={labelStyle}>Hero Pillars Line</label>
                <input
                  style={inputStyle}
                  value={config.hero.pillars}
                  onChange={(e) => setConfig({ ...config, hero: { ...config.hero, pillars: e.target.value } })}
                />
              </div>
              <div>
                <label style={labelStyle}>Hero Image URL</label>
                <input
                  style={inputStyle}
                  placeholder="https://..."
                  value={config.hero.heroImage}
                  onChange={(e) => setConfig({ ...config, hero: { ...config.hero, heroImage: e.target.value } })}
                />
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <label style={labelStyle}>Hero Description</label>
              <textarea
                rows={3}
                style={inputStyle}
                value={config.hero.description}
                onChange={(e) => setConfig({ ...config, hero: { ...config.hero, description: e.target.value } })}
              />
            </div>
          </div>

          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Global Contact & Social Links</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
              <div>
                <label style={labelStyle}>Phone</label>
                <input style={inputStyle} value={config.contact.phone} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, phone: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>WhatsApp Number (with country code)</label>
                <input style={inputStyle} placeholder="919876543210" value={config.contact.whatsappNumber} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, whatsappNumber: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>Email</label>
                <input style={inputStyle} value={config.contact.email} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, email: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>Head Office Address</label>
                <input style={inputStyle} value={config.contact.address} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, address: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>Instagram URL</label>
                <input style={inputStyle} value={config.contact.instagramUrl} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, instagramUrl: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>Facebook URL</label>
                <input style={inputStyle} value={config.contact.facebookUrl} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, facebookUrl: e.target.value } })} />
              </div>
              <div>
                <label style={labelStyle}>YouTube URL</label>
                <input style={inputStyle} value={config.contact.youtubeUrl} onChange={(e) => setConfig({ ...config, contact: { ...config.contact, youtubeUrl: e.target.value } })} />
              </div>
            </div>
          </div>

          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Gallery Moments (“A Little Look Inside”)</h3>
            <p style={{ margin: "0 0 14px", fontSize: 12, color: "#64748b" }}>Image URLs shown in the studio lookbook gallery across Styluxe Web.</p>
            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <input
                style={{ ...inputStyle, flex: 1 }}
                placeholder="Paste image URL (https://...)"
                value={newMomentUrl}
                onChange={(e) => setNewMomentUrl(e.target.value)}
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newMomentUrl.trim();
                  if (!trimmed) return;
                  setConfig((prev) => ({ ...prev, moments: [...prev.moments, trimmed] }));
                  setNewMomentUrl("");
                }}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "none", background: "#0d3b26", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                <ImageIcon size={14} /> Add Photo
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
              {config.moments.map((url, idx) => (
                <div key={`${url}-${idx}`} style={{ position: "relative", border: "1px solid #e2e8f0", borderRadius: 8, overflow: "hidden", background: "#f8fafc" }}>
                  <img src={url} alt="" style={{ width: "100%", height: 100, objectFit: "cover", display: "block" }} />
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, moments: prev.moments.filter((_, i) => i !== idx) }))}
                    style={{ position: "absolute", top: 6, right: 6, background: "rgba(220,38,38,0.9)", color: "#fff", border: "none", borderRadius: 6, padding: 4, cursor: "pointer" }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BRANCH STUDIOS */}
      {activeTab === "branches" && (
        <div>
          <div style={{ ...cardStyle, background: "#f0fdf4", borderColor: "#bbf7d0" }}>
            <div style={{ fontSize: 13, color: "#166534", fontWeight: 600 }}>
              Branch locations are automatically pulled from Skillify Branches. When guests book an appointment on a studio page, it is routed directly to that branch&apos;s Appointments calendar.
            </div>
          </div>
          {meta.branches.map((branch) => {
            const detail = config.branchDetails[branch.id] || {};
            return (
              <div key={branch.id} style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>{branch.name}</h3>
                    <div style={{ fontSize: 12, color: "#64748b" }}>{branch.address || "No address set in Branches"} · {branch.phone || "No phone"}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 600, background: "#f1f5f9", color: "#475569", padding: "4px 10px", borderRadius: 6 }}>
                    Branch ID: {branch.id}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                  <div>
                    <label style={labelStyle}>Locality / Area</label>
                    <input style={inputStyle} placeholder="e.g. Kompally" value={detail.locality || ""} onChange={(e) => updateBranchDetail(branch.id, "locality", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>City</label>
                    <input style={inputStyle} placeholder="e.g. Hyderabad" value={detail.city || ""} onChange={(e) => updateBranchDetail(branch.id, "city", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>State</label>
                    <input style={inputStyle} placeholder="e.g. Telangana" value={detail.state || ""} onChange={(e) => updateBranchDetail(branch.id, "state", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>Display Hours</label>
                    <input style={inputStyle} placeholder="9:30 AM – 9:30 PM" value={detail.hours || ""} onChange={(e) => updateBranchDetail(branch.id, "hours", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>Cover Image URL</label>
                    <input style={inputStyle} placeholder="https://..." value={detail.coverImage || ""} onChange={(e) => updateBranchDetail(branch.id, "coverImage", e.target.value)} />
                  </div>
                  <div>
                    <label style={labelStyle}>Google Maps URL</label>
                    <input style={inputStyle} placeholder="https://maps.google.com/..." value={detail.mapUrl || ""} onChange={(e) => updateBranchDetail(branch.id, "mapUrl", e.target.value)} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: OFFERS (GLOBAL) */}
      {activeTab === "offers" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Global Offers ({config.offers.length})</h3>
            <button type="button" onClick={addOffer} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "none", background: "#0d3b26", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Plus size={14} /> Add Offer
            </button>
          </div>
          {config.offers
            .map((offer, idx) => ({ offer, idx }))
            .slice((pages.offers - 1) * PAGE_SIZE, pages.offers * PAGE_SIZE)
            .map(({ offer, idx }) => (
            <div key={offer.id || idx} style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "#0f172a", cursor: "pointer" }}>
                    <input type="checkbox" checked={offer.isActive !== false} onChange={(e) => updateOffer(idx, "isActive", e.target.checked)} />
                    Active
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "#15803d", cursor: "pointer" }}>
                    <input type="checkbox" checked={Boolean(offer.isPrimary)} onChange={(e) => updateOffer(idx, "isPrimary", e.target.checked)} />
                    Primary Highlight Offer
                  </label>
                </div>
                <button type="button" onClick={() => removeOffer(idx)} style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 6, padding: "5px 10px", fontSize: 12, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Trash2 size={13} /> Delete
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
                <div>
                  <label style={labelStyle}>Title *</label>
                  <input style={inputStyle} placeholder="e.g. Flat 20% Off Hair Spa" value={offer.title || ""} onChange={(e) => updateOffer(idx, "title", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Badge / Tag</label>
                  <input style={inputStyle} placeholder="LIMITED OFFER" value={offer.badge || ""} onChange={(e) => updateOffer(idx, "badge", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Discount Text</label>
                  <input style={inputStyle} placeholder="20% OFF" value={offer.discountText || ""} onChange={(e) => updateOffer(idx, "discountText", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Coupon Code</label>
                  <input style={inputStyle} placeholder="STYLUXE20" value={offer.code || ""} onChange={(e) => updateOffer(idx, "code", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Image URL</label>
                  <input style={inputStyle} placeholder="https://..." value={offer.image || ""} onChange={(e) => updateOffer(idx, "image", e.target.value)} />
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={labelStyle}>Description</label>
                <textarea rows={2} style={inputStyle} value={offer.description || ""} onChange={(e) => updateOffer(idx, "description", e.target.value)} />
              </div>
            </div>
          ))}
          {renderPagination("offers", config.offers.length)}
        </div>
      )}

      {/* TAB 5: REVIEWS (GLOBAL) */}
      {activeTab === "reviews" && (
        <MiniWebReviewsEditor
          reviews={config.reviews}
          branches={meta.branches}
          defaultCity={meta.salon?.city || ""}
          onChange={(nextReviews) => setConfig((prev) => ({ ...prev, reviews: nextReviews }))}
          onStatus={setStatus}
        />
      )}

      {/* TAB 6: BLOGS (GLOBAL) */}
      {activeTab === "blogs" && (
        <MiniWebBlogEditor
          blogs={config.blogs}
          onChange={(nextBlogs) => setConfig((prev) => ({ ...prev, blogs: nextBlogs }))}
          onStatus={setStatus}
        />
      )}

      {/* TAB 7: FRANCHISE OPPORTUNITIES (GLOBAL) */}
      {activeTab === "franchise" && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Franchise Opportunities ({config.franchiseOpportunities.length})</h3>
            <button type="button" onClick={addFranchise} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "none", background: "#0d3b26", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <Plus size={14} /> Add Opportunity
            </button>
          </div>
          {config.franchiseOpportunities
            .map((item, idx) => ({ item, idx }))
            .slice((pages.franchise - 1) * PAGE_SIZE, pages.franchise * PAGE_SIZE)
            .map(({ item, idx }) => (
            <div key={item.id || idx} style={cardStyle}>
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                <button type="button" onClick={() => removeFranchise(idx)} style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 6, padding: "5px 10px", fontSize: 12, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <Trash2 size={13} /> Delete
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
                <div>
                  <label style={labelStyle}>Franchise Title *</label>
                  <input style={inputStyle} placeholder="Styluxe Salon – Pune" value={item.franchiseName || ""} onChange={(e) => updateFranchise(idx, "franchiseName", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Slug</label>
                  <input style={inputStyle} value={item.slug || ""} onChange={(e) => updateFranchise(idx, "slug", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>City</label>
                  <input style={inputStyle} value={item.city || ""} onChange={(e) => updateFranchise(idx, "city", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>State</label>
                  <input style={inputStyle} value={item.state || ""} onChange={(e) => updateFranchise(idx, "state", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Min Budget</label>
                  <input style={inputStyle} value={item.minBudget || ""} onChange={(e) => updateFranchise(idx, "minBudget", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Space Required</label>
                  <input style={inputStyle} value={item.spaceRequired || ""} onChange={(e) => updateFranchise(idx, "spaceRequired", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Primary Image URL</label>
                  <input style={inputStyle} placeholder="https://..." value={item.primaryImage || ""} onChange={(e) => updateFranchise(idx, "primaryImage", e.target.value)} />
                </div>
              </div>
              <div style={{ marginTop: 10 }}>
                <label style={labelStyle}>Short Description</label>
                <textarea rows={2} style={inputStyle} value={item.shortDescription || ""} onChange={(e) => updateFranchise(idx, "shortDescription", e.target.value)} />
              </div>
            </div>
          ))}
          {renderPagination("franchise", config.franchiseOpportunities.length)}
        </div>
      )}
    </div>
  );
}
