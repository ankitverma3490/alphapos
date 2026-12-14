import { verifyAccessToken } from "../lib/tokens.js";
import { prisma } from "../lib/prisma.js";
import { defaultOwnerPermissions } from "../lib/permissions.js";

// Short-lived in-memory cache for resolved auth context to avoid 4-6 DB round-trips per API request
const AUTH_CACHE_TTL_MS = 30_000;
const authContextCache = new Map();

export const clearAuthContextCache = (userId = null) => {
  if (!userId) {
    authContextCache.clear();
    return;
  }
  for (const key of authContextCache.keys()) {
    if (key.startsWith(`${userId}:`)) authContextCache.delete(key);
  }
};

export const authMiddleware = async (req, res, next) => {
  try {
    const url = req.originalUrl || req.path || "";
    if (url.includes("/public") || (url.includes("/auth") && !url.includes("/auth/me")) || url.includes("/test-email") || url.includes("/uploads")) {
      return next();
    }
    let token = null;
    const header = req.headers.authorization;
    if (header && header.startsWith("Bearer ")) {
      token = header.slice(7);
    }
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const decoded = verifyAccessToken(token);

    const cacheKey = `${decoded.userId}:${decoded.salonId || ""}`;
    const cached = authContextCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      req.user = cached.user;
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        name: true,
        email: true,
        systemRole: true,
        isActive: true,
        memberships: {
          where: { isArchived: false },
          select: {
            id: true,
            salonId: true,
            salonRole: true,
            customRoleId: true,
            branchId: true,
            permissions: true
          }
        },
        customerProfile: {
          select: { id: true, salonId: true }
        }
      }
    });
    if (!user || !user.isActive) return res.status(401).json({ message: "Invalid user" });

    const membership = decoded.salonId
      ? user.memberships.find((m) => m.salonId === decoded.salonId)
      : (user.memberships[0] || null);

    const customerProfile = user.systemRole === "CUSTOMER"
      ? (decoded.salonId
          ? (user.customerProfile && user.customerProfile.salonId === decoded.salonId ? user.customerProfile : null)
          : user.customerProfile)
      : null;

    const resolvedSalonId = membership?.salonId || customerProfile?.salonId || null;

    // Fetch salon (status + name + featureFlags), subscription, and settings in a single parallel batch
    const [salon, subscription, salonSettings] = resolvedSalonId
      ? await Promise.all([
          prisma.salon.findUnique({
            where: { id: resolvedSalonId },
            select: { status: true, name: true, featureFlags: true }
          }),
          prisma.subscription.findFirst({
            where: { salonId: resolvedSalonId, status: { in: ["ACTIVE", "TRIAL"] } },
            include: { plan: true },
            orderBy: { endsAt: "desc" }
          }),
          prisma.salonSetting.findFirst({
            where: { salonId: resolvedSalonId, branchId: null },
            select: { advancedSettings: true }
          })
        ])
      : [null, null, null];

    if (resolvedSalonId && (!salon || salon.status === "SUSPENDED")) {
      return res.status(403).json({ message: "Salon access suspended" });
    }

    const mergedFeatureFlags = {
      ...(subscription?.plan?.featureFlags || {}),
      ...(salon?.featureFlags || {})
    };
    const accessControlSettings = (salonSettings?.advancedSettings && typeof salonSettings.advancedSettings === "object")
      ? (salonSettings.advancedSettings.accessControl || {})
      : {};
    const mergedPermissions = membership
      ? membership.salonRole === "SALON_OWNER"
        ? { ...defaultOwnerPermissions, ...(membership.permissions || {}) }
        : (membership.permissions || {})
      : null;

    const resolvedUser = {
      id: user.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      systemRole: user.systemRole,
      customerId: customerProfile?.id || null,
      membershipId: membership?.id || null,
      salonId: resolvedSalonId,
      salonName: salon?.name || null,
      salonRole: membership?.salonRole || null,
      customRoleId: membership?.customRoleId || null,
      branchId: membership?.branchId || null,
      permissions: mergedPermissions,
      featureFlags: mergedFeatureFlags,
      accessControlSettings,
      plan: subscription?.plan
        ? {
            id: subscription.plan.id,
            name: subscription.plan.name,
            branchLimit: subscription.plan.branchLimit,
            userLimit: subscription.plan.userLimit,
            customerLimit: subscription.plan.customerLimit,
            invoiceLimit: subscription.plan.invoiceLimit,
            storageLimit: subscription.plan.storageLimit,
            isCustom: subscription.plan.isCustom
          }
        : null
    };

    if (authContextCache.size > 500) authContextCache.clear();
    authContextCache.set(cacheKey, { user: resolvedUser, expiresAt: Date.now() + AUTH_CACHE_TTL_MS });

    req.user = resolvedUser;
    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired" });
    }
    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({ message: "Invalid token" });
    }
    console.error("Auth middleware error:", error);
    return res.status(500).json({ message: "Server error" });
  }
};
