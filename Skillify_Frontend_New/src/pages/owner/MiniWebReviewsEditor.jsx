import { useState } from "react";
import {
  Plus,
  Trash2,
  ArrowLeft,
  Eye,
  Edit3,
  Image as ImageIcon,
  Sparkles,
  Search,
  Star,
  MapPin,
  ExternalLink
} from "lucide-react";
import { api } from "../../api/client";
import { formatApiError } from "../../utils/apiError";

const REVIEW_TYPES = [
  { value: "customer", label: "Client Review", badgeBg: "#ecfdf5", badgeColor: "#047857" },
  { value: "franchise", label: "Franchise Partner", badgeBg: "#eff6ff", badgeColor: "#1d4ed8" },
  { value: "staff", label: "Stylist & Team", badgeBg: "#f5f3ff", badgeColor: "#6d28d9" }
];

const getTypeMeta = (type) =>
  REVIEW_TYPES.find((t) => t.value === type) || REVIEW_TYPES[0];

const createEmptyReview = (defaultCity = "") => ({
  id: `rev-${Date.now()}`,
  name: "",
  role: "Verified Guest",
  city: defaultCity,
  rating: 5,
  reviewType: "customer",
  relatedCentreId: "",
  isFeatured: false,
  image: "",
  viewMoreLink: "",
  viewMoreLinkName: "Read More",
  text: ""
});

const createSampleReview = (defaultCity = "Hyderabad") => ({
  id: `rev-${Date.now()}`,
  name: "Ananya Reddy",
  role: `Styluxe Salon, ${defaultCity || "Hyderabad"}`,
  city: defaultCity || "Hyderabad",
  rating: 5,
  reviewType: "customer",
  relatedCentreId: "",
  isFeatured: true,
  image: "",
  viewMoreLink: "",
  viewMoreLinkName: "Read More",
  text: "Hands down the cleanest, most calming salon I have visited. My keratin smoothing and botanical hair spa left my hair glossy for weeks."
});

const getInitials = (name) =>
  String(name || "ST")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "ST";

