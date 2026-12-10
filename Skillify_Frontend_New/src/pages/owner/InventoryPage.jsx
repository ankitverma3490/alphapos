import { useEffect, useMemo, useRef, useState } from "react";
import CustomDropdown from '../../components/common/CustomDropdown';
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import { useSalonSettings } from "../../context/SalonSettingsContext";
import { useBranch } from "../../context/BranchContext";
import { useAuth } from "../../context/AuthContext";
import { formatApiError } from "../../utils/apiError";
import PageLoader from "../../components/PageLoader";
import VendorManagement from "./VendorManagement";
import IndianPhoneInput from "../../components/IndianPhoneInput";
import { Package, Search, ShoppingCart, CheckCircle, XCircle, AlertTriangle, ArrowLeft, Tag, Layers, RefreshCw, Users, FileText, Activity, Plus, Trash2, ChevronDown, Save, Upload, Download } from "lucide-react";
import "./InventoryPage.css";


const emptyCategory = { name: "", description: "", imageUrl: "", sortOrder: 0, isPublicVisible: true };
const emptyProduct = { branchId: "", categoryId: "", name: "", productType: "RETAIL", costPrice: 0, sellingPrice: 0, currentStock: 0, minStock: 0, sku: "", barcode: "", imageUrl: "", unit: "", unitConversion: "", favourite: false, discountType: "NONE", discountValue: 0 };
const emptyMovement = { productId: "", branchId: "", movementType: "STOCK_IN", quantity: 1, note: "" };
const emptyVendor = { branchId: "", name: "", phone: "", email: "", address: "", notes: "" };
const createEmptyPoItem = () => ({ productId: "", quantityOrdered: 1, unitCost: 0 });

const getInventoryTabFromPath = (path) => {
  if (path.includes("/low-stock")) return "Low Stock";
  if (path.includes("/approval")) return "Approval";
  if (path.includes("/reconciliation")) return "Stock Reconciliation";
  if (path.includes("/purchases/vendors")) return "Vendor Management";
  if (path.includes("/purchases/orders")) return "Purchase Order";
  return "Dashboard";
};

