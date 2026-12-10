import { useState } from "react";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  Eye,
  Edit3,
  Image as ImageIcon,
  Sparkles,
  Table as TableIcon,
  Quote,
  List,
  BookOpen,
  Search,
  ChevronDown,
  ChevronUp,
  Star
} from "lucide-react";
import { api } from "../../api/client";
import { formatApiError } from "../../utils/apiError";

const CATEGORIES = [
  "Hair Care",
  "Skin & Glow",
  "Grooming & Bridal",
  "Salon Franchise",
  "Beauty & Care"
];

const slugify = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const createEmptyBlog = () => ({
  id: `blog-${Date.now()}`,
  title: "",
  slug: "",
  subtitle: "",
  excerpt: "",
  category: "Hair Care",
  readTime: "5 min read",
  date: new Date().toISOString().slice(0, 10),
  isFeatured: false,
  status: "published",
  authorName: "Styluxe Editorial Team",
  authorRole: "Styluxe Beauty & Research",
  authorAvatar: "",
  tags: "Hair Care, Salon Tips",
  coverImage: "",
  metaDescription: "",
  intro: "",
  keyTakeaway: "",
  sections: [
    {
      id: "section-1",
      heading: "1. Key Highlights",
      bodyText: "",
      bulletPoints: [],
      quote: "",
      tableData: null
    }
  ],
  conclusion: ""
});

const createSampleBlog = () => ({
  id: `blog-${Date.now()}`,
  title: "Keratin vs. Hair Botox: Complete Guide for Smooth, Healthy Hair",
  slug: `keratin-vs-hair-botox-guide-${Date.now().toString().slice(-4)}`,
  subtitle: "How to choose the right salon smoothing ritual for Indian humidity and lasting shine.",
  excerpt: "Compare Keratin Smoothing and Deep-Repair Hair Botox across frizz control, longevity, and home aftercare.",
  category: "Hair Care",
  readTime: "6 min read",
  date: new Date().toISOString().slice(0, 10),
  isFeatured: true,
  status: "published",
  authorName: "Styluxe Hair Directors",
  authorRole: "Senior Styling & Hair Science",
  authorAvatar: "",
  tags: "Keratin, Hair Botox, Frizz Control, Hair Spa",
  coverImage: "",
  metaDescription: "Compare Keratin Smoothing vs Hair Botox for Indian hair types, monsoon frizz control, and aftercare.",
  intro: "Choosing between Keratin Smoothing and Hair Botox depends on your hair porosity, styling routine, and how much natural wave you want to retain.",
  keyTakeaway: "Choose Keratin Smoothing for 3–5 months of sleek humidity protection, or Hair Botox for deep protein-and-lipid repair without altering your natural curl pattern.",
  sections: [
    {
      id: "how-they-work",
      heading: "1. How Each Treatment Works on Hair Fiber",
      bodyText: "Keratin coats and seals the outer cuticle to block humidity and reduce blow-dry time by half.\n\nHair Botox penetrates deep inside damaged cortex strands with amino acids, collagen, and botanical oils to restore elasticity and bounce.",
      bulletPoints: [
        "Keratin Smoothing: Best for frizzy, unruly, or coarse hair needing sleek manageability.",
        "Hair Botox: Ideal for bleached, colour-treated, or heat-damaged hair needing intense nourishment.",
        "Both rituals are 100% safe when performed with authentic salon-grade formulas."
      ],
      quote: "Healthy shine starts with diagnosing hair porosity first—never treat every hair texture with the same formula.",
      tableData: null
    },
    {
      id: "comparison-table",
      heading: "2. Side-by-Side Comparison",
      bodyText: "Here is a quick overview to help you decide before your studio consultation:",
      bulletPoints: [],
      quote: "",
      tableData: {
        headers: ["Parameter", "Keratin Smoothing", "Hair Botox"],
        rows: [
          ["Primary Goal", "Frizz control & sleekness", "Deep repair & glossy volume"],
          ["Effect on Waves", "Relaxes & smooths waves", "Keeps natural movement"],
          ["Longevity", "3 – 5 Months", "2 – 4 Months"],
          ["Session Duration", "2.5 – 3 Hours", "1.5 – 2 Hours"]
        ]
      }
    }
  ],
  conclusion: "Book a complimentary 10-minute hair diagnostic at your nearest Styluxe Salon so our stylists can customize the ideal ritual for your hair."
});

