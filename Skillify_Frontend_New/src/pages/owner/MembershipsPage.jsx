import { useCallback, useEffect, useMemo, useState } from "react";
import CustomDropdown from '../../components/common/CustomDropdown';
import ToggleSwitch from '../../components/common/ToggleSwitch';
import { Link, useLocation, useParams } from "react-router-dom";
import { Trash2, Edit2, Plus, PackageOpen, Package, X, UserPlus, Search } from 'lucide-react';
import { api } from "../../api/client";
import { useSalonSettings } from "../../context/SalonSettingsContext";
import { useBranch } from "../../context/BranchContext";
import EmptyState from "../../components/EmptyState";
import { formatApiError } from "../../utils/apiError";
import ModuleTabs from "../../components/ModuleTabs";
import PageLoader from "../../components/PageLoader";
import "./MembershipsPage.css";



const ModalWrapper = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100000, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(15, 23, 42, 0.45)" }} onClick={onClose}>
      <div style={{ background: "white", borderRadius: 16, width: "100%", maxWidth: 650, maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)" }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#0f172a" }}>{title}</h2>
          <button onClick={onClose} type="button" style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}><X size={20} /></button>
        </div>
        <div style={{ padding: "24px", overflowY: "auto", flex: 1 }} className="hub-form-group">
          {children}
        </div>
      </div>
    </div>
  );
};

const emptyMembership = {
  membershipType: "Fixed", // 'Fixed' or 'Percentage'
  name: "",
  isActive: true,
  price: "",
  validityDays: "",
  renewalReminder: "",
  isSharable: false,
  applySelectedDays: false,
  applySelectedServices: false,
  description: "",
  benefits: [{ label: "", value: "" }],
  benefitType: "WALLET_VALUE", // We will set this dynamically based on membershipType
  discountValue: "",
  walletValue: "",
  serviceIds: []
};
const emptyPackage = { name: "", price: 0, totalSessions: 5, validityDays: 60, services: [], products: [], includeProducts: false, selectedCategoryId: "" };
const emptyPackageRedeem = { customerPackageId: "", serviceId: "", sessionsUsed: 1, note: "" };
const normalizeRows = (value) => Array.isArray(value) ? value : value?.items || value?.rows || value?.data || [];
const normalizeBenefits = (value) => {
  const rows = Array.isArray(value) ? value : [];
  return rows.length ? rows.map((item) => ({ label: item.label || "", value: item.value || "" })) : [{ label: "", value: "" }];
};
const cleanBenefits = (value) => normalizeBenefits(value).map((item) => ({
  label: String(item.label || "").trim(),
  value: String(item.value || "").trim()
})).filter((item) => item.label);