export default function InventoryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { formatMoney } = useSalonSettings();
  const { selectedBranchId } = useBranch();
  const { auth } = useAuth();

  const [activeTab, setActiveTab] = useState(() => getInventoryTabFromPath(location.pathname));
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [branches, setBranches] = useState([]);
  const [orders, setOrders] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [topSelling, setTopSelling] = useState([]);
  const [poFilterStatus, setPoFilterStatus] = useState("Placed");
  const [poFromDate, setPoFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [poToDate, setPoToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedPoId, setSelectedPoId] = useState(null);
  const [tempPoItems, setTempPoItems] = useState([]);
  const [commentText, setCommentText] = useState("");

  const [reconciliationEdits, setReconciliationEdits] = useState({});
  const [reconSearch, setReconSearch] = useState("");
  const [reconCategoryId, setReconCategoryId] = useState("All");

  const getEditValue = (productId, field, defaultValue) => {
    if (reconciliationEdits[productId]?.[field] !== undefined) {
      return reconciliationEdits[productId][field];
    }
    return defaultValue;
  };

  const handleEditChange = (productId, field, val) => {
    setReconciliationEdits(prev => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        [field]: val
      }
    }));
  };

  const handleSaveIndividualRecon = async (product) => {
    const edits = reconciliationEdits[product.id] || {};
    const adjustStock = edits.adjustStock !== undefined ? edits.adjustStock : Number(product.currentStock || 0);
    const physicalStock = adjustStock;
    const remark = edits.remark || "";

    const branchId = product.branchId || branches[0]?.id;
    if (!branchId) {
      setStatus({ error: "No branch ID found to perform reconciliation.", success: "" });
      return;
    }

    try {
      setLoading(true);
      await api.post("/owner/purchases/reconciliation", {
        branchId,
        note: remark || `Reconciliation for ${product.name}`,
        items: [
          {
            productId: product.id,
            physicalStock
          }
        ]
      });
      setStatus({ success: `Stock reconciled for ${product.name}!`, error: "" });
      // Remove edit for this product from state since it is saved
      setReconciliationEdits(prev => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      loadAll();
    } catch (err) {
      setStatus({ error: formatApiError(err), success: "" });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAllRecon = async (filteredReconProducts) => {
    const items = [];

    // Default to first branch or branch from first product
    const defaultBranchId = branches[0]?.id || (filteredReconProducts[0] && filteredReconProducts[0].branchId);
    if (!defaultBranchId) {
      setStatus({ error: "No branch ID found.", success: "" });
      return;
    }

    // Go through the filtered list of products
    for (const p of filteredReconProducts) {
      const edits = reconciliationEdits[p.id];
      if (edits) {
        const adjustStock = edits.adjustStock !== undefined ? edits.adjustStock : Number(p.currentStock || 0);
        const physicalStock = adjustStock;

        items.push({
          productId: p.id,
          physicalStock
        });
      }
    }

    if (items.length === 0) {
      setStatus({ error: "No stock adjustments modified to update.", success: "" });
      return;
    }

    try {
      setLoading(true);
      await api.post("/owner/purchases/reconciliation", {
        branchId: defaultBranchId,
        note: "Batch stock reconciliation update",
        items
      });
      setStatus({ success: "All stock levels reconciled successfully!", error: "" });
      setReconciliationEdits({});
      loadAll();
    } catch (err) {
      setStatus({ error: formatApiError(err), success: "" });
    } finally {
      setLoading(false);
    }
  };

  const handleClearAllRecon = () => {
    setReconciliationEdits({});
  };

  const handleExportReconCsv = (rows) => {
    const header = ["productId", "sku", "name", "productType", "adjustStock", "adjustConsumable", "remark"];
    const csvRows = rows.map((product) => {
      const actualStock = product.productType === "RETAIL" ? Number(product.currentStock || 0) : 0;
      const actualConsumable = product.productType === "CONSUMABLE" ? Number(product.currentStock || 0) : 0;
      const adjustStock = getEditValue(product.id, "adjustStock", actualStock);
      const adjustConsumable = getEditValue(product.id, "adjustConsumable", actualConsumable);
      const remark = getEditValue(product.id, "remark", "");
      return [
        product.id,
        product.sku || "",
        `"${String(product.name || "").replaceAll('"', '""')}"`,
        product.productType,
        adjustStock,
        adjustConsumable,
        `"${String(remark || "").replaceAll('"', '""')}"`
      ].join(",");
    });

    const blob = new Blob([[header.join(","), ...csvRows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stock-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportReconCsv = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    const [, ...lines] = text.split(/\r?\n/).filter(Boolean);
    const nextEdits = {};

    lines.forEach((line) => {
      const cells = line.match(/(".*?"|[^",]+)(?=\s*,|\s*$)/g)?.map((cell) => cell.replace(/^"|"$/g, "").replace(/""/g, '"').trim()) || [];
      const [productId, sku, name, , adjustStock, adjustConsumable, remark] = cells;
      const product = products.find((entry) => (
        (productId && entry.id === productId) ||
        (sku && entry.sku === sku) ||
        (name && entry.name?.toLowerCase() === name.toLowerCase())
      ));
      if (!product) return;
      nextEdits[product.id] = {
        adjustStock: adjustStock !== undefined && adjustStock !== "" ? Number(adjustStock) : getEditValue(product.id, "adjustStock", Number(product.currentStock || 0)),
        adjustConsumable: adjustConsumable !== undefined && adjustConsumable !== "" ? Number(adjustConsumable) : getEditValue(product.id, "adjustConsumable", Number(product.currentStock || 0)),
        remark: remark || getEditValue(product.id, "remark", "")
      };
    });

    setReconciliationEdits((prev) => ({ ...prev, ...nextEdits }));
    setStatus({ success: `${Object.keys(nextEdits).length} reconciliation rows imported.`, error: "" });
    event.target.value = "";
  };


  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({ error: "", success: "" });

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [isPurchaseOrderModalOpen, setIsPurchaseOrderModalOpen] = useState(false);

  const [productForm, setProductForm] = useState(emptyProduct);
  const [categoryForm, setCategoryForm] = useState(emptyCategory);
  const [movementForm, setMovementForm] = useState(emptyMovement);
  const [vendorForm, setVendorForm] = useState(emptyVendor);
  const [purchaseOrderForm, setPurchaseOrderForm] = useState({
    branchId: "",
    vendorId: "",
    notes: "",
    items: [createEmptyPoItem()]
  });
  const reconImportRef = useRef(null);

  const loadAll = async () => {
    try {
      const branchParams = selectedBranchId ? { branchId: selectedBranchId } : {};
      const [
        categoriesResponse,
        productsResponse,
        movementsResponse,
        lowStockResponse,
        branchesResponse,
        vendorsResponse,
        ordersResponse,
        topSellingResponse
      ] = await Promise.allSettled([
        api.get("/owner/inventory/categories", { params: branchParams }),
        api.get("/owner/inventory/products", { params: branchParams }),
        api.get("/owner/inventory/stock-movements", { params: branchParams }),
        api.get("/owner/inventory/low-stock", { params: branchParams }),
        api.get("/owner/branches"),
        api.get("/owner/purchases/vendors", { params: branchParams }),
        api.get("/owner/purchases/orders", { params: branchParams }),
        api.get("/owner/inventory/top-selling-items", { params: branchParams })
      ]);

      if (categoriesResponse.status === "fulfilled") setCategories(categoriesResponse.value.data);
      else console.error(categoriesResponse.reason);

      if (productsResponse.status === "fulfilled") setProducts(productsResponse.value.data);
      else console.error(productsResponse.reason);

      if (movementsResponse.status === "fulfilled") {
        const body = movementsResponse.value.data;
        setMovements(Array.isArray(body) ? body : (body?.data || []));
      }
      else console.error(movementsResponse.reason);

      if (lowStockResponse.status === "fulfilled") setLowStock(lowStockResponse.value.data);
      else console.error(lowStockResponse.reason);

      if (branchesResponse.status === "fulfilled") setBranches(branchesResponse.value.data);
      else console.error(branchesResponse.reason);

      if (vendorsResponse.status === "fulfilled") setVendors(vendorsResponse.value.data);
      else console.error(vendorsResponse.reason);

      if (ordersResponse.status === "fulfilled") setOrders(ordersResponse.value.data);
      else console.error(ordersResponse.reason);

      if (topSellingResponse.status === "fulfilled") setTopSelling(topSellingResponse.value.data);
      else console.error(topSellingResponse.reason);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [selectedBranchId]);

  useEffect(() => {
    setActiveTab(getInventoryTabFromPath(location.pathname));
    setIsPurchaseOrderModalOpen(location.pathname.includes("/admin/purchases/orders/create"));
  }, [location.pathname]);

  useEffect(() => {
    if (isProductModalOpen || isCategoryModalOpen || isMovementModalOpen || isVendorModalOpen || isPurchaseOrderModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isProductModalOpen, isCategoryModalOpen, isMovementModalOpen, isVendorModalOpen, isPurchaseOrderModalOpen]);

  const totalStock = products.reduce((acc, p) => acc + Number(p.currentStock || 0), 0);
  const activeItems = products.filter(p => p.isActive !== false).length;
  const pendingOrders = orders.filter(o => o.status === "DRAFT").length;
  const approvedOrders = orders.filter(o => o.status === "ORDERED" || o.status === "PARTIALLY_RECEIVED" || o.status === "RECEIVED").length;
  const rejectedOrders = orders.filter(o => o.status === "CANCELLED").length;
  const stockYetToBeReceived = orders.reduce((acc, order) => (
    acc + (order.items || []).reduce((itemAcc, item) => itemAcc + Math.max(Number(item.quantityOrdered || 0) - Number(item.quantityReceived || 0), 0), 0)
  ), 0);
  const poCounts = useMemo(() => {
    const dateFiltered = orders.filter(o => {
      const oDate = new Date(o.createdAt || o.orderedAt).toISOString().slice(0, 10);
      return oDate >= poFromDate && oDate <= poToDate;
    });
    return {
      Placed: dateFiltered.filter(o => o.status === "DRAFT" || o.status === "ORDERED").length,
      Approved: dateFiltered.filter(o => o.status === "ORDERED").length,
      Rejected: dateFiltered.filter(o => o.status === "CANCELLED").length,
      Partial_Settled: dateFiltered.filter(o => o.status === "PARTIALLY_RECEIVED").length,
      Settled: dateFiltered.filter(o => o.status === "RECEIVED").length,
      Cancelled: dateFiltered.filter(o => o.status === "CANCELLED").length,
      Total: dateFiltered.length
    };
  }, [orders, poFromDate, poToDate]);

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const oDate = new Date(o.createdAt || o.orderedAt).toISOString().slice(0, 10);
      const inDateRange = oDate >= poFromDate && oDate <= poToDate;
      if (!inDateRange) return false;

      if (poFilterStatus === "Placed") return o.status === "DRAFT" || o.status === "ORDERED";
      if (poFilterStatus === "Approved") return o.status === "ORDERED";
      if (poFilterStatus === "Rejected") return o.status === "CANCELLED";
      if (poFilterStatus === "Partial_Settled") return o.status === "PARTIALLY_RECEIVED";
      if (poFilterStatus === "Settled") return o.status === "RECEIVED";
      if (poFilterStatus === "Cancelled") return o.status === "CANCELLED";
      return true;
    });
  }, [orders, poFilterStatus, poFromDate, poToDate]);
  const draftOrders = useMemo(() => orders.filter(o => o.status === "DRAFT"), [orders]);

  useEffect(() => {
    if (draftOrders.length > 0 && !selectedPoId) {
      setSelectedPoId(draftOrders[0].id);
    }
  }, [draftOrders, selectedPoId]);

  const selectedOrder = useMemo(() => {
    return draftOrders.find(o => o.id === selectedPoId) || draftOrders[0] || null;
  }, [draftOrders, selectedPoId]);

  const filteredReconProducts = useMemo(() => {
    return products.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(reconSearch.toLowerCase()) ||
        (p.sku && p.sku.toLowerCase().includes(reconSearch.toLowerCase())) ||
        (p.barcode && p.barcode.toLowerCase().includes(reconSearch.toLowerCase()));
      const matchesCategory = reconCategoryId === "All" || p.categoryId === reconCategoryId;
      return matchesSearch && matchesCategory;
    });
  }, [products, reconSearch, reconCategoryId]);

  const mostUsedConsumables = useMemo(() => {
    const consumedMap = {};
    movements.forEach(m => {
      if (m.product?.productType === "CONSUMABLE" && m.quantity < 0) {
        if (!consumedMap[m.product.id]) {
          consumedMap[m.product.id] = { product: m.product, totalConsumed: 0, lastUsed: m.createdAt };
        }
        consumedMap[m.product.id].totalConsumed += Math.abs(m.quantity);
        if (new Date(m.createdAt) > new Date(consumedMap[m.product.id].lastUsed)) {
          consumedMap[m.product.id].lastUsed = m.createdAt;
        }
      }
    });
    return Object.values(consumedMap)
      .sort((a, b) => b.totalConsumed - a.totalConsumed)
      .slice(0, 5);
  }, [movements]);


  useEffect(() => {
    if (selectedOrder) {
      setTempPoItems(selectedOrder.items || []);
    } else {
      setTempPoItems([]);
    }
  }, [selectedOrder]);

  useEffect(() => {
    setPurchaseOrderForm((prev) => ({
      ...prev,
      branchId: prev.branchId || branches[0]?.id || "",
      vendorId: prev.vendorId || vendors[0]?.id || "",
      items: prev.items.map((item) => {
        if (!item.productId && products[0]?.id) {
          return {
            ...item,
            productId: products[0].id,
            unitCost: item.unitCost || Number(products[0].costPrice || 0)
          };
        }
        return item;
      })
    }));
  }, [branches, vendors, products]);

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/owner/inventory/products", { ...productForm, costPrice: Number(productForm.costPrice), sellingPrice: Number(productForm.sellingPrice), currentStock: Number(productForm.currentStock), minStock: Number(productForm.minStock), unit: productForm.unit || null, unitConversion: productForm.unitConversion !== "" ? Number(productForm.unitConversion) : null, favourite: Boolean(productForm.favourite), discountType: productForm.discountType || "NONE", discountValue: productForm.discountValue ? Number(productForm.discountValue) : 0 });
      setIsProductModalOpen(false);
      setProductForm(emptyProduct);
      loadAll();
    } catch (error) {
      setStatus({ error: formatApiError(error), success: "" });
    }
  };

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/owner/inventory/categories", { ...categoryForm, branchId: selectedBranchId || null, sortOrder: Number(categoryForm.sortOrder) });
      setIsCategoryModalOpen(false);
      setCategoryForm(emptyCategory);
      loadAll();
    } catch (error) {
      setStatus({ error: formatApiError(error), success: "" });
    }
  };

  const handleMovementSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/owner/inventory/stock-movements", { ...movementForm, quantity: Number(movementForm.quantity) });
      setIsMovementModalOpen(false);
      setMovementForm(emptyMovement);
      loadAll();
    } catch (error) {
      setStatus({ error: formatApiError(error), success: "" });
    }
  };

  const handleVendorSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/owner/purchases/vendors", {
        ...vendorForm,
        branchId: vendorForm.branchId || null
      });
      setStatus({ success: "Vendor created successfully!", error: "" });
      setVendorForm(emptyVendor);
      setIsVendorModalOpen(false);
      loadAll();
    } catch (error) {
      setStatus({ error: formatApiError(error), success: "" });
    }
  };

  const updatePoItem = (index, field, value) => {
    setPurchaseOrderForm((prev) => ({
      ...prev,
      items: prev.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      ))
    }));
  };

  const addPoItemRow = () => {
    setPurchaseOrderForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyPoItem()]
    }));
  };

  const removePoItemRow = (index) => {
    setPurchaseOrderForm((prev) => ({
      ...prev,
      items: prev.items.length === 1 ? prev.items : prev.items.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const closePurchaseOrderModal = () => {
    setIsPurchaseOrderModalOpen(false);
    setPurchaseOrderForm({
      branchId: branches[0]?.id || "",
      vendorId: vendors[0]?.id || "",
      notes: "",
      items: [createEmptyPoItem()]
    });
    if (location.pathname.includes("/admin/purchases/orders/create")) {
      navigate("/admin/purchases/orders");
    }
  };

  const handlePurchaseOrderSubmit = async (e) => {
    e.preventDefault();
    try {
      const { data: createdOrder } = await api.post("/owner/purchases/orders", {
        branchId: purchaseOrderForm.branchId,
        vendorId: purchaseOrderForm.vendorId,
        notes: purchaseOrderForm.notes,
        items: purchaseOrderForm.items.map((item) => ({
          productId: item.productId,
          quantityOrdered: Number(item.quantityOrdered),
          unitCost: Number(item.unitCost)
        }))
      });

      const vendor = vendors.find((v) => v.id === purchaseOrderForm.vendorId);
      const vendorEmail = String(vendor?.email || "").trim();
      let emailNotice = " (No email saved on this vendor.)";

      if (vendorEmail) {
        try {
          const salonName = auth?.membership?.salonName || "Salon";
          const placedBy = auth?.user?.name || "";
          const branch = branches.find((b) => b.id === (purchaseOrderForm.branchId || createdOrder?.branchId));
          const orderNumber = createdOrder?.orderNumber || "PO";
          const orderDate = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

          let grandTotal = 0;
          const itemLines = purchaseOrderForm.items.map((item, idx) => {
            const prod = products.find((p) => p.id === item.productId);
            const qty = Number(item.quantityOrdered || 0);
            const unitCost = Number(item.unitCost || 0);
            const lineTotal = qty * unitCost;
            grandTotal += lineTotal;
            const unit = prod?.unit ? ` ${prod.unit}` : "";
            const sku = prod?.sku ? ` (SKU: ${prod.sku})` : "";
            return `${idx + 1}. ${prod?.name || "Product"}${sku} — Qty: ${qty}${unit} × ${formatMoney(unitCost)} = ${formatMoney(lineTotal)}`;
          });

          const message = [
            `Hello ${vendor?.firmName || vendor?.name || "Vendor"},`,
            ``,
            `A new Purchase Order has been placed by ${salonName}${branch?.name ? ` (${branch.name})` : ""}.`,
            ``,
            `Order Number: ${orderNumber}`,
            `Order Date: ${orderDate}`,
            branch?.name ? `Delivery Branch: ${branch.name}` : "",
            branch?.address ? `Address: ${branch.address}` : "",
            branch?.phone ? `Contact Phone: ${branch.phone}` : "",
            placedBy ? `Placed By: ${placedBy}` : "",
            purchaseOrderForm.notes ? `\nRequirement / Notes:\n${purchaseOrderForm.notes}` : "",
            ``,
            `Order Requirements:`,
            ...itemLines,
            ``,
            `Estimated Total: ${formatMoney(grandTotal)}`,
            ``,
            `Please confirm stock availability and expected delivery schedule.`
          ]
            .filter((line) => line !== "")
            .join("\n");

          await api.post("/owner/whatsapp/send-manual", {
            channel: "EMAIL",
            email: vendorEmail,
            templateType: `New Purchase Order ${orderNumber} from ${salonName}`,
            message
          });
          emailNotice = ` Requirement email sent to ${vendorEmail}.`;
        } catch (emailErr) {
          console.error("[PO Vendor Email] Failed:", emailErr);
          emailNotice = ` (Could not send email to ${vendorEmail}.)`;
        }
      }

      setStatus({ success: `Purchase order created successfully!${emailNotice}`, error: "" });
      closePurchaseOrderModal();
      loadAll();
    } catch (error) {
      setStatus({ error: formatApiError(error), success: "" });
    }
  };

  const handleApprove = async () => {
    if (!selectedOrder) return;
    try {
      setLoading(true);
      await api.patch(`/owner/purchases/orders/${selectedOrder.id}/approve`, { notes: commentText });
      setStatus({ success: "Purchase order approved successfully!", error: "" });
      setSelectedPoId(null);
      setCommentText("");
      loadAll();
    } catch (err) {
      setStatus({ error: formatApiError(err), success: "" });
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedOrder) return;
    try {
      setLoading(true);
      await api.patch(`/owner/purchases/orders/${selectedOrder.id}/reject`, { notes: commentText });
      setStatus({ success: "Purchase order rejected.", error: "" });
      setSelectedPoId(null);
      setCommentText("");
      loadAll();
    } catch (err) {
      setStatus({ error: formatApiError(err), success: "" });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteItem = (itemId) => {
    setTempPoItems(prev => prev.filter(item => item.id !== itemId));
  };

  const tabs = [
    { name: "Dashboard", icon: <Activity size={18} /> },
    { name: "Manage Products", icon: <Activity size={18} /> },
    { name: "Low Stock", icon: <AlertTriangle size={18} /> },
    { name: "Purchase Order", icon: <ShoppingCart size={18} /> },
    { name: "Approval", icon: <CheckCircle size={18} /> },
    { name: "Stock Reconciliation", icon: <RefreshCw size={18} /> },
    { name: "Vendor Management", icon: <Users size={18} /> }
  ];

  return (
    <div className="inventory-layout">
      {/* SIDEBAR */}
      <div className="inventory-sidebar">
        <div style={{
          padding: "14px 12px 10px",
          borderBottom: "1px solid rgba(255,255,255,0.06)"
        }} />
        <div className="sidebar-nav-container" style={{ flexGrow: 1, overflowY: "auto", padding: "10px 10px", display: "flex", flexDirection: "column", gap: "2px" }}>
          {tabs.map(tab => {
            const isActive = activeTab === tab.name;
            return (
              <button
                key={tab.name}
                onClick={() => {
                  setActiveTab(tab.name);
                  if (tab.name === "Dashboard") navigate("/admin/inventory");
                  if (tab.name === "Manage Products") navigate("/admin/product-categories");
                  if (tab.name === "Low Stock") navigate("/admin/inventory/low-stock");
                  if (tab.name === "Purchase Order") navigate("/admin/purchases/orders");
                  if (tab.name === "Approval") navigate("/admin/inventory/approval");
                  if (tab.name === "Stock Reconciliation") navigate("/admin/inventory/reconciliation");
                  if (tab.name === "Vendor Management") navigate("/admin/purchases/vendors");
                }}
                style={{
                  display: "flex", alignItems: "center", gap: "11px", width: "100%",
                  padding: "10px 12px",
                  border: "none", borderRadius: "8px",
                  background: isActive ? "rgba(255,255,255,0.08)" : "transparent",
                  color: isActive ? "#e2e8f0" : "#7c8494",
                  fontSize: "0.845rem",
                  fontWeight: isActive ? "600" : "500",
                  cursor: "pointer",
                  transition: "background 140ms ease, color 140ms ease",
                  textAlign: "left",
                }}
                onMouseEnter={e => {
                  if (!isActive) {
                    e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                    e.currentTarget.style.color = "#c8cdd6";
                  }
                }}
                onMouseLeave={e => {
                  if (!isActive) {
                    e.currentTarget.style.background = "transparent";
                    e.currentTarget.style.color = "#7c8494";
                  }
                }}
              >
                <span style={{ display: "flex", alignItems: "center", color: isActive ? "#c8cdd6" : "#555e6e", flexShrink: 0 }}>
                  {tab.icon}
                </span>
                {tab.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="inventory-content">
        {loading && <div style={{ position: "absolute", top: 20, left: "50%", transform: "translateX(-50%)", zIndex: 100 }}><PageLoader title="Loading..." /></div>}

        {activeTab === "Dashboard" && (
          <div className="inv-dashboard-wrapper" style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <h2 className="inv-dash-page-title" style={{ margin: 0, fontSize: "1.6rem", color: "#0f172a", fontWeight: "700" }}>Inventory Dashboard</h2>

            {/* Top KPI Row */}
            <div className="inv-kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 24 }}>

              <div className="inv-kpi-card" style={{ background: "#fff", borderRadius: 20, padding: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #f1f5f9", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02), 0 4px 6px -4px rgba(0, 0, 0, 0.02)" }}>
                <div>
                  <div className="inv-kpi-label" style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Pending PO</div>
                  <div className="inv-kpi-val" style={{ fontSize: "2.2rem", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>{pendingOrders}</div>
                </div>
                <div className="inv-kpi-icon-box" style={{ width: 60, height: 60, borderRadius: 16, background: "#f3e8ff", display: "flex", alignItems: "center", justifyContent: "center", color: "#9333ea", boxShadow: "0 4px 10px rgba(147, 51, 234, 0.1)" }}>
                  <ShoppingCart className="inv-kpi-icon" size={28} strokeWidth={2.5} />
                </div>
              </div>

              <div className="inv-kpi-card" style={{ background: "#fff", borderRadius: 20, padding: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #f1f5f9", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02), 0 4px 6px -4px rgba(0, 0, 0, 0.02)" }}>
                <div>
                  <div className="inv-kpi-label" style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Approved PO</div>
                  <div className="inv-kpi-val" style={{ fontSize: "2.2rem", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>{approvedOrders}</div>
                </div>
                <div className="inv-kpi-icon-box" style={{ width: 60, height: 60, borderRadius: 16, background: "#ecfdf5", display: "flex", alignItems: "center", justifyContent: "center", color: "#10b981", boxShadow: "0 4px 10px rgba(16, 185, 129, 0.1)" }}>
                  <CheckCircle className="inv-kpi-icon" size={28} strokeWidth={2.5} />
                </div>
              </div>

              <div className="inv-kpi-card" style={{ background: "#fff", borderRadius: 20, padding: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #f1f5f9", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02), 0 4px 6px -4px rgba(0, 0, 0, 0.02)" }}>
                <div>
                  <div className="inv-kpi-label" style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rejected PO</div>
                  <div className="inv-kpi-val" style={{ fontSize: "2.2rem", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>{rejectedOrders}</div>
                </div>
                <div className="inv-kpi-icon-box" style={{ width: 60, height: 60, borderRadius: 16, background: "#fef2f2", display: "flex", alignItems: "center", justifyContent: "center", color: "#ef4444", boxShadow: "0 4px 10px rgba(239, 68, 68, 0.1)" }}>
                  <XCircle className="inv-kpi-icon" size={28} strokeWidth={2.5} />
                </div>
              </div>

              <div className="inv-kpi-card" style={{ background: "#fff", borderRadius: 20, padding: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #f1f5f9", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02), 0 4px 6px -4px rgba(0, 0, 0, 0.02)", cursor: "pointer", transition: "transform 0.2s, box-shadow 0.2s" }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 20px 25px -5px rgba(0, 0, 0, 0.05)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 10px 15px -3px rgba(0, 0, 0, 0.02)'; }}
                onClick={() => { setActiveTab("Low Stock"); navigate("/admin/inventory/low-stock"); }}>
                <div>
                  <div className="inv-kpi-label" style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Min Stock Items</div>
                  <div className="inv-kpi-val" style={{ fontSize: "2.2rem", fontWeight: 800, color: "#0f172a", marginTop: 8 }}>{lowStock.length}</div>
                </div>
                <div className="inv-kpi-icon-box" style={{ width: 60, height: 60, borderRadius: 16, background: "#fffbeb", display: "flex", alignItems: "center", justifyContent: "center", color: "#f59e0b", boxShadow: "0 4px 10px rgba(245, 158, 11, 0.1)" }}>
                  <AlertTriangle className="inv-kpi-icon" size={28} strokeWidth={2.5} />
                </div>
              </div>
            </div>

            {/* Summary Cards Row */}
            <div className="inventory-summary-cards" style={{ marginTop: 8 }}>

              <div style={{ background: "white", borderRadius: 20, border: "1px solid #f1f5f9", padding: "32px 24px", textAlign: "center", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02)" }}>
                <div style={{ width: 48, height: 48, borderRadius: "50%", background: "#f8fafc", color: "#64748b", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  <Package size={24} />
                </div>
                <h3 style={{ margin: "0 0 24px 0", fontSize: "1.1rem", color: "#0f172a", fontWeight: 700 }}>Inventory Summary</h3>
                <div className="inventory-product-summary-inner" style={{ gap: 24 }}>
                  <div style={{ background: "#f8fafc", padding: "16px", borderRadius: 16 }}>
                    <div style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>Stock In Hand</div>
                    <div style={{ fontSize: "1.8rem", color: "#0ea5e9", fontWeight: 800, marginTop: 8 }}>{totalStock.toFixed(0)}</div>
                  </div>
                  <div style={{ background: "#f8fafc", padding: "16px", borderRadius: 16 }}>
                    <div style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>To Receive</div>
                    <div style={{ fontSize: "1.8rem", color: "#0f172a", fontWeight: 800, marginTop: 8 }}>{stockYetToBeReceived}</div>
                  </div>
                </div>
              </div>

              <div style={{ background: "white", borderRadius: 20, border: "1px solid #f1f5f9", padding: "32px 24px", textAlign: "center", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02)" }}>
                <div style={{ width: 48, height: 48, borderRadius: "50%", background: "#f8fafc", color: "#64748b", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                  <Layers size={24} />
                </div>
                <h3 style={{ margin: "0 0 24px 0", fontSize: "1.1rem", color: "#0f172a", fontWeight: 700 }}>Product Summary</h3>
                <div className="inventory-product-summary">
                  <div style={{ background: "#f8fafc", padding: "16px", borderRadius: 16 }}>
                    <div style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>Total Items</div>
                    <div style={{ fontSize: "1.8rem", color: "#0ea5e9", fontWeight: 800, marginTop: 8 }}>{products.length}</div>
                  </div>
                  <div style={{ background: "#ecfdf5", padding: "16px", borderRadius: 16 }}>
                    <div style={{ fontSize: "0.75rem", color: "#047857", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>Active</div>
                    <div style={{ fontSize: "1.8rem", color: "#10b981", fontWeight: 800, marginTop: 8 }}>{activeItems}</div>
                  </div>
                  <div style={{ background: "#fef2f2", padding: "16px", borderRadius: 16 }}>
                    <div style={{ fontSize: "0.75rem", color: "#b91c1c", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>Inactive</div>
                    <div style={{ fontSize: "1.8rem", color: "#ef4444", fontWeight: 800, marginTop: 8 }}>{products.length - activeItems}</div>
                  </div>
                </div>
              </div>

            </div>

            {/* Top Selling Items */}
            {topSelling.length > 0 && (
              <div style={{ background: "white", borderRadius: 20, border: "1px solid #f1f5f9", overflow: "hidden", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02)" }}>
                <div style={{ padding: "20px 24px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 8, height: 24, background: "#0ea5e9", borderRadius: 4 }}></div>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a", fontWeight: 700 }}>Top Selling Items</h3>
                </div>
                <div style={{ padding: "32px", display: "flex", gap: "32px", flexWrap: "wrap", justifyContent: "center" }}>
                  {topSelling.map((item) => (
                    <div key={item.product?.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 150 }}>
                      <div style={{
                        width: 110, height: 110, borderRadius: 24,
                        border: "1px solid #e2e8f0",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        background: "#fff", overflow: "hidden",
                        boxShadow: "0 4px 10px rgba(0,0,0,0.03)",
                        marginBottom: 12
                      }}>
                        {item.product?.imageUrl ? (
                          <img src={item.product.imageUrl} alt={item.product.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <rect x="12" y="8" width="10" height="32" rx="3" stroke="#94a3b8" strokeWidth="2" fill="#f8fafc" />
                            <rect x="26" y="14" width="8" height="26" rx="2" stroke="#94a3b8" strokeWidth="2" fill="#f8fafc" />
                            <circle cx="30" cy="12" r="4" stroke="#94a3b8" strokeWidth="2" fill="#f8fafc" />
                          </svg>
                        )}
                      </div>
                      <div style={{ fontSize: "0.9rem", color: "#0f172a", fontWeight: 700, textAlign: "center", lineHeight: 1.3 }}>
                        {item.product?.name}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 4, background: "#f1f5f9", padding: "2px 8px", borderRadius: 12, fontWeight: 600 }}>
                        {item.totalSold} sold
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tables Row */}
            <div style={{ background: "white", borderRadius: 20, border: "1px solid #f1f5f9", overflow: "hidden", boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.02)" }}>
              <div style={{ padding: "20px 24px", borderBottom: "1px solid #f1f5f9", display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 8, height: 24, background: "#10b981", borderRadius: 4 }}></div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#0f172a", fontWeight: 700 }}>Most Used Consumables</h3>
              </div>
              <div style={{ overflowX: "auto", width: "100%" }}>
                <table style={{ width: "100%", minWidth: "650px", borderCollapse: "collapse", textAlign: "left" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", color: "#64748b", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                      <th style={{ padding: "16px 24px", fontWeight: 700 }}>Product Name</th>
                      <th style={{ padding: "16px 24px", fontWeight: 700 }}>Category</th>
                      <th style={{ padding: "16px 24px", fontWeight: 700 }}>Total Consumed</th>
                      <th style={{ padding: "16px 24px", fontWeight: 700 }}>Last Used</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mostUsedConsumables.map(m => (
                      <tr key={m.product.id} style={{ borderBottom: "1px solid #f1f5f9", transition: "background 0.2s" }} onMouseEnter={e => e.currentTarget.style.background = "#f8fafc"} onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                        <td style={{ padding: "16px 24px", fontSize: "0.95rem", color: "#0f172a", fontWeight: 600 }}>{m.product.name}</td>
                        <td style={{ padding: "16px 24px", fontSize: "0.9rem", color: "#64748b" }}>
                          <span style={{ background: "#f1f5f9", padding: "4px 10px", borderRadius: 12, fontWeight: 500 }}>
                            {m.product.category?.name || "Consumable"}
                          </span>
                        </td>
                        <td style={{ padding: "16px 24px", fontSize: "0.95rem", color: "#ef4444", fontWeight: 700 }}>{m.totalConsumed} {m.product.unit || ""}</td>
                        <td style={{ padding: "16px 24px", fontSize: "0.9rem", color: "#64748b", fontWeight: 500 }}>{new Date(m.lastUsed).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
                      </tr>
                    ))}
                    {mostUsedConsumables.length === 0 && <tr><td colSpan="4" style={{ padding: 32, textAlign: "center", color: "#94a3b8", fontSize: "0.95rem" }}>No consumables used yet.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Tab Implementations */}

        {activeTab === "Low Stock" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "1.6rem", color: "#0f172a", fontWeight: "700" }}>Low Stock Products</h2>
              <span style={{ fontSize: "0.9rem", color: "#64748b", fontWeight: 500 }}>{lowStock.length} item{lowStock.length !== 1 ? "s" : ""} below minimum</span>
            </div>
            {lowStock.length === 0 ? (
              <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", borderRadius: 12, padding: "32px", textAlign: "center" }}>
                <CheckCircle size={32} color="#059669" style={{ marginBottom: 12 }} />
                <div style={{ color: "#065f46", fontWeight: 700, fontSize: "1.1rem" }}>All products are sufficiently stocked</div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {lowStock.map((item) => (
                  <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fff", border: "1px solid #fee2e2", borderRadius: 12, padding: "16px 20px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <div style={{ background: "#fef2f2", borderRadius: 10, width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <AlertTriangle size={18} color="#dc2626" />
                      </div>
                      <div>
                        <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "#0f172a" }}>{item.name}</div>
                        <div style={{ fontSize: "0.8rem", color: "#64748b", marginTop: 2 }}>Min: {item.minStock} {item.unit || ""} {item.category ? `| ${item.category.name}` : ""}</div>
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span style={{ background: "#fef2f2", color: "#dc2626", fontWeight: 700, fontSize: "0.85rem", padding: "6px 14px", borderRadius: 8, border: "1px solid #fecaca" }}>
                        {item.currentStock} left
                      </span>
                      {Number(item.minStock) - Number(item.currentStock) > 0 ? (
                        <span style={{ background: "#f0fdf4", color: "#16a34a", fontWeight: 700, fontSize: "0.85rem", padding: "6px 14px", borderRadius: 8, border: "1px solid #bbf7d0" }}>
                          Need {Number(item.minStock) - Number(item.currentStock)} more
                        </span>
                      ) : (
                        <span style={{ background: "#fffbeb", color: "#d97706", fontWeight: 700, fontSize: "0.85rem", padding: "6px 14px", borderRadius: 8, border: "1px solid #fde68a" }}>
                          Restock Required
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab !== "Dashboard" && activeTab === "Purchase Order" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Filters Row */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
              {/* Left Side: Date Inputs */}
              <div className="inv-filters-date-group" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.9rem", color: "#64748b", fontWeight: 500 }}>From :</span>
                  <input
                    type="date"
                    value={poFromDate}
                    onChange={(e) => setPoFromDate(e.target.value)}
                    max={poToDate || undefined}
                    style={{ padding: "8px 12px", border: "1px solid #cbd5e1", borderRadius: 6, outline: "none", color: "#334155", fontWeight: 500 }}
                  />
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: "0.9rem", color: "#64748b", fontWeight: 500 }}>To :</span>
                  <input
                    type="date"
                    value={poToDate}
                    onChange={(e) => setPoToDate(e.target.value)}
                    min={poFromDate || undefined}
                    style={{ padding: "8px 12px", border: "1px solid #cbd5e1", borderRadius: 6, outline: "none", color: "#334155", fontWeight: 500 }}
                  />
                </div>
              </div>

              {/* Right Side: Status Tabs and New Button */}
              <div className="inv-status-roller" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {[
                  { label: "Placed", count: poCounts.Placed },
                  { label: "Approved", count: poCounts.Approved },
                  { label: "Rejected", count: poCounts.Rejected },
                  { label: "Partial_Settled", count: poCounts.Partial_Settled },
                  { label: "Settled", count: poCounts.Settled },
                  { label: "Cancelled", count: poCounts.Cancelled },
                  { label: "Total", count: poCounts.Total }
                ].map((btn) => {
                  const isActive = poFilterStatus === btn.label;
                  return (
                    <button
                      key={btn.label}
                      onClick={() => setPoFilterStatus(btn.label)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "8px 16px",
                        borderRadius: 6,
                        border: isActive ? "none" : "1px solid #cbd5e1",
                        background: isActive ? "#3b82f6" : "white",
                        color: isActive ? "white" : "#475569",
                        fontWeight: 600,
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        transition: "all 0.2s"
                      }}
                    >
                      {btn.label.replace("_", " ")}
                      <span style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "2px 6px",
                        minWidth: 20,
                        borderRadius: "10px",
                        background: isActive ? "rgba(255,255,255,0.2)" : "#f1f5f9",
                        color: isActive ? "white" : "#64748b",
                        fontSize: "0.75rem",
                        fontWeight: 700
                      }}>
                        {btn.count}
                      </span>
                    </button>
                  );
                })}

                {/* New + button */}
                <button
                  onClick={() => navigate("/admin/purchases/orders/create")}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "8px 16px",
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                    background: "white",
                    color: "#475569",
                    fontWeight: 600,
                    fontSize: "0.85rem",
                    cursor: "pointer"
                  }}
                >
                  New <Plus size={16} style={{ color: "var(--accent, #3b82f6)" }} />
                </button>
              </div>
            </div>

            {/* Content Panel */}
            <div style={{ background: "white", borderRadius: 12, border: "1px solid #e2e8f0", padding: filteredOrders.length === 0 ? "80px 24px" : "0px", minHeight: 300, display: "flex", flexDirection: "column", justifyContent: "center" }}>
              {filteredOrders.length === 0 ? (
                <div style={{ textAlign: "center", color: "#64748b" }}>
                  <span style={{ fontSize: "1.25rem", fontWeight: 600, display: "block" }}>
                    {poFilterStatus.replace("_", " ")} Purchase Orders Not Available
                  </span>
                </div>
              ) : (
                <div style={{ overflowX: "auto", width: "100%" }}>
                  <table style={{ width: "100%", minWidth: "650px", borderCollapse: "collapse", textAlign: "left" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc", color: "#475569", fontSize: "0.85rem", textTransform: "uppercase" }}>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>PO #</th>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>Date</th>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>Vendor</th>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>Products</th>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>Amount</th>
                        <th style={{ padding: "16px 24px", fontWeight: 600 }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map(o => (
                        <tr key={o.id} style={{ borderTop: "1px solid #e2e8f0" }}>
                          <td style={{ padding: "16px 24px", fontWeight: 500, color: "#0f172a" }}>{o.orderNumber || o.id?.slice(-6)}</td>
                          <td style={{ padding: "16px 24px", color: "#64748b" }}>{new Date(o.createdAt || o.orderedAt).toLocaleDateString()}</td>
                          <td style={{ padding: "16px 24px", color: "#64748b" }}>{o.vendor?.name || "-"}</td>
                          <td style={{ padding: "16px 24px", color: "#64748b" }}>{o.items?.length || 0} items</td>
                          <td style={{ padding: "16px 24px", fontWeight: 600 }}>{formatMoney(o.totalCost || 0)}</td>
                          <td style={{ padding: "16px 24px" }}>
                            <span style={{ padding: "4px 8px", borderRadius: 20, fontSize: "0.8rem", fontWeight: 600, background: o.status === "RECEIVED" ? "#dcfce7" : o.status === "CANCELLED" ? "#fee2e2" : "#fef3c7", color: o.status === "RECEIVED" ? "#166534" : o.status === "CANCELLED" ? "#991b1b" : "#92400e" }}>{o.status}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Approval Tab Custom Implementation */}
        {activeTab !== "Dashboard" && activeTab === "Approval" && (
          <div className="split-pane-container" style={{ display: "flex", background: "white", borderRadius: 12, border: "1px solid #e2e8f0", overflow: "hidden", minHeight: 600 }}>
            {/* Left sidebar block */}
            <div className="split-pane-left" style={{ width: 280, minWidth: 280, borderRight: "1px solid #e2e8f0", background: "#f8fafc", display: "flex", flexDirection: "column" }}>
              <div style={{ padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e2e8f0", fontWeight: 700, color: "#1e293b", fontSize: "0.95rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <ChevronDown size={18} color="#64748b" />
                  Purchase Order
                </div>
                <span style={{ background: "#cbd5e1", color: "#475569", borderRadius: 20, fontSize: "0.75rem", padding: "2px 8px", fontWeight: 700 }}>
                  {draftOrders.length}
                </span>
              </div>
              <div style={{ flexGrow: 1, overflowY: "auto" }}>
                {draftOrders.map(o => {
                  const isSelected = selectedPoId === o.id;
                  return (
                    <button
                      key={o.id}
                      onClick={() => setSelectedPoId(o.id)}
                      style={{
                        width: "100%",
                        padding: "16px 20px",
                        textAlign: "left",
                        background: isSelected ? "#3b82f6" : "transparent",
                        color: isSelected ? "white" : "#475569",
                        border: "none",
                        borderBottom: "1px solid #e2e8f0",
                        cursor: "pointer",
                        fontWeight: 600,
                        fontSize: "0.9rem",
                        transition: "all 0.2s"
                      }}
                    >
                      {o.orderNumber || o.id?.slice(-6)}
                    </button>
                  );
                })}
                {draftOrders.length === 0 && (
                  <div style={{ padding: 24, textAlign: "center", color: "#64748b", fontSize: "0.85rem" }}>
                    No pending purchase orders
                  </div>
                )}
              </div>
            </div>

            {/* Right details block */}
            <div className="split-pane-right" style={{ flexGrow: 1, display: "flex", flexDirection: "column", padding: 24 }}>
              {!selectedOrder ? (
                <div style={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", fontWeight: 600 }}>
                  Select a purchase order to view details and approval actions.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 24 }}>
                  {/* Meta Details Row */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, borderBottom: "1px solid #f1f5f9", paddingBottom: 20 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Requested To :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>{selectedOrder.vendor?.name || "-"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Created On :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>
                        {new Date(selectedOrder.createdAt || selectedOrder.orderedAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Expected On :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>
                        {new Date(new Date(selectedOrder.createdAt || selectedOrder.orderedAt).getTime() + 48 * 60 * 60 * 1000).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Po Id :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>{selectedOrder.orderNumber || selectedOrder.id}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Requested By :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>{selectedOrder.createdByUser?.name || "Owner"}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Request Remark :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>{selectedOrder.notes || "-"}</span>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Total Items :</span>
                      <span style={{ fontSize: "0.95rem", color: "#0f172a", fontWeight: 700 }}>{tempPoItems.length}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <span style={{ fontSize: "0.85rem", color: "#64748b", fontWeight: 500 }}>Total Value :</span>
                      <span style={{ fontSize: "0.95rem", color: "var(--accent, #3b82f6)", fontWeight: 700 }}>
                        {formatMoney(tempPoItems.reduce((acc, item) => acc + (Number(item.quantityOrdered) * Number(item.unitCost)), 0))}
                      </span>
                    </div>
                  </div>

                  {/* Items List Table */}
                  <div style={{ flexGrow: 1, overflowY: "auto", minHeight: 250 }}>
                    <div style={{ overflowX: "auto", width: "100%" }}>
                      <table style={{ width: "100%", minWidth: "600px", borderCollapse: "collapse", textAlign: "left" }}>
                        <thead>
                          <tr style={{ background: "#e0f2fe", color: "#0369a1", fontSize: "0.85rem", textTransform: "uppercase" }}>
                            <th style={{ padding: "12px 16px", fontWeight: 600 }}>Sr.No.</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600 }}>Item Name</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600 }}>In Stock</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600, width: 100 }}>Quantity</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600 }}>Price</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600 }}>Total Value</th>
                            <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tempPoItems.map((item, idx) => {
                            const product = products.find(p => p.id === item.productId);
                            const inStock = product ? (product.currentStock || 0) : 0;
                            const totalVal = Number(item.quantityOrdered) * Number(item.unitCost);
                            return (
                              <tr key={item.id || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#475569" }}>{idx + 1}.</td>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#0f172a", fontWeight: 500 }}>{item.product?.name || product?.name || "-"}</td>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#475569" }}>{inStock}</td>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#334155", fontWeight: 600 }}>
                                  {item.quantityOrdered}
                                </td>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#475569" }}>{formatMoney(item.unitCost)}</td>
                                <td style={{ padding: "14px 16px", fontSize: "0.9rem", color: "#0f172a", fontWeight: 600 }}>{formatMoney(totalVal)}</td>
                                <td style={{ padding: "14px 16px", textAlign: "center", color: "#94a3b8", fontWeight: 600 }}>
                                  Review only
                                </td>
                              </tr>
                            );
                          })}
                          {tempPoItems.length === 0 && (
                            <tr>
                              <td colSpan="7" style={{ padding: 24, textAlign: "center", color: "#94a3b8" }}>
                                No items in this purchase order
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Comment & Buttons Block */}
                  <div style={{ display: "flex", flexDirection: "column", gap: 16, borderTop: "1px solid #f1f5f9", paddingTop: 20 }}>
                    <textarea
                      placeholder="Write a comment"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      style={{
                        width: "100%",
                        minHeight: 60,
                        maxHeight: 120,
                        padding: "12px",
                        border: "1px solid #cbd5e1",
                        borderRadius: 8,
                        outline: "none",
                        fontSize: "0.9rem",
                        fontFamily: "inherit",
                        resize: "vertical"
                      }}
                    />
                    <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
                      <button
                        onClick={handleReject}
                        style={{
                          padding: "10px 24px",
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          background: "white",
                          color: "#475569",
                          fontWeight: 600,
                          fontSize: "0.9rem",
                          cursor: "pointer",
                          transition: "all 0.2s"
                        }}
                      >
                        Reject
                      </button>
                      <button
                        onClick={handleApprove}
                        style={{
                          padding: "10px 24px",
                          border: "none",
                          borderRadius: 8,
                          background: "var(--button-bg-solid, #3b82f6)",
                          color: "white",
                          fontWeight: 600,
                          fontSize: "0.9rem",
                          cursor: "pointer",
                          transition: "all 0.2s"
                        }}
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Stock Reconciliation Tab */}
        {activeTab === "Stock Reconciliation" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Status Messages */}
            {status.success && (
              <div style={{ padding: "12px 16px", borderRadius: 8, background: "#dcfce7", color: "#166534", fontSize: "0.9rem", fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {status.success}
                <button onClick={() => setStatus({ error: "", success: "" })} style={{ background: "none", border: "none", cursor: "pointer", color: "#166534", fontWeight: 700, fontSize: "1rem" }}>x</button>
              </div>
            )}
            {status.error && (
              <div style={{ padding: "12px 16px", borderRadius: 8, background: "#fee2e2", color: "#991b1b", fontSize: "0.9rem", fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                {status.error}
                <button onClick={() => setStatus({ error: "", success: "" })} style={{ background: "none", border: "none", cursor: "pointer", color: "#991b1b", fontWeight: 700, fontSize: "1rem" }}>x</button>
              </div>
            )}
            {/* Header Filters row */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 24, flexWrap: "wrap" }}>
                {/* Search */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontWeight: 600, color: "#475569", fontSize: "0.95rem" }}>Item :</span>
                  <div style={{ position: "relative" }}>
                    <Search size={16} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                    <input
                      type="text"
                      placeholder="Search By Name"
                      value={reconSearch}
                      onChange={(e) => setReconSearch(e.target.value)}
                      style={{
                        padding: "8px 12px 8px 36px",
                        border: "1px solid #cbd5e1",
                        borderRadius: 8,
                        fontSize: "0.9rem",
                        outline: "none",
                        width: 220,
                        transition: "all 0.2s"
                      }}
                    />
                  </div>
                </div>

                {/* Category Select */}
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontWeight: 600, color: "#475569", fontSize: "0.95rem" }}>Category:</span>
                  <CustomDropdown
                    value={reconCategoryId}
                    onChange={(e) => setReconCategoryId(e.target.value)}
                    style={{
                      padding: "8px 16px",
                      border: "1px solid #cbd5e1",
                      borderRadius: 8,
                      fontSize: "0.9rem",
                      background: "white",
                      outline: "none",
                      cursor: "pointer",
                      minWidth: 120
                    }}
                  >
                    <option value="All">All</option>
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </CustomDropdown>
                </div>
              </div>

              {/* Import / Export */}
              <div style={{ display: "flex", gap: 12 }}>
                <input
                  ref={reconImportRef}
                  type="file"
                  accept=".csv"
                  style={{ display: "none" }}
                  onChange={handleImportReconCsv}
                />
                <button
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 16px",
                    borderRadius: 8,
                    background: "var(--button-bg-solid, #3b82f6)",
                    color: "white",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    border: "none",
                    cursor: "pointer",
                    transition: "background 0.2s"
                  }}
                  onClick={() => reconImportRef.current?.click()}
                >
                  <Upload size={16} /> Import
                </button>
                <button
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 16px",
                    borderRadius: 8,
                    background: "var(--button-bg-solid, #3b82f6)",
                    color: "white",
                    fontWeight: 600,
                    fontSize: "0.9rem",
                    border: "none",
                    cursor: "pointer",
                    transition: "background 0.2s"
                  }}
                  onClick={() => handleExportReconCsv(filteredReconProducts)}
                >
                  <Download size={16} /> Export
                </button>
              </div>
            </div>

            {/* Table Area */}
            <div style={{ background: "white", borderRadius: 12, border: "1px solid #e2e8f0", overflowX: "auto" }}>
              <table style={{ width: "100%", minWidth: "700px", borderCollapse: "collapse", textAlign: "left", fontSize: "0.9rem" }}>
                <thead>
                  <tr style={{ background: "#e0f2fe", color: "#0369a1", textTransform: "none", borderBottom: "1px solid #cbd5e1" }}>
                    <th style={{ padding: "12px 16px", fontWeight: 600 }}>Category Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600 }}>Item Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Actual Stock</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Adjust Stock</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Stock Difference</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Unit</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Stock Value</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600 }}>Remark*</th>
                    <th style={{ padding: "12px 16px", fontWeight: 600, textAlign: "center" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReconProducts.map(p => {
                    const actualStock = Number(p.currentStock || 0);
                    const adjustStock = getEditValue(p.id, "adjustStock", actualStock);
                    const stockDiff = adjustStock - actualStock;
                    const stockValue = adjustStock * Number(p.costPrice || 0);

                    const remark = getEditValue(p.id, "remark", "");
                    const unit = p.productType === "CONSUMABLE" ? (p.unit || "ml") : (p.unit || "pcs");

                    return (
                      <tr key={p.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "12px 16px", color: "#475569" }}>{p.category?.name || "-"}</td>
                        <td style={{ padding: "12px 16px", fontWeight: 600, color: "#0f172a" }}>
                          {p.name}
                          {p.featured && <span style={{ fontSize: 10, background: "#fef3c7", color: "#92400e", padding: "1px 6px", borderRadius: 4, fontWeight: 700, marginLeft: 6 }}>★ Featured</span>}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "center", color: "#64748b" }}>{actualStock}</td>
                        <td style={{ padding: "12px 16px", textAlign: "center" }}>
                          <input
                            type="number"
                            value={adjustStock}
                            onChange={(e) => handleEditChange(p.id, "adjustStock", Number(e.target.value))}
                            style={{
                              width: 70,
                              padding: "6px 8px",
                              border: "1px solid #cbd5e1",
                              borderRadius: 6,
                              textAlign: "center",
                              outline: "none"
                            }}
                          />
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "center", color: stockDiff !== 0 ? (stockDiff > 0 ? "#10b981" : "#ef4444") : "#64748b", fontWeight: 600 }}>
                          {stockDiff > 0 ? `+${stockDiff}` : stockDiff}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "center", color: "#64748b" }}>{unit}</td>
                        <td style={{ padding: "12px 16px", textAlign: "center", fontWeight: 600, color: "#0f172a" }}>
                          {formatMoney(stockValue)}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <input
                            type="text"
                            placeholder="Add remark"
                            value={remark}
                            onChange={(e) => handleEditChange(p.id, "remark", e.target.value)}
                            style={{
                              width: "100%",
                              minWidth: 100,
                              padding: "6px 10px",
                              border: "1px solid #cbd5e1",
                              borderRadius: 6,
                              outline: "none"
                            }}
                          />
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "center" }}>
                          <button
                            onClick={() => handleSaveIndividualRecon(p)}
                            style={{
                              padding: 6,
                              background: "#e0f2fe",
                              color: "#0369a1",
                              border: "none",
                              borderRadius: 6,
                              cursor: "pointer",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              transition: "all 0.2s"
                            }}
                            title="Save individual adjustment"
                          >
                            <Save size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredReconProducts.length === 0 && (
                    <tr>
                      <td colSpan="12" style={{ padding: 32, textAlign: "center", color: "#94a3b8" }}>
                        No products found matching the criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Actions Bar */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 12 }}>
              <button
                onClick={handleClearAllRecon}
                style={{
                  padding: "10px 24px",
                  borderRadius: 8,
                  background: "white",
                  border: "1px solid #cbd5e1",
                  color: "#475569",
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  transition: "all 0.2s"
                }}
              >
                Clear All
              </button>
              <button
                onClick={() => handleUpdateAllRecon(filteredReconProducts)}
                style={{
                  padding: "10px 24px",
                  borderRadius: 8,
                  background: "var(--button-bg-solid, #3b82f6)",
                  border: "none",
                  color: "white",
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  transition: "background 0.2s"
                }}
              >
                Update All
              </button>
            </div>
          </div>
        )}

        {/* Vendor Management Tab */}
        {activeTab === "Vendor Management" && (
          <VendorManagement branches={branches} formatMoney={formatMoney} />
        )}

      </div>

      {/* MODALS - SLIDE PANELS */}
      <style>{`
        .slide-panel-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(15, 23, 42, 0.4); z-index: 1200; backdrop-filter: blur(2px); }
        .slide-panel { position: fixed; top: 0; right: 0; bottom: 0; width: 450px; background: #fff; z-index: 1201; display: flex; flex-direction: column; box-shadow: none; transform: translateX(100%); animation: slideIn 0.3s forwards; }
        @keyframes slideIn { to { transform: translateX(0); } }
        .sp-header { display: flex; align-items: center; gap: 16px; padding: 20px 24px; background: white; border-bottom: 1px solid #e2e8f0; }
        .sp-header h3 { margin: 0; font-size: 1.2rem; color: #0f172a; font-weight: 700; }
        .sp-close { background: #f1f5f9; border: none; border-radius: 50%; padding: 8px; cursor: pointer; color: #475569; display: flex; align-items: center; justify-content: center; transition: all 0.2s; }
        .sp-close:hover { background: #e2e8f0; color: #0f172a; }
        .sp-body { flex-grow: 1; overflow-y: auto; padding: 24px; display: flex; flex-direction: column; gap: 20px; background: #f8fafc; }
        .sp-group { display: flex; flex-direction: column; gap: 6px; }
        .sp-label { font-size: 0.85rem; font-weight: 600; color: #475569; }
        .sp-input { width: 100%; padding: 12px 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.95rem; box-sizing: border-box; background: white; transition: all 0.2s; }
        .sp-input:focus { border-color: #3b82f6; outline: none; box-shadow: none; }
        .sp-btn { padding: 14px; background: #3b82f6; color: white; border: none; border-radius: 8px; font-size: 1rem; font-weight: 600; cursor: pointer; width: 100%; transition: all 0.2s; margin-top: 10px; }
        .sp-btn:hover { background: #2563eb; }
      `}</style>

      {isProductModalOpen && (
        <div className="slide-panel-overlay" onClick={() => setIsProductModalOpen(false)}>
          <div className="slide-panel" onClick={e => e.stopPropagation()}>
            <div className="sp-header">
              <button className="sp-close" onClick={() => setIsProductModalOpen(false)}><ArrowLeft size={18} /></button>
              <h3>Create Product</h3>
            </div>
            <form onSubmit={handleProductSubmit} style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
              <div className="sp-body">
                {status.error && <div style={{ color: '#ef4444', padding: 12, background: '#fef2f2', borderRadius: 8, fontSize: '0.9rem' }}>{status.error}</div>}
                <div className="sp-group">
                  <label className="sp-label">Product Name</label>
                  <input className="sp-input" required value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} placeholder="E.g., L'Oreal Shampoo" />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Type</label>
                  <CustomDropdown className="sp-input" value={productForm.productType} onChange={e => setProductForm({ ...productForm, productType: e.target.value })}>
                    <option value="RETAIL">Retail</option>
                    <option value="CONSUMABLE">Consumable</option>
                  </CustomDropdown>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div className="sp-group">
                    <label className="sp-label">Cost Price ({formatMoney(1).replace(/[\d.,]/g, '').trim()})</label>
                    <input type="number" className="sp-input" required value={productForm.costPrice} onChange={e => setProductForm({ ...productForm, costPrice: e.target.value })} />
                  </div>
                  <div className="sp-group">
                    <label className="sp-label">Selling Price ({formatMoney(1).replace(/[\d.,]/g, '').trim()})</label>
                    <input type="number" className="sp-input" required value={productForm.sellingPrice} onChange={e => setProductForm({ ...productForm, sellingPrice: e.target.value })} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div className="sp-group">
                    <label className="sp-label">Discount Type</label>
                    <CustomDropdown className="sp-input" value={productForm.discountType} onChange={e => setProductForm({ ...productForm, discountType: e.target.value })}>
                      <option value="NONE">No Discount</option>
                      <option value="FLAT">Flat (Fixed Amount)</option>
                      <option value="PERCENTAGE">Percentage (%)</option>
                    </CustomDropdown>
                  </div>
                  <div className="sp-group">
                    <label className="sp-label">Discount Value {productForm.discountType === "PERCENTAGE" ? "(%)" : productForm.discountType === "FLAT" ? `(${formatMoney(1).replace(/[\d.,]/g, '').trim()})` : ""}</label>
                    <input type="number" className="sp-input" min="0" disabled={productForm.discountType === "NONE"} value={productForm.discountValue} onChange={e => setProductForm({ ...productForm, discountValue: e.target.value })} placeholder={productForm.discountType === "NONE" ? "N/A" : "Enter discount value"} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div className="sp-group">
                    <label className="sp-label">Current Stock</label>
                    <input type="number" className="sp-input" required value={productForm.currentStock} onChange={e => setProductForm({ ...productForm, currentStock: e.target.value })} />
                  </div>
                  <div className="sp-group">
                    <label className="sp-label">Min Stock</label>
                    <input type="number" className="sp-input" required value={productForm.minStock} onChange={e => setProductForm({ ...productForm, minStock: e.target.value })} />
                  </div>
                </div>
                <div className="sp-group">
                  <label className="sp-label">Category</label>
                  <CustomDropdown className="sp-input" value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value })}>
                    <option value="">No Category</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </CustomDropdown>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div className="sp-group">
                    <label className="sp-label">Unit</label>
                    <CustomDropdown className="sp-input" value={productForm.unit} onChange={e => setProductForm({ ...productForm, unit: e.target.value })}>
                      <option value="">None</option>
                      {["pcs", "ml", "gm", "kg", "ltr", "box", "pack", "tube", "bottle", "jar", "sachet", "strip"].map(u => <option key={u} value={u}>{u}</option>)}
                    </CustomDropdown>
                  </div>
                  <div className="sp-group">
                    <label className="sp-label">Unit Conversion</label>
                    <input type="number" className="sp-input" value={productForm.unitConversion} onChange={e => setProductForm({ ...productForm, unitConversion: e.target.value })} placeholder="e.g. 12 (1 box = 12 pcs)" min="0" />
                  </div>
                </div>
                <div className="sp-group">
                  <label className="sp-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <input type="checkbox" checked={productForm.favourite} onChange={e => setProductForm({ ...productForm, favourite: e.target.checked })} style={{ width: 18, height: 18, accentColor: "#ec4899" }} />
                    Mark as Favourite
                  </label>
                </div>
                <div className="sp-group">
                  <label className="sp-label">Product Image</label>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                    {productForm.imageUrl && <img src={productForm.imageUrl} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: "cover", border: "1px solid #e2e8f0" }} />}
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: "#f1f5f9", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 13, fontWeight: 600, color: "#475569", cursor: "pointer" }}>
                      Choose Image
                      <input type="file" accept="image/*" hidden onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        if (file.size > 2 * 1024 * 1024) { setStatus({ error: "Image exceeds 2MB limit.", success: "" }); return; }
                        const reader = new FileReader();
                        reader.onload = (ev) => {
                          const img = new Image();
                          img.onload = () => {
                            if (img.width < 500 || img.height < 500) { setStatus({ error: `Image must be at least 500x500 pixels (current: ${img.width}x${img.height}).`, success: "" }); return; }
                            setProductForm(prev => ({ ...prev, imageUrl: ev.target.result }));
                          };
                          img.src = ev.target.result;
                        };
                        reader.readAsDataURL(file);
                      }} />
                    </label>
                    {productForm.imageUrl && <button type="button" onClick={() => setProductForm(prev => ({ ...prev, imageUrl: "" }))} style={{ padding: "6px 10px", background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Remove</button>}
                  </div>
                </div>
              </div>
              <div style={{ padding: 24, borderTop: "1px solid #e2e8f0", background: "white" }}>
                <button type="submit" className="sp-btn">Save Product</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isCategoryModalOpen && (
        <div className="slide-panel-overlay" onClick={() => setIsCategoryModalOpen(false)}>
          <div className="slide-panel" onClick={e => e.stopPropagation()}>
            <div className="sp-header">
              <button className="sp-close" onClick={() => setIsCategoryModalOpen(false)}><ArrowLeft size={18} /></button>
              <h3>Create Category</h3>
            </div>
            <form onSubmit={handleCategorySubmit} style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
              <div className="sp-body">
                {status.error && <div style={{ color: '#ef4444', padding: 12, background: '#fef2f2', borderRadius: 8, fontSize: '0.9rem' }}>{status.error}</div>}
                <div className="sp-group">
                  <label className="sp-label">Category Name</label>
                  <input className="sp-input" required value={categoryForm.name} onChange={e => setCategoryForm({ ...categoryForm, name: e.target.value })} placeholder="E.g., Hair Care" />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Description</label>
                  <textarea className="sp-input" rows="4" value={categoryForm.description} onChange={e => setCategoryForm({ ...categoryForm, description: e.target.value })} placeholder="Short description" />
                </div>
              </div>
              <div style={{ padding: 24, borderTop: "1px solid #e2e8f0", background: "white" }}>
                <button type="submit" className="sp-btn">Save Category</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isMovementModalOpen && (
        <div className="slide-panel-overlay" onClick={() => setIsMovementModalOpen(false)}>
          <div className="slide-panel" onClick={e => e.stopPropagation()}>
            <div className="sp-header">
              <button className="sp-close" onClick={() => setIsMovementModalOpen(false)}><ArrowLeft size={18} /></button>
              <h3>Record Stock Movement</h3>
            </div>
            <form onSubmit={handleMovementSubmit} style={{ display: 'flex', flexDirection: 'column', flexGrow: 1, overflow: 'hidden' }}>
              <div className="sp-body">
                {status.error && <div style={{ color: '#ef4444', padding: 12, background: '#fef2f2', borderRadius: 8, fontSize: '0.9rem' }}>{status.error}</div>}
                <div className="sp-group">
                  <label className="sp-label">Product</label>
                  <CustomDropdown className="sp-input" required value={movementForm.productId} onChange={e => setMovementForm({ ...movementForm, productId: e.target.value })}>
                    <option value="">Select product...</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </CustomDropdown>
                </div>
                <div className="sp-group">
                  <label className="sp-label">Movement Type</label>
                  <CustomDropdown className="sp-input" value={movementForm.movementType} onChange={e => setMovementForm({ ...movementForm, movementType: e.target.value })}>
                    <option value="STOCK_IN">Stock In</option>
                    <option value="STOCK_OUT">Stock Out</option>
                    <option value="ADJUSTMENT">Adjustment</option>
                  </CustomDropdown>
                </div>
                <div className="sp-group">
                  <label className="sp-label">Quantity</label>
                  <input type="number" className="sp-input" required value={movementForm.quantity} onChange={e => setMovementForm({ ...movementForm, quantity: e.target.value })} />
                </div>
              </div>
              <div style={{ padding: 24, borderTop: "1px solid #e2e8f0", background: "white" }}>
                <button type="submit" className="sp-btn">Save Movement</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isVendorModalOpen && (
        <div className="slide-panel-overlay" onClick={() => setIsVendorModalOpen(false)}>
          <div className="slide-panel" onClick={e => e.stopPropagation()}>
            <div className="sp-header">
              <button className="sp-close" onClick={() => setIsVendorModalOpen(false)}><ArrowLeft size={18} /></button>
              <h3>Create Vendor</h3>
            </div>
            <form onSubmit={handleVendorSubmit} style={{ display: "flex", flexDirection: "column", flexGrow: 1, overflow: "hidden" }}>
              <div className="sp-body">
                {status.error && <div style={{ color: "#ef4444", padding: 12, background: "#fef2f2", borderRadius: 8, fontSize: "0.9rem" }}>{status.error}</div>}
                <div className="sp-group">
                  <label className="sp-label">Vendor Name</label>
                  <input className="sp-input" required value={vendorForm.name} onChange={e => setVendorForm({ ...vendorForm, name: e.target.value })} placeholder="Enter vendor name" />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Branch</label>
                  <CustomDropdown className="sp-input" value={vendorForm.branchId} onChange={e => setVendorForm({ ...vendorForm, branchId: e.target.value })}>
                    <option value="">Salon wide</option>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </CustomDropdown>
                </div>
                <div className="sp-group">
                  <label className="sp-label">Phone</label>
                  <IndianPhoneInput value={vendorForm.phone} onChange={(phone) => setVendorForm(prev => ({ ...prev, phone }))} />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Email</label>
                  <input className="sp-input" value={vendorForm.email} onChange={e => setVendorForm({ ...vendorForm, email: e.target.value })} placeholder="vendor@example.com" />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Address</label>
                  <textarea className="sp-input" rows="3" value={vendorForm.address} onChange={e => setVendorForm({ ...vendorForm, address: e.target.value })} placeholder="Vendor address" />
                </div>
                <div className="sp-group">
                  <label className="sp-label">Notes</label>
                  <textarea className="sp-input" rows="3" value={vendorForm.notes} onChange={e => setVendorForm({ ...vendorForm, notes: e.target.value })} placeholder="Internal notes" />
                </div>
              </div>
              <div style={{ padding: 24, borderTop: "1px solid #e2e8f0", background: "white" }}>
                <button type="submit" className="sp-btn">Save Vendor</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isPurchaseOrderModalOpen && (
        <div className="slide-panel-overlay" onClick={closePurchaseOrderModal}>
          <div className="slide-panel po-slide-panel" onClick={e => e.stopPropagation()} style={{ width: 560 }}>
            <div className="sp-header">
              <button className="sp-close" onClick={closePurchaseOrderModal}><ArrowLeft size={18} /></button>
              <h3>Create Purchase Order</h3>
            </div>
            <form onSubmit={handlePurchaseOrderSubmit} style={{ display: "flex", flexDirection: "column", flexGrow: 1, overflow: "hidden" }}>
              <div className="sp-body">
                {status.error && <div style={{ color: "#ef4444", padding: 12, background: "#fef2f2", borderRadius: 8, fontSize: "0.9rem" }}>{status.error}</div>}
                <div className="po-form-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  <div className="sp-group">
                    <label className="sp-label">Branch</label>
                    <CustomDropdown className="sp-input" required value={purchaseOrderForm.branchId} onChange={e => setPurchaseOrderForm({ ...purchaseOrderForm, branchId: e.target.value })}>
                      <option value="">Select branch</option>
                      {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                    </CustomDropdown>
                  </div>
                  <div className="sp-group">
                    <label className="sp-label">Vendor</label>
                    <CustomDropdown className="sp-input" required value={purchaseOrderForm.vendorId} onChange={e => setPurchaseOrderForm({ ...purchaseOrderForm, vendorId: e.target.value })}>
                      <option value="">Select vendor</option>
                      {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
                    </CustomDropdown>
                  </div>
                </div>

                <div className="sp-group">
                  <label className="sp-label">Notes</label>
                  <textarea className="sp-input" rows="3" value={purchaseOrderForm.notes} onChange={e => setPurchaseOrderForm({ ...purchaseOrderForm, notes: e.target.value })} placeholder="PO notes" />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: -24, background: "#f8fafc", zIndex: 10, padding: "12px 24px", margin: "0 -24px", borderBottom: "1px solid #e2e8f0", boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)" }}>
                  <div className="sp-label" style={{ fontSize: "1rem", margin: 0 }}>Items</div>
                  <button type="button" onClick={addPoItemRow} style={{ border: "none", background: "transparent", color: "#2563eb", fontWeight: 700, cursor: "pointer", padding: 0 }}>
                    + Add item
                  </button>
                </div>

                {purchaseOrderForm.items.map((item, index) => {
                  const selectedProduct = products.find((product) => product.id === item.productId);
                  return (
                    <div className="po-item-row" key={`${item.productId || "item"}-${index}`} style={{ background: "white", border: "1px solid #e2e8f0", borderRadius: 12, padding: 16, gridTemplateColumns: "2fr 1fr 1fr auto", gap: 12, alignItems: "end" }}>
                      <div className="sp-group">
                        <label className="sp-label">Product</label>
                        <CustomDropdown
                          className="sp-input"
                          required
                          value={item.productId}
                          onChange={(e) => {
                            const nextProduct = products.find((product) => product.id === e.target.value);
                            updatePoItem(index, "productId", e.target.value);
                            updatePoItem(index, "unitCost", Number(nextProduct?.costPrice || 0));
                          }}
                        >
                          <option value="">Select product</option>
                          {products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
                        </CustomDropdown>
                      </div>
                      <div className="sp-group">
                        <label className="sp-label">Qty</label>
                        <input type="number" min="1" className="sp-input" required value={item.quantityOrdered} onChange={e => updatePoItem(index, "quantityOrdered", Number(e.target.value))} />
                      </div>
                      <div className="sp-group">
                        <label className="sp-label">Unit Cost</label>
                        <input type="number" min="0" step="0.01" className="sp-input" required value={item.unitCost} onChange={e => updatePoItem(index, "unitCost", Number(e.target.value))} />
                      </div>
                      <button type="button" onClick={() => removePoItemRow(index)} style={{ border: "none", background: "#fee2e2", color: "#b91c1c", borderRadius: 10, width: 42, height: 42, cursor: "pointer", marginTop: "10px" }} title="Remove item">
                        <Trash2 size={16} />
                      </button>
                      <div style={{ gridColumn: "1 / -1", fontSize: "0.85rem", color: "#64748b" }}>
                        Current cost: {formatMoney(selectedProduct?.costPrice || 0)} | Current stock: {selectedProduct?.currentStock || 0}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ padding: 24, borderTop: "1px solid #e2e8f0", background: "white" }}>
                <button type="submit" className="sp-btn">Create Purchase Order</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}