function normalizeBlogForEditor(raw) {
  const b = raw || {};
  const structured = b.content && typeof b.content === "object" ? b.content : null;
  const sections = Array.isArray(b.sections)
    ? b.sections
    : Array.isArray(structured?.sections)
      ? structured.sections
      : [];

  return {
    ...createEmptyBlog(),
    ...b,
    coverImage: b.coverImage || b.image || "",
    readTime: b.readTime || b.readingTime || "5 min read",
    date: b.date || b.publishDate || new Date().toISOString().slice(0, 10),
    authorName: b.authorName || b.author?.name || (typeof b.author === "string" ? b.author : "Styluxe Editorial Team"),
    authorRole: b.authorRole || b.author?.role || b.authorDesignation || "Styluxe Beauty & Research",
    authorAvatar: b.authorAvatar || b.author?.avatar || "",
    tags: Array.isArray(b.tags) ? b.tags.join(", ") : (b.tags || b.seoKeywords || ""),
    intro: b.intro ?? structured?.intro ?? (typeof b.content === "string" ? b.content : ""),
    keyTakeaway: b.keyTakeaway ?? structured?.keyTakeaway ?? "",
    conclusion: b.conclusion ?? structured?.conclusion ?? "",
    sections: sections.length
      ? sections.map((sec, idx) => ({
          id: sec.id || slugify(sec.heading) || `section-${idx + 1}`,
          heading: sec.heading || "",
          bodyText: sec.bodyText !== undefined
            ? sec.bodyText
            : Array.isArray(sec.body)
              ? sec.body.join("\n\n")
              : String(sec.body || ""),
          bulletPoints: Array.isArray(sec.bulletPoints) ? sec.bulletPoints : [],
          quote: sec.quote || "",
          tableData: sec.tableData && Array.isArray(sec.tableData.headers) ? sec.tableData : null
        }))
      : [
          {
            id: "section-1",
            heading: "1. Key Highlights",
            bodyText: "",
            bulletPoints: [],
            quote: "",
            tableData: null
          }
        ]
  };
}