export default function MembershipsPage() {
  const location = useLocation();
  const { id: routeId } = useParams();
  const { formatMoney } = useSalonSettings();
  const { selectedBranchId } = useBranch();
  const customerId = location.pathname.includes("/customers/") ? routeId : "";
  const editableMembershipId = location.pathname.includes("/admin/memberships/") && location.pathname.includes("/edit") ? routeId : "";
  const editablePackageId = location.pathname.includes("/admin/packages/") && location.pathname.includes("/edit") ? routeId : "";
  const [memberships, setMemberships] = useState([]);
  const [packages, setPackages] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceCategories, setServiceCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerHistory, setSelectedCustomerHistory] = useState(null);
  const [membershipForm, setMembershipForm] = useState(emptyMembership);
  const [packageForm, setPackageForm] = useState(emptyPackage);
  const [assignMembershipForm, setAssignMembershipForm] = useState({ customerId: customerId || "", membershipPlanId: "", startsAt: "" });
  const [assignPackageForm, setAssignPackageForm] = useState({ customerId: customerId || "", packageId: "", startsAt: "" });
  const [redeemForm, setRedeemForm] = useState(emptyPackageRedeem);
  const [membershipLifecycleForm, setMembershipLifecycleForm] = useState({ customerMembershipId: "", topUpAmount: 0, upgradePlanId: "", transferCustomerId: "", note: "" });
  const [packageLifecycleForm, setPackageLifecycleForm] = useState({ customerPackageId: "", additionalSessions: 0, transferCustomerId: "", note: "" });
  const [status, setStatus] = useState({ error: "", success: "" });
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  
  const [showMembershipModal, setShowMembershipModal] = useState(false);
  const [showPackageModal, setShowPackageModal] = useState(false);
  const [showAssignMembershipModal, setShowAssignMembershipModal] = useState(false);
  const [showAssignPackageModal, setShowAssignPackageModal] = useState(false);
  
  useEffect(() => {
    if (editableMembershipId) setShowMembershipModal(true);
  }, [editableMembershipId]);

  useEffect(() => {
    if (editablePackageId) setShowPackageModal(true);
  }, [editablePackageId]);


  const applyWorkspaceData = useCallback(async ({
    membershipResponse,
    packageResponse,
    serviceResponse,
    serviceCategoryResponse,
    productResponse,
    customerResponse,
    activeCustomerId = "",
    active = true,
    membershipId = editableMembershipId,
    packageId = editablePackageId
  }) => {
    if (!active) return;

    const nextMemberships = membershipResponse.status === "fulfilled" ? normalizeRows(membershipResponse.value.data) : [];
    const nextPackages = packageResponse.status === "fulfilled" ? normalizeRows(packageResponse.value.data) : [];
    const nextServices = serviceResponse.status === "fulfilled" ? normalizeRows(serviceResponse.value.data) : [];
    const nextServiceCategories = serviceCategoryResponse?.status === "fulfilled" ? normalizeRows(serviceCategoryResponse.value.data) : [];
    const nextProducts = productResponse?.status === "fulfilled" ? normalizeRows(productResponse.value.data) : [];
    const nextCustomers = customerResponse.status === "fulfilled" ? normalizeRows(customerResponse.value.data) : [];

    setMemberships(nextMemberships);
    setPackages(nextPackages);
    setServices(nextServices);
    setServiceCategories(nextServiceCategories);
    setProducts(nextProducts);
    setCustomers(nextCustomers);

    if (activeCustomerId) {
      try {
        const historyResponse = await api.get(`/owner/customers/${activeCustomerId}/history`);
        if (!active) return;
        setSelectedCustomerHistory(historyResponse.data);
      } catch {
        if (!active) return;
        setSelectedCustomerHistory(null);
      }
    } else {
      setSelectedCustomerHistory(null);
    }

    if (membershipId) {
      try {
        const membershipDetail = await api.get(`/owner/memberships/${membershipId}`);
        if (!active) return;
        setMembershipForm({
          membershipType: membershipDetail.data.benefitType === "DISCOUNT_PERCENT" ? "Percentage" : "Fixed",
          name: membershipDetail.data.name || "",
          isActive: true, // Assuming true by default if no active flag
          description: membershipDetail.data.description || "",
          benefits: normalizeBenefits(membershipDetail.data.benefits),
          price: membershipDetail.data.price || "",
          validityDays: membershipDetail.data.validityDays || "",
          renewalReminder: "", // not in db yet?
          isSharable: false, // not in db yet?
          applySelectedDays: false,
          applySelectedServices: (membershipDetail.data.services || []).length > 0,
          benefitType: membershipDetail.data.benefitType || "WALLET_VALUE",
          discountValue: membershipDetail.data.discountValue || "",
          walletValue: membershipDetail.data.walletValue || "",
          serviceIds: (membershipDetail.data.services || []).map((item) => item.serviceId)
        });
      } catch {
        if (!active) return;
      }
    }

    if (packageId) {
      try {
        const packageDetail = await api.get(`/owner/packages/${packageId}`);
        if (!active) return;
        setPackageForm({
          name: packageDetail.data.name || "",
          price: packageDetail.data.price || 0,
          totalSessions: packageDetail.data.totalSessions || 5,
          validityDays: packageDetail.data.validityDays || 60,
          services: (packageDetail.data.services || []).map((item) => ({
            serviceId: item.serviceId,
            sessions: item.sessions || 1
          })),
          products: (packageDetail.data.products || []).map((item) => ({
            productId: item.productId,
            quantity: item.quantity || 1
          })),
          includeProducts: (packageDetail.data.products || []).length > 0,
          selectedCategoryId: ""
        });
      } catch {
        if (!active) return;
      }
    }

    const failedCoreLoads = [membershipResponse, packageResponse, serviceResponse, customerResponse].filter((entry) => entry.status !== "fulfilled");
    if (failedCoreLoads.length) {
      setStatus((current) => ({
        ...current,
        error: "Some memberships workspace data could not be loaded completely. Available lists are still usable."
      }));
    } else {
      setStatus((current) => ({ ...current, error: "" }));
    }
  }, [editableMembershipId, editablePackageId]);

  const loadAll = async (activeCustomerId = customerId || assignMembershipForm.customerId || assignPackageForm.customerId || "") => {
    setLoading(true);
    try {
      const [membershipResponse, packageResponse, serviceResponse, serviceCategoryResponse, productResponse, customerResponse] = await Promise.allSettled([
        api.get("/owner/memberships", { params: { branchId: selectedBranchId || undefined } }),
        api.get("/owner/packages", { params: { branchId: selectedBranchId || undefined } }),
        api.get("/owner/services", { params: { branchId: selectedBranchId || undefined } }),
        api.get("/owner/service-categories", { params: { branchId: selectedBranchId || undefined } }),
        api.get("/owner/inventory/products", { params: { branchId: selectedBranchId || undefined } }),
        api.get("/owner/customers", { params: { branchId: selectedBranchId || undefined } })
      ]);
      await applyWorkspaceData({ membershipResponse, packageResponse, serviceResponse, serviceCategoryResponse, productResponse, customerResponse, activeCustomerId });
    } catch (error) {
      setStatus({ error: formatApiError(error, "Could not load memberships, packages, customers, or services"), success: "" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [membershipResponse, packageResponse, serviceResponse, serviceCategoryResponse, productResponse, customerResponse] = await Promise.allSettled([
          api.get("/owner/memberships", { params: { branchId: selectedBranchId || undefined } }),
          api.get("/owner/packages", { params: { branchId: selectedBranchId || undefined } }),
          api.get("/owner/services", { params: { branchId: selectedBranchId || undefined } }),
          api.get("/owner/service-categories", { params: { branchId: selectedBranchId || undefined } }),
          api.get("/owner/inventory/products", { params: { branchId: selectedBranchId || undefined } }),
          api.get("/owner/customers", { params: { branchId: selectedBranchId || undefined } })
        ]);
        await applyWorkspaceData({
          membershipResponse,
          packageResponse,
          serviceResponse,
          serviceCategoryResponse,
          productResponse,
          customerResponse,
          activeCustomerId: customerId,
          active,
          membershipId: editableMembershipId,
          packageId: editablePackageId
        });
      } catch (error) {
        if (!active) return;
        setStatus({ error: formatApiError(error, "Could not load memberships workspace"), success: "" });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyWorkspaceData, customerId, editableMembershipId, editablePackageId, selectedBranchId]);

  const toggleMembershipService = (serviceId) => {
    setMembershipForm((current) => ({
      ...current,
      serviceIds: current.serviceIds.includes(serviceId) ? current.serviceIds.filter((id) => id !== serviceId) : [...current.serviceIds, serviceId]
    }));
  };

  const updateMembershipBenefit = (index, patch) => {
    setMembershipForm((current) => ({
      ...current,
      benefits: normalizeBenefits(current.benefits).map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item)
    }));
  };

  const addMembershipBenefit = () => {
    setMembershipForm((current) => ({
      ...current,
      benefits: [...normalizeBenefits(current.benefits), { label: "", value: "" }]
    }));
  };

  const removeMembershipBenefit = (index) => {
    setMembershipForm((current) => {
      const nextBenefits = normalizeBenefits(current.benefits).filter((_, itemIndex) => itemIndex !== index);
      return { ...current, benefits: nextBenefits.length ? nextBenefits : [{ label: "", value: "" }] };
    });
  };

  const togglePackageService = (serviceId) => {
    setPackageForm((current) => ({
      ...current,
      services: current.services.some((item) => item.serviceId === serviceId)
        ? current.services.filter((item) => item.serviceId !== serviceId)
        : [...current.services, { serviceId, sessions: 1 }]
    }));
  };

  const togglePackageProduct = (productId) => {
    setPackageForm((current) => ({
      ...current,
      products: current.products.some((item) => item.productId === productId)
        ? current.products.filter((item) => item.productId !== productId)
        : [...current.products, { productId, quantity: 1 }]
    }));
  };

  const collectCategoryServiceIds = (categoryId) => {
    const cat = serviceCategories.find((c) => c.id === categoryId);
    if (!cat) return [];
    const ids = new Set();
    (cat.services || []).forEach((s) => ids.add(s.id));
    (cat.children || []).forEach((child) => {
      (child.services || []).forEach((s) => ids.add(s.id));
    });
    return Array.from(ids);
  };

  const handleCategorySelect = (categoryId) => {
    if (!categoryId) {
      setPackageForm((current) => ({ ...current, selectedCategoryId: "" }));
      return;
    }
    const serviceIds = collectCategoryServiceIds(categoryId);
    setPackageForm((current) => {
      const existingIds = new Set(current.services.map((s) => s.serviceId));
      const merged = [...current.services];
      serviceIds.forEach((id) => {
        if (!existingIds.has(id)) {
          merged.push({ serviceId: id, sessions: 1 });
        }
      });
      return { ...current, selectedCategoryId: categoryId, services: merged };
    });
  };

  const removePackageService = (serviceId) => {
    setPackageForm((current) => ({
      ...current,
      services: current.services.filter((item) => item.serviceId !== serviceId)
    }));
  };

  const [serviceSearch, setServiceSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");

  const activeSection = location.pathname.includes("/packages") ? "packages" : "memberships";
  const customerMembershipMode = location.pathname.includes("/customers/") && location.pathname.includes("/memberships");
  const customerPackageMode = location.pathname.includes("/customers/") && location.pathname.includes("/packages");
  const membershipEditMode = Boolean(editableMembershipId);
  const packageEditMode = Boolean(editablePackageId);
  const customerScopeLabel = customerId ? "Customer linked" : "All customers";
  const customerPackageOptions = useMemo(
    () => (selectedCustomerHistory?.packages || []).filter((item) => item.status === "ACTIVE" && Number(item.remainingSessions || 0) > 0),
    [selectedCustomerHistory]
  );
  const effectiveCustomerPackageId = redeemForm.customerPackageId || customerPackageOptions[0]?.id || "";
  const customerOptions = customers.map((customer) => (
    <option key={customer.id} value={customer.id}>{customer.name} {customer.phone ? `- ${customer.phone}` : ""}</option>
  ));

  // Branch-wise filtering — include branch-specific AND cafe-wide (branchId: null) items
  const filteredMemberships = selectedBranchId
    ? memberships.filter(m => !m.branchId || m.branchId === selectedBranchId)
    : memberships;
  const filteredPackages = selectedBranchId
    ? packages.filter(p => !p.branchId || p.branchId === selectedBranchId)
    : packages;

  return (
    <div className="mem-page" style={{ background: "#f8fafc", minHeight: "100vh" }}>
      {status.error && (
        <div style={{ position: "fixed", top: 80, right: 24, background: "#fef2f2", color: "#dc2626", padding: "12px 20px", borderRadius: 10, fontSize: 14, zIndex: 200000, boxShadow: "0 4px 16px rgba(0,0,0,0.18)", border: "1px solid #fecaca", display: "flex", alignItems: "center", gap: 12, fontWeight: 600 }}>
          {status.error}
          <button onClick={() => setStatus({...status, error: ""})} style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer", fontWeight: 700, fontSize: 16 }}>×</button>
        </div>
      )}
      {status.success && (
        <div style={{ position: "fixed", top: 80, right: 24, background: "#ecfdf5", color: "#059669", padding: "12px 20px", borderRadius: 10, fontSize: 14, zIndex: 200000, boxShadow: "0 4px 16px rgba(0,0,0,0.18)", border: "1px solid #bbf7d0", display: "flex", alignItems: "center", gap: 12, fontWeight: 600 }}>
          ✓ {status.success}
          <button onClick={() => setStatus({...status, success: ""})} style={{ background: "none", border: "none", color: "#059669", cursor: "pointer", fontWeight: 700, fontSize: 16 }}>×</button>
        </div>
      )}
      
      <ModalWrapper isOpen={showMembershipModal} onClose={() => { setShowMembershipModal(false); setMembershipForm(emptyMembership); }} title={membershipEditMode ? "Edit Membership Plan" : "Create Membership Plan"}>
        <form onSubmit={async (event) => {
              event.preventDefault();
              setStatus({ error: "", success: "" });
              try {
                if (!membershipForm.name.trim()) throw new Error("Membership name is required.");
                const isFixed = membershipForm.membershipType === "Fixed";
                const payload = {
                  ...membershipForm,
                  name: membershipForm.name.trim(),
                  description: membershipForm.description.trim(),
                  benefits: cleanBenefits(membershipForm.benefits),
                  price: Number(membershipForm.price),
                  validityDays: Number(membershipForm.validityDays),
                  benefitType: isFixed ? "WALLET_VALUE" : "DISCOUNT_PERCENT",
                  walletValue: isFixed ? Number(membershipForm.walletValue || 0) : 0,
                  discountValue: !isFixed ? Number(membershipForm.discountValue || 0) : 0,
                  // Pass new fields incase backend accepts them, otherwise they are ignored safely
                  renewalReminder: Number(membershipForm.renewalReminder || 0),
                  isSharable: membershipForm.isSharable,
                  applySelectedDays: membershipForm.applySelectedDays,
                  applySelectedServices: membershipForm.applySelectedServices,
                  serviceIds: membershipForm.applySelectedServices ? membershipForm.serviceIds : [],
                  branchId: selectedBranchId || null
                };
                if (membershipEditMode) {
                  const { data: updated } = await api.patch(`/owner/memberships/${editableMembershipId}`, payload);
                  if (updated?.id) {
                    setMemberships((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                  }
                } else {
                  const { data: created } = await api.post("/owner/memberships", payload);
                  if (created?.id) {
                    setMemberships((prev) => [created, ...prev]);
                  }
                }
                setMembershipForm(emptyMembership);
                setStatus({ error: "", success: membershipEditMode ? "Membership updated." : "Membership created." }); setShowMembershipModal(false);
              } catch (error) {
                setStatus({ error: formatApiError(error, "Could not save membership"), success: "" });
              }
            }} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>

              {/* Membership Type Toggles */}
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Membership Type</label>
                <div style={{ display: "flex", background: "#f1f5f9", padding: "4px", borderRadius: "10px", width: "fit-content" }}>
                  <button 
                    type="button" 
                    onClick={() => setMembershipForm({ ...membershipForm, membershipType: "Fixed" })}
                    style={{ padding: "8px 24px", borderRadius: "8px", fontSize: "0.9rem", fontWeight: 600, border: "none", cursor: "pointer", transition: "all 0.2s", background: membershipForm.membershipType === "Fixed" ? "#fff" : "transparent", color: membershipForm.membershipType === "Fixed" ? "#0f172a" : "#64748b", boxShadow: membershipForm.membershipType === "Fixed" ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}
                  >
                    Prepaid Wallet
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setMembershipForm({ ...membershipForm, membershipType: "Percentage" })}
                    style={{ padding: "8px 24px", borderRadius: "8px", fontSize: "0.9rem", fontWeight: 600, border: "none", cursor: "pointer", transition: "all 0.2s", background: membershipForm.membershipType === "Percentage" ? "#fff" : "transparent", color: membershipForm.membershipType === "Percentage" ? "#0f172a" : "#64748b", boxShadow: membershipForm.membershipType === "Percentage" ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}
                  >
                    Member Discount %
                  </button>
                </div>
              </div>

              {status.error && (
                <div style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 8, padding: "10px 14px", fontSize: 13, fontWeight: 600 }}>
                  {status.error}
                </div>
              )}

              {/* Name & Active */}
              <div style={{ display: "flex", gap: "24px", alignItems: "flex-end", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "250px" }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Plan Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. Coffee Club VIP, Monthly Latte Pass" 
                    value={membershipForm.name} 
                    onChange={(e) => setMembershipForm({ ...membershipForm, name: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <ToggleSwitch label="Active" checked={membershipForm.isActive} onChange={(e) => setMembershipForm({ ...membershipForm, isActive: e.target.checked })} />
              </div>

              {/* Price, Validity, Renewal Reminder, Standard Discount */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Plan Price (NZ$)</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 50" 
                    value={membershipForm.price} 
                    onChange={(e) => setMembershipForm({ ...membershipForm, price: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Validity (Days)</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 30" 
                    value={membershipForm.validityDays} 
                    onChange={(e) => setMembershipForm({ ...membershipForm, validityDays: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Renewal Reminder (Days)</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 5" 
                    value={membershipForm.renewalReminder} 
                    onChange={(e) => setMembershipForm({ ...membershipForm, renewalReminder: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                {membershipForm.membershipType === "Percentage" && (
                  <div>
                    <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Member Discount (%)</label>
                    <input 
                      type="number" 
                      placeholder="e.g. 10" 
                      value={membershipForm.discountValue} 
                      onChange={(e) => setMembershipForm({ ...membershipForm, discountValue: e.target.value })} 
                      style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                      onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                      onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                    />
                  </div>
                )}
              </div>

              {/* Wallet Credit Value (Fixed Only) */}
              {membershipForm.membershipType === "Fixed" && (
                <div style={{ width: "220px" }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Wallet Credit Value (NZ$)</label>
                  <input 
                    type="number" 
                    placeholder="e.g. 60" 
                    value={membershipForm.walletValue} 
                    onChange={(e) => setMembershipForm({ ...membershipForm, walletValue: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
              )}

              {/* Toggles */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "8px" }}>
                <ToggleSwitch label="Shareable With Family / Friends" checked={membershipForm.isSharable} onChange={e => setMembershipForm({...membershipForm, isSharable: e.target.checked})} />
                
                {membershipForm.membershipType === "Percentage" && (
                  <>
                    <ToggleSwitch label="Apply On Selected Days Only" checked={membershipForm.applySelectedDays} onChange={e => setMembershipForm({...membershipForm, applySelectedDays: e.target.checked})} />

                    <ToggleSwitch label="Apply On Selected Menu Items Only" checked={membershipForm.applySelectedServices} onChange={e => setMembershipForm({...membershipForm, applySelectedServices: e.target.checked})} />
                  </>
                )}
              </div>

              {/* Menu Item Selection for Percentage (If enabled) */}
              {membershipForm.membershipType === "Percentage" && membershipForm.applySelectedServices && (
                <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Select Menu Items</label>
                  <input 
                    type="text" 
                    placeholder="Search menu items..." 
                    value={serviceSearch} 
                    onChange={(e) => setServiceSearch(e.target.value)} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", marginBottom: "12px", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", maxHeight: "150px", overflowY: "auto" }}>
                    {services.filter(s => s.name.toLowerCase().includes(serviceSearch.toLowerCase())).map((service) => {
                      const isSelected = membershipForm.serviceIds.includes(service.id);
                      return (
                        <button 
                          type="button" 
                          key={service.id} 
                          onClick={() => {
                            setMembershipForm(cur => ({
                              ...cur,
                              serviceIds: isSelected ? cur.serviceIds.filter(id => id !== service.id) : [...cur.serviceIds, service.id]
                            }));
                          }}
                          style={{
                            padding: "6px 12px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
                            background: isSelected ? "#3b82f6" : "white",
                            color: isSelected ? "white" : "#475569",
                            border: isSelected ? "1px solid #3b82f6" : "1px solid #cbd5e1"
                          }}
                        >
                          {service.name}
                        </button>
                      );
                    })}
                    {services.filter(s => s.name.toLowerCase().includes(serviceSearch.toLowerCase())).length === 0 && <span style={{ color: "#94a3b8", fontSize: "0.8rem" }}>No menu items found</span>}
                  </div>
                </div>
              )}

              <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: "10px 0" }} />

              {/* Bottom Totals */}
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ alignSelf: "flex-end", fontSize: "0.9rem", color: "#475569", fontWeight: 600 }}>
                  Total Amount To Pay: <span style={{ color: "#0f172a", fontWeight: 800 }}>{formatMoney(membershipForm.price || 0)}</span>
                </div>
                
                {membershipForm.membershipType === "Fixed" && (
                  <div style={{ background: "#e2e8f0", padding: "12px", borderRadius: "4px", display: "flex", justifyContent: "center", alignItems: "center" }}>
                    <span style={{ fontSize: "0.9rem", color: "#334155" }}>Final benefit amount is: <strong style={{ color: "var(--accent, #3b82f6)" }}>{formatMoney(membershipForm.walletValue || 0)}</strong></span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "10px" }}>
                <button type="button" onClick={() => { setMembershipForm(emptyMembership); setShowMembershipModal(false); }} style={{ padding: "10px 24px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "white", color: "#475569", fontWeight: 600, cursor: "pointer", transition: "all 0.2s" }} onMouseEnter={(e) => e.target.style.background = "#f8fafc"} onMouseLeave={(e) => e.target.style.background = "white"}>Cancel</button>
                <button type="submit" style={{ padding: "10px 32px", borderRadius: "8px", border: "none", background: "#0f172a", color: "white", fontWeight: 700, cursor: "pointer", transition: "all 0.2s", boxShadow: "0 2px 4px rgba(0,0,0,0.1)" }} onMouseEnter={(e) => { e.target.style.transform = "translateY(-1px)"; e.target.style.boxShadow = "0 4px 6px rgba(0,0,0,0.15)"; }} onMouseLeave={(e) => { e.target.style.transform = "translateY(0)"; e.target.style.boxShadow = "0 2px 4px rgba(0,0,0,0.1)"; }}>Save Plan</button>
              </div>

            </form>
      </ModalWrapper>

      <ModalWrapper isOpen={showPackageModal} onClose={() => { setShowPackageModal(false); setPackageForm(emptyPackage); setStatus((c) => ({ ...c, error: "" })); }} title={packageEditMode ? "Edit Combo / Pack" : "Create Combo / Pack"}>
        <form onSubmit={async (event) => {
              event.preventDefault();
              setStatus({ error: "", success: "" });
              try {
                if (!packageForm.name.trim()) throw new Error("Pack / combo name is required.");
                if (!packageForm.services.length) throw new Error("Select at least one menu item for this pack.");
                const payload = {
                  ...packageForm,
                  name: packageForm.name.trim(),
                  price: Number(packageForm.price),
                  totalSessions: Number(packageForm.totalSessions),
                  validityDays: Number(packageForm.validityDays),
                  branchId: selectedBranchId || undefined,
                  services: packageForm.services.map((item) => ({
                    serviceId: item.serviceId,
                    sessions: Number(item.sessions || 1)
                  })),
                  products: packageForm.includeProducts ? packageForm.products.map((item) => ({
                    productId: item.productId,
                    quantity: Number(item.quantity || 1)
                  })) : []
                };
                delete payload.selectedCategoryId;
                if (packageEditMode) {
                  const { data: updated } = await api.patch(`/owner/packages/${editablePackageId}`, payload);
                  if (updated?.id) setPackages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                } else {
                  const { data: created } = await api.post("/owner/packages", payload);
                  if (created?.id) setPackages((prev) => [created, ...prev]);
                }
                setPackageForm(emptyPackage);
                setServiceSearch("");
                setProductSearch("");
                setShowPackageModal(false);
                setStatus({ error: "", success: packageEditMode ? "Combo / pack updated." : "Combo / pack created." });
              } catch (error) {
                setStatus({ error: formatApiError(error, "Could not save combo / pack"), success: "" });
              }
            }} style={{ display: "flex", flexDirection: "column", gap: "20px" }}>

              {status.error && (
                <div style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 8, padding: "10px 14px", fontSize: 13, fontWeight: 600 }}>
                  {status.error}
                </div>
              )}
              
              {/* Name & Active */}
              <div style={{ display: "flex", gap: "24px", alignItems: "flex-end", flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: "250px" }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Combo / Pack Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. 10-Coffee Punch Card, Breakfast Combo" 
                    value={packageForm.name} 
                    onChange={(e) => setPackageForm({ ...packageForm, name: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <ToggleSwitch label="Active" checked={true} onChange={() => {}} />
              </div>

              {/* Price, Total Redemptions, Validity */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Pack Price (NZ$)</label>
                  <input 
                    type="number" 
                    min="0"
                    placeholder="e.g. 45" 
                    value={packageForm.price} 
                    onChange={(e) => setPackageForm({ ...packageForm, price: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Total Redemptions / Cups</label>
                  <input 
                    type="number" 
                    min="1"
                    placeholder="e.g. 10" 
                    value={packageForm.totalSessions} 
                    onChange={(e) => setPackageForm({ ...packageForm, totalSessions: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Validity (Days)</label>
                  <input 
                    type="number" 
                    min="1"
                    placeholder="e.g. 60" 
                    value={packageForm.validityDays} 
                    onChange={(e) => setPackageForm({ ...packageForm, validityDays: e.target.value })} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                </div>
              </div>

              {/* Toggles */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "8px" }}>
                <ToggleSwitch label="Include Retail / Packaged Items" checked={packageForm.includeProducts} onChange={e => setPackageForm({...packageForm, includeProducts: e.target.checked})} />
              </div>

              {/* Menu Category + Selected Menu Items */}
              <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Menu Category</label>
                <CustomDropdown
                  value={packageForm.selectedCategoryId}
                  onChange={(e) => handleCategorySelect(e.target.value)}
                 
                >
                  <option value="">Select a category to auto-add menu items</option>
                  {serviceCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </CustomDropdown>

                {packageForm.services.length > 0 && (
                  <>
                    <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>
                      Included Menu Items ({packageForm.services.length})
                    </label>
                    <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "200px", overflowY: "auto", marginBottom: "16px" }}>
                      {packageForm.services.map((item) => {
                        const svc = services.find((s) => s.id === item.serviceId);
                        if (!svc) return null;
                        return (
                          <div key={item.serviceId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", background: "white", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                            <span style={{ fontSize: "0.8rem", color: "#0f172a", fontWeight: 500 }}>
                              {svc.name}
                              {svc.category ? <span style={{ color: "#94a3b8", marginLeft: "6px" }}>({svc.category.name})</span> : null}
                              {svc.price ? <span style={{ color: "#64748b", marginLeft: "6px" }}>— {formatMoney(svc.price)}</span> : null}
                            </span>
                            <button type="button" onClick={() => removePackageService(item.serviceId)} style={{ background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: "0.75rem", fontWeight: 600, padding: "2px 6px" }}>
                              Remove
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: "0 0 12px 0" }} />

                <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Add Individual Menu Items</label>
                <input
                  type="text"
                  placeholder="Search menu items..."
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", marginBottom: "12px", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                  onFocus={(e) => { e.target.style.borderColor = "#3b82f6"; e.target.style.boxShadow = "0 0 0 3px rgba(59, 130, 246, 0.1)"; }}
                  onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                />
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", maxHeight: "150px", overflowY: "auto" }}>
                  {services.filter(s => s.name.toLowerCase().includes(serviceSearch.toLowerCase())).map((service) => {
                    const isSelected = packageForm.services.some((item) => item.serviceId === service.id);
                    return (
                      <button
                        type="button"
                        key={service.id}
                        onClick={() => togglePackageService(service.id)}
                        style={{
                          padding: "6px 12px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
                          background: isSelected ? "#3b82f6" : "white",
                          color: isSelected ? "white" : "#475569",
                          border: isSelected ? "1px solid #3b82f6" : "1px solid #cbd5e1"
                        }}
                      >
                        {service.name}
                      </button>
                    );
                  })}
                  {services.filter(s => s.name.toLowerCase().includes(serviceSearch.toLowerCase())).length === 0 && <span style={{ color: "#94a3b8", fontSize: "0.8rem" }}>No menu items found</span>}
                </div>
              </div>

              {/* Product Selection */}
              {packageForm.includeProducts && (
                <div style={{ background: "#fdf8f5", padding: "16px", borderRadius: "8px", border: "1px solid #f0e1df" }}>
                  <label style={{ display: "block", fontSize: "0.85rem", color: "#475569", fontWeight: 600, marginBottom: "8px" }}>Included Products</label>
                  <input 
                    type="text" 
                    placeholder="Search products..." 
                    value={productSearch} 
                    onChange={(e) => setProductSearch(e.target.value)} 
                    style={{ width: "100%", padding: "10px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.95rem", color: "#0f172a", outline: "none", boxSizing: "border-box", marginBottom: "12px", transition: "all 0.2s", boxShadow: "0 1px 2px rgba(0,0,0,0.02)" }}
                    onFocus={(e) => { e.target.style.borderColor = "#f97316"; e.target.style.boxShadow = "0 0 0 3px rgba(249, 115, 22, 0.1)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#cbd5e1"; e.target.style.boxShadow = "0 1px 2px rgba(0,0,0,0.02)"; }}
                  />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", maxHeight: "150px", overflowY: "auto" }}>
                    {products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).map((product) => {
                      const isSelected = packageForm.products.some((item) => item.productId === product.id);
                      return (
                        <button 
                          type="button" 
                          key={product.id} 
                          onClick={() => togglePackageProduct(product.id)}
                          style={{
                            padding: "6px 12px", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 600, cursor: "pointer", transition: "all 0.2s",
                            background: isSelected ? "#f97316" : "white",
                            color: isSelected ? "white" : "#475569",
                            border: isSelected ? "1px solid #f97316" : "1px solid #cbd5e1"
                          }}
                        >
                          {product.name}
                        </button>
                      );
                    })}
                    {products.filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase())).length === 0 && <span style={{ color: "#94a3b8", fontSize: "0.8rem" }}>No products found</span>}
                  </div>
                </div>
              )}

              <hr style={{ border: "none", borderTop: "1px solid #e2e8f0", margin: "10px 0" }} />

              {/* Bottom Totals */}
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div style={{ alignSelf: "flex-end", fontSize: "0.9rem", color: "#475569", fontWeight: 600 }}>
                  Total Amount To Pay: <span style={{ color: "#0f172a", fontWeight: 800 }}>{formatMoney(packageForm.price || 0)}</span>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "10px" }}>
                <button type="button" onClick={() => { setPackageForm(emptyPackage); setServiceSearch(""); setProductSearch(""); setShowPackageModal(false); }} style={{ padding: "10px 24px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "white", color: "#475569", fontWeight: 600, cursor: "pointer", transition: "all 0.2s" }} onMouseEnter={(e) => e.target.style.background = "#f8fafc"} onMouseLeave={(e) => e.target.style.background = "white"}>Cancel</button>
                <button type="submit" style={{ padding: "10px 32px", borderRadius: "8px", border: "none", background: "#0f172a", color: "white", fontWeight: 700, cursor: "pointer", transition: "all 0.2s", boxShadow: "0 2px 4px rgba(0,0,0,0.1)" }} onMouseEnter={(e) => { e.target.style.transform = "translateY(-1px)"; e.target.style.boxShadow = "0 4px 6px rgba(0,0,0,0.15)"; }} onMouseLeave={(e) => { e.target.style.transform = "translateY(0)"; e.target.style.boxShadow = "0 2px 4px rgba(0,0,0,0.1)"; }}>Save Package</button>
              </div>

            </form>
      </ModalWrapper>

      <ModalWrapper isOpen={showAssignMembershipModal} onClose={() => { setShowAssignMembershipModal(false); setStatus((c) => ({ ...c, error: "" })); }} title="Assign Membership">
        <form onSubmit={async (event) => {
            event.preventDefault();
            setStatus({ error: "", success: "" });
            const targetCustomerId = customerId || assignMembershipForm.customerId;
            if (!targetCustomerId) {
              setStatus({ error: "Please select a customer.", success: "" });
              return;
            }
            if (!assignMembershipForm.membershipPlanId) {
              setStatus({ error: "Please select a membership plan.", success: "" });
              return;
            }
            try {
              await api.post("/owner/memberships/assign", {
                ...assignMembershipForm,
                customerId: targetCustomerId,
                startsAt: assignMembershipForm.startsAt || undefined
              });
              setShowAssignMembershipModal(false);
              setAssignMembershipForm({ customerId: customerId || "", membershipPlanId: "", startsAt: "" });
              setStatus({ error: "", success: "Membership assigned successfully." });
              setTimeout(() => setStatus((c) => (c.success ? { ...c, success: "" } : c)), 3500);
              api.get(`/owner/customers/${targetCustomerId}/history`).then((res) => setSelectedCustomerHistory(res.data)).catch(() => {});
            } catch (error) {
              setStatus({ error: formatApiError(error, "Could not assign membership"), success: "" });
            }
          }} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {status.error && (
              <div style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 8, padding: "10px 14px", fontSize: 13, fontWeight: 600 }}>
                {status.error}
              </div>
            )}
            {!customerId && (
              <label>
                <span className="muted">Customer</span>
                <CustomDropdown value={assignMembershipForm.customerId} onChange={(event) => {
                  const nextCustomerId = event.target.value;
                  setAssignMembershipForm((current) => ({ ...current, customerId: nextCustomerId }));
                }}>
                  <option value="">Select customer</option>
                  {loading ? <option value="" disabled>Loading customers...</option> : null}
                  {!loading && !customers.length ? <option value="" disabled>No customers found</option> : null}
                  {customerOptions}
                </CustomDropdown>
              </label>
            )}
            <label>
              <span className="muted">Membership plan</span>
              <CustomDropdown value={assignMembershipForm.membershipPlanId} onChange={(event) => setAssignMembershipForm((current) => ({ ...current, membershipPlanId: event.target.value }))}>
                <option value="">Select membership plan</option>
                {filteredMemberships.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </CustomDropdown>
            </label>
            <label>
              <span className="muted">Start Date</span>
              <input type="date" value={assignMembershipForm.startsAt} onChange={(event) => setAssignMembershipForm((current) => ({ ...current, startsAt: event.target.value }))} />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" style={{ padding: "10px 28px", borderRadius: 8, border: "none", background: "#0f172a", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}>Assign Membership</button>
            </div>
          </form>
      </ModalWrapper>

      <ModalWrapper isOpen={showAssignPackageModal} onClose={() => { setShowAssignPackageModal(false); setStatus((c) => ({ ...c, error: "" })); }} title="Assign Package">
        <form onSubmit={async (event) => {
            event.preventDefault();
            setStatus({ error: "", success: "" });
            const targetCustomerId = customerId || assignPackageForm.customerId;
            try {
              await api.post("/owner/packages/assign", {
                ...assignPackageForm,
                customerId: targetCustomerId,
                startsAt: assignPackageForm.startsAt || undefined
              });
              setShowAssignPackageModal(false);
              setAssignPackageForm({ customerId: customerId || "", packageId: "", startsAt: "" });
              setStatus({ error: "", success: "Package assigned successfully." });
              setTimeout(() => setStatus((c) => (c.success ? { ...c, success: "" } : c)), 3500);
              if (targetCustomerId) {
                api.get(`/owner/customers/${targetCustomerId}/history`).then((res) => setSelectedCustomerHistory(res.data)).catch(() => {});
              }
            } catch (error) {
              setStatus({ error: formatApiError(error, "Could not assign package"), success: "" });
            }
          }} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {status.error && (
              <div style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 8, padding: "10px 14px", fontSize: 13, fontWeight: 600 }}>
                {status.error}
              </div>
            )}
            {!customerId && (
              <label>
                <span className="muted">Customer</span>
                <CustomDropdown value={assignPackageForm.customerId} onChange={async (event) => {
                  const nextCustomerId = event.target.value;
                  setAssignPackageForm((current) => ({ ...current, customerId: nextCustomerId }));
                  if (nextCustomerId) await loadAll(nextCustomerId);
                }}>
                  <option value="">Select customer</option>
                  {loading ? <option value="" disabled>Loading customers...</option> : null}
                  {!loading && !customers.length ? <option value="" disabled>No customers found</option> : null}
                  {customerOptions}
                </CustomDropdown>
              </label>
            )}
            <label>
              <span className="muted">Package</span>
              <CustomDropdown value={assignPackageForm.packageId} onChange={(event) => setAssignPackageForm((current) => ({ ...current, packageId: event.target.value }))}>
                <option value="">Select package</option>
                {filteredPackages.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </CustomDropdown>
            </label>
            <label>
              <span className="muted">Start Date</span>
              <input type="date" value={assignPackageForm.startsAt} onChange={(event) => setAssignPackageForm((current) => ({ ...current, startsAt: event.target.value }))} />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" style={{ padding: "10px 28px", borderRadius: 8, border: "none", background: "#0f172a", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 14 }}>Assign Package</button>
            </div>
          </form>
      </ModalWrapper>

      <div className="page-shell">
        {customerId ? (
          <ModuleTabs
            title="Customer Timeline"
            description="Complete CRM view with service history, billing, memberships, packages, and event trail."
            items={[
              { label: "Customer List", to: "/admin/customers", hint: "Back" },
              { label: "History View", to: `/admin/customers/${customerId}/history`, hint: "Profile" },
              { label: "Memberships", to: `/admin/customers/${customerId}/memberships`, hint: "Loyalty" },
              { label: "Packages", to: `/admin/customers/${customerId}/packages`, hint: "Prepaid" }
            ]}
            actions={<Link to="/admin/customers" className="module-tab">Back to Customers</Link>}
          />
        ) : (
          <ModuleTabs
            title="Memberships & Packages"
            description="Control recurring loyalty products, prepaid sessions, and service access in one revenue workspace."
            items={[
              { label: "Membership Plans", to: "/admin/memberships", hint: "Recurring" },
              { label: "Packages", to: "/admin/packages", hint: "Prepaid" }
            ]}
          />
        )}
        
        <div className="page-shell">
          {activeSection === "memberships" && (
            <div className="panel-card" style={{ padding: 0, overflow: "hidden", marginTop: 24, borderRadius: 16, border: "1px solid #e2e8f0", boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)" }}>
              <div style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc", flexWrap: "wrap", gap: 16 }}>
                <div style={{ flex: 1, maxWidth: 320, position: "relative" }}>
                  <Search size={16} style={{ position: "absolute", left: 12, top: 10, color: "#64748b" }} />
                  <input 
                    placeholder="Search memberships..." 
                    value={searchQuery || ""} 
                    onChange={(e) => setSearchQuery(e.target.value)} 
                    style={{ width: "100%", padding: "8px 12px 8px 36px", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 14 }}
                  />
                </div>
                <div style={{ display: "flex", gap: 12 }}>
                  {!customerMembershipMode && (
                    <button onClick={() => setShowAssignMembershipModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "white", border: "1px solid #e2e8f0", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, color: "#475569", cursor: "pointer" }}><UserPlus size={16}/> Assign</button>
                  )}
                  {!customerMembershipMode && (
                    <button onClick={() => setShowMembershipModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "#10b981", color: "white", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer" }}><Plus size={16}/> Create Plan</button>
                  )}
                  {customerMembershipMode && (
                    <button onClick={() => setShowAssignMembershipModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "#10b981", color: "white", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer" }}><Plus size={16}/> Assign Membership</button>
                  )}
                </div>
              </div>
              
              {loading ? <PageLoader compact title="Loading..." /> : null}
              
              <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", minWidth: 800 }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Plan Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Type</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Price</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Validity</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Benefit</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13, textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(customerMembershipMode ? (selectedCustomerHistory?.memberships || []) : filteredMemberships).map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }} className="table-row-hover">
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 600, color: "#0f172a", fontSize: 14 }}>{customerMembershipMode ? item.membershipPlan?.name : item.name}</div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ padding: "2px 6px", display: "inline-block", backgroundColor: "#f1f5f9", borderRadius: 4, fontSize: 11, color: "#475569" }}>
                          {customerMembershipMode ? item.status : (item.benefitType === "WALLET_VALUE" ? "Fixed Wallet" : "Percentage")}
                        </div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 600, color: "#10b981", fontSize: 14 }}>{formatMoney(Number(item.price || 0))}</div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontSize: 13, color: "#334155" }}>{customerMembershipMode ? `Ends ${String(item.endsAt).slice(0, 10)}` : `${item.validityDays} days`}</div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontSize: 13, color: "#3b82f6", fontWeight: 600 }}>{customerMembershipMode ? formatMoney(Number(item.remainingWalletValue || 0)) : (item.benefitType === "WALLET_VALUE" ? formatMoney(Number(item.walletValue || 0)) : `${item.discountValue}%`)}</div>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        {!customerMembershipMode && (
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
                            <Link to={`/admin/memberships/${item.id}/edit`} className="icon-btn" style={{ padding: 6, color: "#64748b", background: "none", border: "none", cursor: "pointer", display: "flex" }} title="Edit">
                              <Edit2 size={16} />
                            </Link>
                            <button type="button" onClick={async () => {
                              if (!window.confirm(`Delete membership plan "${item.name}"?`)) return;
                              try {
                                setDeletingId(item.id);
                                await api.delete(`/owner/memberships/${item.id}`);
                                setStatus({ error: "", success: "Membership plan deleted." });
                                setTimeout(() => setStatus({ error: "", success: "" }), 3000);
                                await loadAll(customerId);
                              } catch (error) {
                                setStatus({ error: formatApiError(error, "Could not delete plan"), success: "" });
                              } finally {
                                setDeletingId(null);
                              }
                            }} disabled={deletingId === item.id} className="icon-btn" style={{ padding: 6, color: "#ef4444", background: "none", border: "none", cursor: "pointer", display: "flex" }} title="Delete">
                              {deletingId === item.id ? "..." : <Trash2 size={16} />}
                            </button>
                          </div>
                        )}
                        {customerMembershipMode && (
                          <button type="button" className="secondary-button" style={{ padding: "4px 12px", fontSize: "0.8rem" }} onClick={() => setMembershipLifecycleForm((current) => ({ ...current, customerMembershipId: item.id }))}>Lifecycle</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {((customerMembershipMode ? (selectedCustomerHistory?.memberships || []) : filteredMemberships).length === 0 && !loading) && (
                <EmptyState title="No memberships found" message="Create a membership plan to see it here." />
              )}
              </div>
            </div>
          )}

          {activeSection === "packages" && (
            <div className="panel-card" style={{ padding: 0, overflow: "hidden", marginTop: 24, borderRadius: 16, border: "1px solid #e2e8f0", boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)" }}>
              <div style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8fafc", flexWrap: "wrap", gap: 16 }}>
                <div style={{ flex: 1, maxWidth: 320, position: "relative" }}>
                  <Search size={16} style={{ position: "absolute", left: 12, top: 10, color: "#64748b" }} />
                  <input 
                    placeholder="Search packages..." 
                    value={searchQuery || ""} 
                    onChange={(e) => setSearchQuery(e.target.value)} 
                    style={{ width: "100%", padding: "8px 12px 8px 36px", border: "1px solid #e2e8f0", borderRadius: 6, fontSize: 14 }}
                  />
                </div>
                <div style={{ display: "flex", gap: 12 }}>
                  {!customerPackageMode && (
                    <button onClick={() => setShowAssignPackageModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "white", border: "1px solid #e2e8f0", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, color: "#475569", cursor: "pointer" }}><UserPlus size={16}/> Assign</button>
                  )}
                  {!customerPackageMode && (
                    <button onClick={() => setShowPackageModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "#10b981", color: "white", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer" }}><Plus size={16}/> Create Package</button>
                  )}
                  {customerPackageMode && (
                    <button onClick={() => setShowAssignPackageModal(true)} style={{ display: "flex", alignItems: "center", gap: 8, background: "#10b981", color: "white", padding: "8px 16px", borderRadius: 6, fontSize: 14, fontWeight: 500, border: "none", cursor: "pointer" }}><Plus size={16}/> Assign Package</button>
                  )}
                </div>
              </div>
              
              {loading ? <PageLoader compact title="Loading..." /> : null}
              
              <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", minWidth: 800 }}>
                <thead>
                  <tr style={{ backgroundColor: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Package Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Price</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Sessions</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13 }}>Validity</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, color: "#475569", fontSize: 13, textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(customerPackageMode ? (selectedCustomerHistory?.packages || []) : filteredPackages).map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }} className="table-row-hover">
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 600, color: "#0f172a", fontSize: 14 }}>{customerPackageMode ? item.package?.name : item.name}</div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontWeight: 600, color: "#10b981", fontSize: 14 }}>{formatMoney(Number(item.price || 0))}</div>
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        {customerPackageMode ? 
                          <div style={{ display: "inline-block", background: "#f3e8ff", color: "#6d28d9", padding: "2px 6px", borderRadius: 4, fontSize: 11, fontWeight: 600 }}>{item.remainingSessions} remaining</div> 
                          : 
                          <div style={{ fontSize: 13, color: "#334155" }}>{item.totalSessions} sessions</div>
                        }
                      </td>
                      <td style={{ padding: "12px 16px" }}>
                        <div style={{ fontSize: 13, color: "#334155" }}>{customerPackageMode ? `Ends ${String(item.endsAt).slice(0, 10)}` : `${item.validityDays} days`}</div>
                      </td>
                      <td style={{ padding: "12px 16px", textAlign: "right" }}>
                        {!customerPackageMode && (
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
                            <Link to={`/admin/packages/${item.id}/edit`} className="icon-btn" style={{ padding: 6, color: "#64748b", background: "none", border: "none", cursor: "pointer", display: "flex" }} title="Edit">
                              <Edit2 size={16} />
                            </Link>
                            <button type="button" onClick={async () => {
                              if (!window.confirm(`Delete package "${item.name}"?`)) return;
                              try {
                                setDeletingId(item.id);
                                await api.delete(`/owner/packages/${item.id}`);
                                setStatus({ error: "", success: "Package deleted." });
                                setTimeout(() => setStatus({ error: "", success: "" }), 3000);
                                await loadAll(customerId);
                              } catch (error) {
                                setStatus({ error: formatApiError(error, "Could not delete package"), success: "" });
                              } finally {
                                setDeletingId(null);
                              }
                            }} disabled={deletingId === item.id} className="icon-btn" style={{ padding: 6, color: "#ef4444", background: "none", border: "none", cursor: "pointer", display: "flex" }} title="Delete">
                              {deletingId === item.id ? "..." : <Trash2 size={16} />}
                            </button>
                          </div>
                        )}
                        {customerPackageMode && (
                          <button type="button" className="secondary-button" style={{ padding: "4px 12px", fontSize: "0.8rem" }} onClick={() => setPackageLifecycleForm((current) => ({ ...current, customerPackageId: item.id }))}>Lifecycle</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {((customerPackageMode ? (selectedCustomerHistory?.packages || []) : filteredPackages).length === 0 && !loading) && (
                <EmptyState title="No packages found" message="Create a package to see it here." />
              )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