export default function MiniWebReviewsEditor({
  reviews = [],
  branches = [],
  defaultCity = "",
  onChange,
  onStatus
}) {
  const [editingIndex, setEditingIndex] = useState(null);
  const [mode, setMode] = useState("edit"); // edit | preview
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [featuredFilter, setFeaturedFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);

  const PAGE_SIZE = 6;
  const isEditing = editingIndex !== null && reviews[editingIndex];
  const current = isEditing ? reviews[editingIndex] : null;

  const updateCurrent = (patch) => {
    if (!isEditing) return;
    const next = [...reviews];
    next[editingIndex] = { ...next[editingIndex], ...patch };
    onChange(next);
  };

  const handleAddBlank = () => {
    const fresh = createEmptyReview(defaultCity);
    onChange([fresh, ...reviews]);
    setEditingIndex(0);
    setMode("edit");
    setPage(1);
  };

  const handleAddSample = () => {
    const sample = createSampleReview(defaultCity);
    onChange([sample, ...reviews]);
    setEditingIndex(0);
    setMode("edit");
    setPage(1);
    onStatus?.({
      error: "",
      success: "Sample review created! Customize it and click 'Publish Changes' to go live."
    });
  };

  const handleToggleFeatured = (index, e) => {
    e?.stopPropagation();
    const next = [...reviews];
    const isNowFeatured = !next[index]?.isFeatured;
    next[index] = { ...next[index], isFeatured: isNowFeatured };
    onChange(next);
    onStatus?.({
      error: "",
      success: isNowFeatured
        ? "Marked as ★ Featured (shown on Home Page & top of /reviews). Click 'Publish Changes' to save."
        : "Removed from Featured. Click 'Publish Changes' to save."
    });
  };

  const handleDelete = (index, e) => {
    e?.stopPropagation();
    if (!window.confirm("Delete this review? Click 'Publish Changes' afterward to save.")) return;
    const next = reviews.filter((_, i) => i !== index);
    onChange(next);
    if (editingIndex === index) {
      setEditingIndex(null);
    } else if (editingIndex !== null && editingIndex > index) {
      setEditingIndex(editingIndex - 1);
    }
  };

  const handleImageUpload = async (file) => {
    if (!file || !isEditing) return;
    setUploading(true);
    onStatus?.({ error: "", success: "" });
    try {
      const formData = new FormData();
      formData.append("image", file);
      const { data } = await api.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      if (data?.url) {
        updateCurrent({ image: data.url });
        onStatus?.({
          error: "",
          success: "Review image uploaded to Cloudinary. Click 'Publish Changes' to save."
        });
      }
    } catch (err) {
      onStatus?.({ error: formatApiError(err, "Failed to upload review image"), success: "" });
    } finally {
      setUploading(false);
    }
  };

  const getBranchName = (branchId) => {
    if (!branchId) return "Global (All Branches)";
    const found = branches.find((b) => String(b.id) === String(branchId));
    return found?.name || "Specific Branch";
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

  // ==================== VIEW 1: CLEAN REVIEWS CARD GRID (DEFAULT) ====================
  if (!isEditing) {
    const filtered = reviews
      .map((rev, idx) => ({ rev, idx }))
      .filter(({ rev }) => {
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          (rev.name || "").toLowerCase().includes(q) ||
          (rev.city || "").toLowerCase().includes(q) ||
          (rev.role || "").toLowerCase().includes(q) ||
          (rev.text || "").toLowerCase().includes(q);
        const revType = rev.reviewType || "customer";
        const matchType = typeFilter === "all" || revType === typeFilter;
        const matchFeatured =
          featuredFilter === "all" ||
          (featuredFilter === "featured" && Boolean(rev.isFeatured)) ||
          (featuredFilter === "standard" && !rev.isFeatured);
        return matchSearch && matchType && matchFeatured;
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
                Reviews &amp; Testimonials ({reviews.length})
              </h3>
              <p style={{ margin: "2px 0 0", fontSize: 12, color: "#64748b" }}>
                Click any review card to edit, toggle ★ Featured for the Home Page, or add a new review. Remember to click{" "}
                <strong>Publish Changes</strong> to go live.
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
                <Sparkles size={14} /> + Sample Review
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
                <Plus size={15} /> + Add Review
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
                placeholder="Search by reviewer name, city, or review text..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <select
              style={{ ...inputStyle, width: "auto", minWidth: 170 }}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Review Types</option>
              {REVIEW_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <select
              style={{ ...inputStyle, width: "auto", minWidth: 150 }}
              value={featuredFilter}
              onChange={(e) => {
                setFeaturedFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Visibility</option>
              <option value="featured">★ Featured Only</option>
              <option value="standard">Standard Only</option>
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
              <Star size={22} />
            </div>
            <h4 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              {reviews.length === 0 ? "No reviews published yet" : "No reviews match your filters"}
            </h4>
            <p style={{ margin: "0 auto 18px", maxWidth: 420, fontSize: 13, color: "#64748b" }}>
              {reviews.length === 0
                ? "Add client, stylist, or franchise partner testimonials to showcase on your Styluxe Web Home Page, Reviews page, and Branch Studios."
                : "Try clearing your search query or switching the type/featured filters."}
            </p>
            {reviews.length === 0 && (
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
                  <Plus size={15} /> Add First Review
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
                  <Sparkles size={14} /> Try Sample Review
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Cards Grid */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                gap: 16
              }}
            >
              {paginated.map(({ rev, idx }) => {
                const typeMeta = getTypeMeta(rev.reviewType || "customer");
                const stars = Math.max(1, Math.min(5, Math.round(Number(rev.rating ?? 5))));
                return (
                  <div
                    key={rev.id || idx}
                    onClick={() => {
                      setEditingIndex(idx);
                      setMode("edit");
                    }}
                    style={{
                      background: "#fff",
                      border: rev.isFeatured ? "1px solid #f59e0b" : "1px solid #e2e8f0",
                      borderRadius: 12,
                      padding: 16,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 12,
                      cursor: "pointer",
                      boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                      transition: "border-color 0.15s ease"
                    }}
                  >
                    <div>
                      {/* Card Header: Avatar + Name + Stars */}
                      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                        {rev.image ? (
                          <img
                            src={rev.image}
                            alt={rev.name || "Reviewer"}
                            style={{
                              width: 46,
                              height: 46,
                              borderRadius: "50%",
                              objectFit: "cover",
                              border: "1px solid #e2e8f0",
                              flexShrink: 0
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 46,
                              height: 46,
                              borderRadius: "50%",
                              background: "#f0fdf4",
                              color: "#0d3b26",
                              border: "1px solid #bbf7d0",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: 14,
                              flexShrink: 0
                            }}
                          >
                            {getInitials(rev.name)}
                          </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 14,
                              fontWeight: 700,
                              color: "#0f172a",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis"
                            }}
                          >
                            {rev.name || "Unnamed Reviewer"}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "#64748b",
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis"
                            }}
                          >
                            {rev.city || rev.role || "Styluxe Guest"}
                          </div>
                        </div>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 3,
                            background: "#fffbeb",
                            color: "#b45309",
                            padding: "3px 8px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 700,
                            flexShrink: 0
                          }}
                        >
                          <Star size={12} fill="#f59e0b" color="#f59e0b" /> {Number(rev.rating ?? 5).toFixed(1)}
                        </div>
                      </div>

                      {/* Pills: Type, Branch, Featured */}
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 8px",
                            borderRadius: 6,
                            background: typeMeta.badgeBg,
                            color: typeMeta.badgeColor
                          }}
                        >
                          {typeMeta.label}
                        </span>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "3px 8px",
                            borderRadius: 6,
                            background: "#f1f5f9",
                            color: "#475569"
                          }}
                        >
                          <MapPin size={10} /> {getBranchName(rev.relatedCentreId)}
                        </span>
                        {rev.isFeatured && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "3px 8px",
                              borderRadius: 6,
                              background: "#fef3c7",
                              color: "#92400e"
                            }}
                          >
                            ★ Featured
                          </span>
                        )}
                      </div>

                      {/* Star Row & Quote */}
                      <div style={{ color: "#f59e0b", fontSize: 13, letterSpacing: 1, marginBottom: 6 }}>
                        {"★".repeat(stars)}
                        <span style={{ color: "#e2e8f0" }}>{"★".repeat(5 - stars)}</span>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          lineHeight: 1.55,
                          color: "#334155",
                          display: "-webkit-box",
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden"
                        }}
                      >
                        {rev.text ? `“${rev.text}”` : "No review text added yet."}
                      </p>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        paddingTop: 10,
                        borderTop: "1px solid #f1f5f9"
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
                          title={rev.isFeatured ? "Remove from Featured" : "Mark as Featured"}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "6px 10px",
                            borderRadius: 7,
                            border: rev.isFeatured ? "1px solid #fcd34d" : "1px solid #e2e8f0",
                            background: rev.isFeatured ? "#fffbeb" : "#f8fafc",
                            color: rev.isFeatured ? "#b45309" : "#64748b",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer"
                          }}
                        >
                          <Star
                            size={13}
                            fill={rev.isFeatured ? "#f59e0b" : "none"}
                            color={rev.isFeatured ? "#f59e0b" : "#64748b"}
                          />
                          {rev.isFeatured ? "Featured" : "Feature"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(idx, e)}
                          title="Delete Review"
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
                  {Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length} reviews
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

  // ==================== VIEW 2: FOCUSED REVIEW EDITOR ====================
  const currentStars = Math.max(1, Math.min(5, Math.round(Number(current.rating ?? 5))));
  const currentTypeMeta = getTypeMeta(current.reviewType || "customer");

  return (
    <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 12, padding: 20 }}>
      {/* Editor Top Bar */}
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
            <ArrowLeft size={14} /> Back to All Reviews
          </button>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "#0f172a" }}>
              {current.name ? `Edit Review — ${current.name}` : "New Review"}
            </h3>
          </div>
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
        /* Live Styluxe Card Preview */
        <div style={{ maxWidth: 460, margin: "12px auto" }}>
          <div
            style={{
              background: "#fcfbf7",
              border: "1px solid #e5e2d8",
              borderRadius: 16,
              padding: 24,
              boxShadow: "0 8px 24px rgba(13, 59, 38, 0.06)"
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ color: "#d97706", fontSize: 18, letterSpacing: 2 }}>
                {"★".repeat(currentStars)}
                <span style={{ color: "#e2e8f0" }}>{"★".repeat(5 - currentStars)}</span>
              </div>
              {current.isFeatured && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: "3px 9px",
                    borderRadius: 999,
                    background: "#fef3c7",
                    color: "#92400e"
                  }}
                >
                  ★ Featured
                </span>
              )}
            </div>
            <blockquote
              style={{
                margin: "0 0 18px",
                fontSize: 15,
                lineHeight: 1.65,
                color: "#1e293b",
                fontStyle: "italic"
              }}
            >
              “{current.text || "Your review quote will appear here..."}”
            </blockquote>
            {current.viewMoreLink && (
              <div style={{ marginBottom: 16 }}>
                <a
                  href={current.viewMoreLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    fontSize: 13,
                    fontWeight: 600,
                    color: "#0d3b26",
                    textDecoration: "none"
                  }}
                >
                  {current.viewMoreLinkName || "Read More"} <ExternalLink size={13} />
                </a>
              </div>
            )}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                paddingTop: 14,
                borderTop: "1px solid #e5e2d8"
              }}
            >
              {current.image ? (
                <img
                  src={current.image}
                  alt={current.name || "Reviewer"}
                  style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover" }}
                />
              ) : (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "#0d3b26",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700
                  }}
                >
                  {getInitials(current.name)}
                </div>
              )}
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                  {current.name || "Reviewer Name"}
                </div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  {currentTypeMeta.label} · {current.city || current.role || "Styluxe Salons"}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Structured Edit Form */
        <div style={{ display: "grid", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <div>
              <label style={labelStyle}>Reviewer Name *</label>
              <input
                style={inputStyle}
                placeholder="e.g. Ananya Reddy"
                value={current.name || ""}
                onChange={(e) => updateCurrent({ name: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle}>Review Type</label>
              <select
                style={inputStyle}
                value={current.reviewType || "customer"}
                onChange={(e) => updateCurrent({ reviewType: e.target.value })}
              >
                {REVIEW_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={labelStyle}>City / Role Label</label>
              <input
                style={inputStyle}
                placeholder="e.g. Hyderabad or Senior Hair Director"
                value={current.city || ""}
                onChange={(e) => updateCurrent({ city: e.target.value, role: e.target.value })}
              />
            </div>

            <div>
              <label style={labelStyle}>Branch Studio (Optional)</label>
              <select
                style={inputStyle}
                value={current.relatedCentreId || ""}
                onChange={(e) => updateCurrent({ relatedCentreId: e.target.value })}
              >
                <option value="">Global (All Branches)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Star Rating + Featured Toggle */}
          <div
            style={{
              display: "flex",
              gap: 20,
              flexWrap: "wrap",
              alignItems: "center",
              padding: 14,
              borderRadius: 10,
              background: "#f8fafc",
              border: "1px solid #e2e8f0"
            }}
          >
            <div>
              <label style={{ ...labelStyle, marginBottom: 6 }}>Star Rating</label>
              <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onClick={() => updateCurrent({ rating: starVal })}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 2,
                      cursor: "pointer",
                      display: "inline-flex"
                    }}
                    title={`${starVal} Star${starVal > 1 ? "s" : ""}`}
                  >
                    <Star
                      size={22}
                      fill={starVal <= currentStars ? "#f59e0b" : "none"}
                      color={starVal <= currentStars ? "#f59e0b" : "#cbd5e1"}
                    />
                  </button>
                ))}
                <span style={{ marginLeft: 6, fontSize: 13, fontWeight: 700, color: "#334155" }}>
                  {currentStars} / 5
                </span>
              </div>
            </div>

            <div style={{ borderLeft: "1px solid #e2e8f0", paddingLeft: 20 }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#0f172a",
                  cursor: "pointer"
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(current.isFeatured)}
                  onChange={(e) => updateCurrent({ isFeatured: e.target.checked })}
                />
                ★ Feature on Home Page &amp; top of /reviews
              </label>
            </div>
          </div>

          {/* Cloudinary Review Image Upload */}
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
            {current.image ? (
              <img
                src={current.image}
                alt={current.name || "Review"}
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 10,
                  objectFit: "cover",
                  border: "1px solid #cbd5e1",
                  flexShrink: 0
                }}
              />
            ) : (
              <div
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 10,
                  background: "#e2e8f0",
                  color: "#64748b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0
                }}
              >
                <ImageIcon size={24} />
              </div>
            )}

            <div style={{ flex: 1, minWidth: 220 }}>
              <label style={labelStyle}>Reviewer Avatar / Photo (Cloudinary)</label>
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
                    cursor: uploading ? "not-allowed" : "pointer",
                    opacity: uploading ? 0.7 : 1
                  }}
                >
                  <ImageIcon size={14} />
                  {uploading ? "Uploading..." : current.image ? "Change Image" : "Upload Image"}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageUpload(file);
                      e.target.value = "";
                    }}
                  />
                </label>
                <input
                  style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                  placeholder="Or paste Cloudinary image URL..."
                  value={current.image || ""}
                  onChange={(e) => updateCurrent({ image: e.target.value })}
                />
                {current.image && (
                  <button
                    type="button"
                    onClick={() => updateCurrent({ image: "" })}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#dc2626",
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Review Quote */}
          <div>
            <label style={labelStyle}>Review Text *</label>
            <textarea
              rows={4}
              style={inputStyle}
              placeholder="Write the client, stylist, or franchise partner's authentic experience..."
              value={current.text || ""}
              onChange={(e) => updateCurrent({ text: e.target.value })}
            />
          </div>

          {/* Optional External Link */}
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 14 }}>
            <div>
              <label style={labelStyle}>External Review Link (Optional, e.g. Google Review URL)</label>
              <input
                style={inputStyle}
                placeholder="https://g.page/r/..."
                value={current.viewMoreLink || ""}
                onChange={(e) => updateCurrent({ viewMoreLink: e.target.value })}
              />
            </div>
            <div>
              <label style={labelStyle}>Link Button Label</label>
              <input
                style={inputStyle}
                placeholder="Read More"
                value={current.viewMoreLinkName || ""}
                onChange={(e) => updateCurrent({ viewMoreLinkName: e.target.value })}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