export default function MiniWebBlogEditor({ blogs = [], onChange, onStatus }) {
  const [editingIndex, setEditingIndex] = useState(null);
  const [mode, setMode] = useState("edit"); // edit | preview
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [showSeo, setShowSeo] = useState(false);

  const PAGE_SIZE = 6;
  const isEditing = editingIndex !== null && blogs[editingIndex];
  const current = isEditing ? normalizeBlogForEditor(blogs[editingIndex]) : null;

  const commitCurrent = (updatedBlog) => {
    if (!isEditing) return;
    const next = [...blogs];
    next[editingIndex] = {
      ...updatedBlog,
      image: updatedBlog.coverImage || "",
      readingTime: updatedBlog.readTime || "5 min read"
    };
    onChange(next);
  };

  const updateField = (field, value) => {
    if (!current) return;
    const updated = { ...current, [field]: value };
    if (field === "title" && (!current.slug || current.slug === slugify(current.title))) {
      updated.slug = slugify(value);
    }
    commitCurrent(updated);
  };

  const handleAddBlank = () => {
    const fresh = createEmptyBlog();
    onChange([fresh, ...blogs]);
    setEditingIndex(0);
    setMode("edit");
    setPage(1);
  };

  const handleAddSample = () => {
    const sample = createSampleBlog();
    onChange([sample, ...blogs]);
    setEditingIndex(0);
    setMode("edit");
    setPage(1);
    onStatus?.({
      error: "",
      success: "Rich sample blog template added! Edit it and click 'Publish Changes' to go live."
    });
  };

  const handleToggleFeatured = (index, e) => {
    e?.stopPropagation();
    const next = [...blogs];
    const isNowFeatured = !next[index]?.isFeatured;
    next[index] = { ...next[index], isFeatured: isNowFeatured };
    onChange(next);
    onStatus?.({
      error: "",
      success: isNowFeatured
        ? "Marked as ★ Featured Article. Click 'Publish Changes' to save."
        : "Removed from Featured Articles. Click 'Publish Changes' to save."
    });
  };

  const handleDelete = (index, e) => {
    e?.stopPropagation();
    if (!window.confirm("Delete this blog article? Click 'Publish Changes' afterward to save.")) return;
    const next = blogs.filter((_, i) => i !== index);
    onChange(next);
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
  };

  const handleCoverUpload = async (file) => {
    if (!file || !current) return;
    setUploadingCover(true);
    onStatus?.({ error: "", success: "" });
    try {
      const formData = new FormData();
      formData.append("image", file);
      const { data } = await api.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      if (data?.url) {
        updateField("coverImage", data.url);
        onStatus?.({
          error: "",
          success: "Cover image uploaded to Cloudinary. Click 'Publish Changes' to save."
        });
      }
    } catch (err) {
      onStatus?.({ error: formatApiError(err, "Failed to upload cover image"), success: "" });
    } finally {
      setUploadingCover(false);
    }
  };

  // Section helpers
  const updateSection = (secIdx, patch) => {
    if (!current) return;
    const nextSections = current.sections.map((s, i) => (i === secIdx ? { ...s, ...patch } : s));
    commitCurrent({ ...current, sections: nextSections });
  };

  const addSection = () => {
    if (!current) return;
    const nextNum = current.sections.length + 1;
    commitCurrent({
      ...current,
      sections: [
        ...current.sections,
        {
          id: `section-${Date.now()}`,
          heading: `${nextNum}. New Section`,
          bodyText: "",
          bulletPoints: [],
          quote: "",
          tableData: null
        }
      ]
    });
  };

  const removeSection = (secIdx) => {
    if (!current || current.sections.length <= 1) return;
    commitCurrent({
      ...current,
      sections: current.sections.filter((_, i) => i !== secIdx)
    });
  };

  const moveSection = (secIdx, dir) => {
    if (!current) return;
    const target = secIdx + dir;
    if (target < 0 || target >= current.sections.length) return;
    const next = [...current.sections];
    [next[secIdx], next[target]] = [next[target], next[secIdx]];
    commitCurrent({ ...current, sections: next });
  };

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

  // ==================== VIEW 1: ARTICLES CARD GRID (DEFAULT) ====================
  if (!isEditing) {
    const filtered = blogs
      .map((raw, idx) => ({ blog: normalizeBlogForEditor(raw), idx }))
      .filter(({ blog }) => {
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          (blog.title || "").toLowerCase().includes(q) ||
          (blog.excerpt || "").toLowerCase().includes(q) ||
          (blog.category || "").toLowerCase().includes(q);
        const matchCategory = categoryFilter === "all" || blog.category === categoryFilter;
        const matchStatus =
          statusFilter === "all" ||
          (statusFilter === "featured" && Boolean(blog.isFeatured)) ||
          (statusFilter === "published" && (blog.status || "published") === "published") ||
          (statusFilter === "draft" && blog.status === "draft");
        return matchSearch && matchCategory && matchStatus;
      });

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages);
    const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    return (
      <div>
        {/* Top Action Bar */}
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
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
                News &amp; Blog Articles ({blogs.length})
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
                Click any article card to open the editor, toggle ★ Featured, or create a new post. Click{" "}
                <strong>Publish Changes</strong> to update Styluxe Web.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleAddSample}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 14px",
                  borderRadius: 8,
                  border: "1px solid #bbf7d0",
                  background: "#f0fdf4",
                  color: "#15803d",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                <Sparkles size={14} /> + Rich Sample Template
              </button>
              <button
                type="button"
                onClick={handleAddBlank}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "9px 16px",
                  borderRadius: 8,
                  border: "none",
                  background: "#0d3b26",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer"
                }}
              >
                <Plus size={15} /> + New Article
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ position: "relative", flex: "1 1 240px" }}>
              <Search
                size={15}
                style={{
                  position: "absolute",
                  left: 11,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "#94a3b8"
                }}
              />
              <input
                style={{ ...inputStyle, paddingLeft: 34 }}
                placeholder="Search articles by title, excerpt, or category..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <select
              style={{ ...inputStyle, width: "auto", minWidth: 165 }}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              style={{ ...inputStyle, width: "auto", minWidth: 150 }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Status</option>
              <option value="published">Published (Live)</option>
              <option value="draft">Draft</option>
              <option value="featured">★ Featured Only</option>
            </select>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div
            style={{
              background: "#fff",
              border: "1px dashed #cbd5e1",
              borderRadius: 14,
              padding: "48px 24px",
              textAlign: "center"
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                background: "#f0fdf4",
                color: "#0d3b26",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 12
              }}
            >
              <BookOpen size={22} />
            </div>
            <h4 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              {blogs.length === 0 ? "No blog articles yet" : "No articles match your filters"}
            </h4>
            <p style={{ margin: "0 auto 18px", maxWidth: 420, fontSize: 13, color: "#64748b" }}>
              {blogs.length === 0
                ? "Create your first beauty, hair care, or franchise article to publish on your Styluxe Web /news page."
                : "Try clearing your search query or switching filters."}
            </p>
            {blogs.length === 0 && (
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={handleAddBlank}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "9px 16px",
                    borderRadius: 8,
                    border: "none",
                    background: "#0d3b26",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  <Plus size={15} /> Create First Article
                </button>
                <button
                  type="button"
                  onClick={handleAddSample}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "9px 16px",
                    borderRadius: 8,
                    border: "1px solid #bbf7d0",
                    background: "#f0fdf4",
                    color: "#15803d",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer"
                  }}
                >
                  <Sparkles size={14} /> Try Sample Template
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Articles Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                gap: 16
              }}
            >
              {paginated.map(({ blog, idx }) => (
                <div
                  key={blog.id || idx}
                  onClick={() => {
                    setEditingIndex(idx);
                    setMode("edit");
                  }}
                  style={{
                    background: "#fff",
                    border: blog.isFeatured ? "1px solid #f59e0b" : "1px solid #e2e8f0",
                    borderRadius: 12,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    cursor: "pointer",
                    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)"
                  }}
                >
                  <div>
                    {blog.coverImage ? (
                      <img
                        src={blog.coverImage}
                        alt={blog.title || "Article cover"}
                        style={{ width: "100%", height: 145, objectFit: "cover", display: "block" }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "100%",
                          height: 110,
                          background: "linear-gradient(135deg, #f0fdf4, #ecfdf5)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#0d3b26"
                        }}
                      >
                        <BookOpen size={28} opacity={0.45} />
                      </div>
                    )}

                    <div style={{ padding: 16 }}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 6,
                            background: "#f1f5f9",
                            color: "#334155"
                          }}
                        >
                          {blog.category || "Beauty & Care"}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 6,
                            background: (blog.status || "published") === "published" ? "#ecfdf5" : "#f8fafc",
                            color: (blog.status || "published") === "published" ? "#047857" : "#64748b"
                          }}
                        >
                          {(blog.status || "published") === "published" ? "Published" : "Draft"}
                        </span>
                        {blog.isFeatured && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: 6,
                              background: "#fef3c7",
                              color: "#92400e"
                            }}
                          >
                            ★ Featured
                          </span>
                        )}
                      </div>

                      <h4
                        style={{
                          margin: "0 0 6px",
                          fontSize: 15,
                          fontWeight: 700,
                          color: "#0f172a",
                          lineHeight: 1.35
                        }}
                      >
                        {blog.title || "Untitled Article"}
                      </h4>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 12,
                          color: "#64748b",
                          lineHeight: 1.5,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden"
                        }}
                      >
                        {blog.excerpt || blog.subtitle || "Click to write article content..."}
                      </p>
                      <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 8 }}>
                        {blog.date} · {blog.readTime || "5 min read"}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      padding: "10px 16px",
                      borderTop: "1px solid #f1f5f9",
                      background: "#fafbfc"
                    }}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingIndex(idx);
                        setMode("edit");
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "6px 12px",
                        borderRadius: 7,
                        border: "1px solid #cbd5e1",
                        background: "#fff",
                        color: "#0f172a",
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer"
                      }}
                    >
                      <Edit3 size={13} /> Edit
                    </button>

                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <button
                        type="button"
                        onClick={(e) => handleToggleFeatured(idx, e)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          padding: "6px 10px",
                          borderRadius: 7,
                          border: blog.isFeatured ? "1px solid #fcd34d" : "1px solid #e2e8f0",
                          background: blog.isFeatured ? "#fffbeb" : "#fff",
                          color: blog.isFeatured ? "#b45309" : "#64748b",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer"
                        }}
                      >
                        <Star
                          size={13}
                          fill={blog.isFeatured ? "#f59e0b" : "none"}
                          color={blog.isFeatured ? "#f59e0b" : "#64748b"}
                        />
                        {blog.isFeatured ? "Featured" : "Feature"}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDelete(idx, e)}
                        title="Delete Article"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "6px 8px",
                          borderRadius: 7,
                          border: "1px solid #fecaca",
                          background: "#fef2f2",
                          color: "#dc2626",
                          cursor: "pointer"
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 18,
                  padding: "12px 16px",
                  background: "#fff",
                  border: "1px solid #e2e8f0",
                  borderRadius: 10,
                  fontSize: 13
                }}
              >
                <span style={{ color: "#64748b" }}>
                  Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length} articles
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

  // ==================== VIEW 2: FOCUSED ARTICLE EDITOR ====================
  return (
    <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
      {/* Top Bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          paddingBottom: 16,
          marginBottom: 18,
          borderBottom: "1px solid #e2e8f0"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            type="button"
            onClick={() => setEditingIndex(null)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "7px 12px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#0f172a",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <ArrowLeft size={14} /> Back to All Articles
          </button>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
            {current.title || "New Article"}
          </h3>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            onClick={() => setMode("edit")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 12px",
              borderRadius: 8,
              border: mode === "edit" ? "1px solid #0d3b26" : "1px solid #cbd5e1",
              background: mode === "edit" ? "#0d3b26" : "#fff",
              color: mode === "edit" ? "#fff" : "#334155",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <Edit3 size={13} /> Edit
          </button>
          <button
            type="button"
            onClick={() => setMode("preview")}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 12px",
              borderRadius: 8,
              border: mode === "preview" ? "1px solid #0d3b26" : "1px solid #cbd5e1",
              background: mode === "preview" ? "#0d3b26" : "#fff",
              color: mode === "preview" ? "#fff" : "#334155",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <Eye size={13} /> Preview
          </button>
          <button
            type="button"
            onClick={(e) => handleDelete(editingIndex, e)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 12px",
              borderRadius: 8,
              border: "1px solid #fecaca",
              background: "#fef2f2",
              color: "#dc2626",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </div>

      {mode === "preview" ? (
        <div style={{ maxWidth: 760, margin: "0 auto", padding: "8px 0" }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#f0fdf4", color: "#0d3b26" }}>
              {current.category}
            </span>
            {current.isFeatured && (
              <span style={{ fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999, background: "#fef3c7", color: "#92400e" }}>
                ★ Featured
              </span>
            )}
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: 28, lineHeight: 1.25, color: "#0f172a" }}>
            {current.title || "Untitled Article"}
          </h1>
          {current.subtitle && (
            <p style={{ margin: "0 0 14px", fontSize: 16, color: "#475569" }}>{current.subtitle}</p>
          )}
          <div style={{ fontSize: 12, color: "#64748b", marginBottom: 18 }}>
            By <strong>{current.authorName}</strong> · {current.date} · {current.readTime}
          </div>
          {current.coverImage && (
            <img
              src={current.coverImage}
              alt={current.title}
              style={{ width: "100%", maxHeight: 340, objectFit: "cover", borderRadius: 12, marginBottom: 20 }}
            />
          )}
          {current.intro && <p style={{ fontSize: 15, lineHeight: 1.7, color: "#1e293b" }}>{current.intro}</p>}
          {current.keyTakeaway && (
            <div style={{ padding: 16, borderRadius: 10, background: "#f0fdf4", borderLeft: "4px solid #0d3b26", margin: "16px 0" }}>
              <strong style={{ color: "#0d3b26", fontSize: 13 }}>Key Takeaway:</strong>
              <p style={{ margin: "4px 0 0", fontSize: 14, color: "#1e293b" }}>{current.keyTakeaway}</p>
            </div>
          )}
          {current.sections.map((sec, i) => (
            <div key={sec.id || i} style={{ marginTop: 22 }}>
              {sec.heading && <h2 style={{ fontSize: 20, color: "#0f172a", marginBottom: 8 }}>{sec.heading}</h2>}
              {sec.bodyText &&
                sec.bodyText.split(/\n\s*\n/).map((para, pIdx) => (
                  <p key={pIdx} style={{ fontSize: 15, lineHeight: 1.7, color: "#334155" }}>
                    {para}
                  </p>
                ))}
              {sec.bulletPoints?.length > 0 && (
                <ul style={{ paddingLeft: 20, color: "#334155", fontSize: 14, lineHeight: 1.7 }}>
                  {sec.bulletPoints.map((bp, bIdx) => (
                    <li key={bIdx}>{bp}</li>
                  ))}
                </ul>
              )}
              {sec.quote && (
                <blockquote style={{ margin: "14px 0", padding: "12px 16px", borderLeft: "3px solid #d97706", background: "#fffbeb", fontStyle: "italic", color: "#78350f" }}>
                  “{sec.quote}”
                </blockquote>
              )}
            </div>
          ))}
          {current.conclusion && (
            <div style={{ marginTop: 24, paddingTop: 16, borderTop: "1px solid #e2e8f0" }}>
              <p style={{ fontSize: 15, lineHeight: 1.7, color: "#1e293b", fontWeight: 500 }}>{current.conclusion}</p>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {/* Core Fields */}
          <div>
            <label style={labelStyle}>Article Title *</label>
            <input
              style={inputStyle}
              placeholder="e.g. Keratin vs. Hair Botox: Complete Guide"
              value={current.title}
              onChange={(e) => updateField("title", e.target.value)}
            />
          </div>

          <div>
            <label style={labelStyle}>Subtitle</label>
            <input
              style={inputStyle}
              placeholder="Short engaging subheadline..."
              value={current.subtitle}
              onChange={(e) => updateField("subtitle", e.target.value)}
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
            <div>
              <label style={labelStyle}>URL Slug *</label>
              <input
                style={inputStyle}
                value={current.slug}
                onChange={(e) => updateField("slug", slugify(e.target.value))}
              />
            </div>
            <div>
              <label style={labelStyle}>Category</label>
              <select style={inputStyle} value={current.category} onChange={(e) => updateField("category", e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Publish Date</label>
              <input type="date" style={inputStyle} value={current.date} onChange={(e) => updateField("date", e.target.value)} />
            </div>
            <div>
              <label style={labelStyle}>Status</label>
              <select style={inputStyle} value={current.status || "published"} onChange={(e) => updateField("status", e.target.value)}>
                <option value="published">Published (Live)</option>
                <option value="draft">Draft (Hidden)</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#0f172a", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={Boolean(current.isFeatured)}
                onChange={(e) => updateField("isFeatured", e.target.checked)}
              />
              ★ Featured Article (highlighted on /news &amp; Home Page)
            </label>
          </div>

          {/* Cover Image (Cloudinary) */}
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: "#f8fafc",
              border: "1px solid #e2e8f0",
              display: "flex",
              alignItems: "center",
              gap: 14,
              flexWrap: "wrap"
            }}
          >
            {current.coverImage ? (
              <img
                src={current.coverImage}
                alt="Cover"
                style={{ width: 92, height: 64, borderRadius: 8, objectFit: "cover", border: "1px solid #cbd5e1" }}
              />
            ) : (
              <div style={{ width: 92, height: 64, borderRadius: 8, background: "#e2e8f0", color: "#64748b", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <ImageIcon size={22} />
              </div>
            )}
            <div style={{ flex: 1, minWidth: 220 }}>
              <label style={labelStyle}>Cover Image (Cloudinary)</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 13px",
                    borderRadius: 8,
                    background: "#0d3b26",
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: uploadingCover ? "not-allowed" : "pointer",
                    opacity: uploadingCover ? 0.7 : 1
                  }}
                >
                  <ImageIcon size={14} />
                  {uploadingCover ? "Uploading..." : current.coverImage ? "Change Cover" : "Upload Cover"}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    disabled={uploadingCover}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleCoverUpload(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                <input
                  style={{ ...inputStyle, flex: 1, minWidth: 180 }}
                  placeholder="Or paste Cloudinary image URL..."
                  value={current.coverImage}
                  onChange={(e) => updateField("coverImage", e.target.value)}
                />
                {current.coverImage && (
                  <button
                    type="button"
                    onClick={() => updateField("coverImage", "")}
                    style={{ background: "none", border: "none", color: "#dc2626", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Excerpt & Intro */}
          <div>
            <label style={labelStyle}>Card Excerpt (Shown on /news &amp; Home Cards)</label>
            <textarea rows={2} style={inputStyle} value={current.excerpt} onChange={(e) => updateField("excerpt", e.target.value)} />
          </div>

          <div>
            <label style={labelStyle}>Opening Introduction</label>
            <textarea rows={3} style={inputStyle} value={current.intro} onChange={(e) => updateField("intro", e.target.value)} />
          </div>

          <div>
            <label style={labelStyle}>Key Takeaway Callout (Optional)</label>
            <textarea rows={2} style={inputStyle} value={current.keyTakeaway} onChange={(e) => updateField("keyTakeaway", e.target.value)} />
          </div>

          {/* Sections */}
          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h4 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                Article Sections ({current.sections.length})
              </h4>
              <button
                type="button"
                onClick={addSection}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 12px", borderRadius: 8, border: "none", background: "#0d3b26", color: "#fff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                <Plus size={14} /> Add Section
              </button>
            </div>

            {current.sections.map((sec, sIdx) => (
              <div key={sec.id || sIdx} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 14, marginBottom: 12, background: "#fafbfc" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <strong style={{ fontSize: 13, color: "#0f172a" }}>Section {sIdx + 1}</strong>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button type="button" onClick={() => moveSection(sIdx, -1)} disabled={sIdx === 0} style={{ padding: 5, borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
                      <ArrowUp size={13} />
                    </button>
                    <button type="button" onClick={() => moveSection(sIdx, 1)} disabled={sIdx === current.sections.length - 1} style={{ padding: 5, borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
                      <ArrowDown size={13} />
                    </button>
                    {current.sections.length > 1 && (
                      <button type="button" onClick={() => removeSection(sIdx)} style={{ padding: 5, borderRadius: 6, border: "1px solid #fecaca", background: "#fef2f2", color: "#dc2626", cursor: "pointer" }}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: "grid", gap: 10 }}>
                  <div>
                    <label style={labelStyle}>Section Heading</label>
                    <input style={inputStyle} value={sec.heading} onChange={(e) => updateSection(sIdx, { heading: e.target.value })} />
                  </div>
                  <div>
                    <label style={labelStyle}>Body Paragraphs (separate paragraphs with a blank line)</label>
                    <textarea rows={4} style={inputStyle} value={sec.bodyText} onChange={(e) => updateSection(sIdx, { bodyText: e.target.value })} />
                  </div>
                  <div>
                    <label style={labelStyle}><List size={12} style={{ verticalAlign: "middle" }} /> Bullet Points (one per line, optional)</label>
                    <textarea
                      rows={3}
                      style={inputStyle}
                      value={(sec.bulletPoints || []).join("\n")}
                      onChange={(e) =>
                        updateSection(sIdx, {
                          bulletPoints: e.target.value.split("\n").map((l) => l.trim()).filter(Boolean)
                        })
                      }
                    />
                  </div>
                  <div>
                    <label style={labelStyle}><Quote size={12} style={{ verticalAlign: "middle" }} /> Pull Quote (Optional)</label>
                    <input style={inputStyle} value={sec.quote || ""} onChange={(e) => updateSection(sIdx, { quote: e.target.value })} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Conclusion */}
          <div>
            <label style={labelStyle}>Conclusion / Closing CTA</label>
            <textarea rows={3} style={inputStyle} value={current.conclusion} onChange={(e) => updateField("conclusion", e.target.value)} />
          </div>

          {/* Collapsible Author & SEO */}
          <div style={{ border: "1px solid #e2e8f0", borderRadius: 10, overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => setShowSeo((v) => !v)}
              style={{
                width: "100%",
                padding: "11px 14px",
                background: "#f8fafc",
                border: "none",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 13,
                fontWeight: 600,
                color: "#334155",
                cursor: "pointer"
              }}
            >
              <span>Author, Read Time &amp; SEO Metadata (Optional)</span>
              {showSeo ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {showSeo && (
              <div style={{ padding: 14, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
                <div>
                  <label style={labelStyle}>Author Name</label>
                  <input style={inputStyle} value={current.authorName} onChange={(e) => updateField("authorName", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Author Role</label>
                  <input style={inputStyle} value={current.authorRole} onChange={(e) => updateField("authorRole", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Read Time</label>
                  <input style={inputStyle} value={current.readTime} onChange={(e) => updateField("readTime", e.target.value)} />
                </div>
                <div>
                  <label style={labelStyle}>Tags / Keywords (comma-separated)</label>
                  <input style={inputStyle} value={current.tags} onChange={(e) => updateField("tags", e.target.value)} />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label style={labelStyle}>SEO Meta Description</label>
                  <textarea rows={2} style={inputStyle} value={current.metaDescription} onChange={(e) => updateField("metaDescription", e.target.value)} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
