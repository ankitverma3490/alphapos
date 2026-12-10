import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { defaultOwnerPermissions } from "../../src/lib/permissions.js";

const prisma = new PrismaClient();

async function main() {
  const ownerEmail = "junior@alpha.com";
  const ownerPassword = "junior@321";

  console.log("Cleaning up existing database records...");

  const deleteTable = async (table) => {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${table}" CASCADE;`);
    } catch {
      try {
        await prisma[table].deleteMany({});
      } catch {
        // Table might not exist or be empty
      }
    }
  };

  const tables = [
    "CustomerTimeline",
    "CustomerMembership",
    "CustomerPackage",
    "PackageService",
    "MembershipPlanService",
    "InvoiceItem",
    "Payment",
    "Invoice",
    "AppointmentServiceStaff",
    "AppointmentService",
    "Appointment",
    "StockMovement",
    "Product",
    "ProductCategory",
    "Service",
    "ServiceCategory",
    "StaffSchedule",
    "UserSalon",
    "Branch",
    "CustomRole",
    "Subscription",
    "CatalogSetting",
    "EcommerceSetting",
    "SalonSetting",
    "Customer",
    "User",
    "Salon",
    "Plan"
  ];

  for (const table of tables) {
    await deleteTable(table);
  }

  console.log("Seeding plans...");

  const starterPlan = await prisma.plan.create({
    data: {
      name: "Starter",
      monthlyPrice: 49,
      yearlyPrice: 490,
      trialDays: 7,
      branchLimit: 9999,
      userLimit: 10,
      customerLimit: 1000,
      invoiceLimit: 5000,
      storageLimit: 10,
      featureFlags: {
        pos: true,
        crm: true,
        reports: true,
        inventory: true,
        publicCatalog: true,
        digitalCatalog: true,
        customerPortal: true,
        ecommerce: true,
        onlineOrders: true,
        campaigns: true,
        messageTemplates: true,
        catalogAnalytics: true,
        attendance: true,
        expenses: true,
        enquiries: true
      }
    }
  });

  const growthPlan = await prisma.plan.create({
    data: {
      name: "Growth",
      monthlyPrice: 99,
      yearlyPrice: 990,
      trialDays: 7,
      branchLimit: 9999,
      userLimit: 50,
      customerLimit: 10000,
      invoiceLimit: 50000,
      storageLimit: 50,
      featureFlags: {
        pos: true,
        crm: true,
        reports: true,
        inventory: true,
        publicCatalog: true,
        whatsapp: true,
        digitalCatalog: true,
        customerPortal: true,
        ecommerce: true,
        onlineOrders: true,
        campaigns: true,
        messageTemplates: true,
        catalogAnalytics: true,
        attendance: true,
        expenses: true,
        enquiries: true
      }
    }
  });

  console.log("Seeding owner/admin user...");

  const ownerUser = await prisma.user.create({
    data: {
      email: ownerEmail,
      name: "Junior",
      systemRole: "SUPER_ADMIN",
      passwordHash: await bcrypt.hash(ownerPassword, 10),
      isActive: true
    }
  });

  console.log("Seeding Alpha Group Cafe...");

  const cafe = await prisma.salon.create({
    data: {
      name: "Alpha Group Cafe",
      slug: "alpha-cafe",
      businessType: "Cafe",
      email: ownerEmail,
      phone: "+6857700000",
      city: "Apia",
      country: "Samoa",
      currency: "NZD",
      taxRate: 15,
      trialStartsAt: new Date(),
      trialEndsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      status: "ACTIVE",
      featureFlags: {
        pos: true,
        inventory: true,
        reports: true,
        publicCatalog: true,
        digitalCatalog: true,
        customerPortal: true,
        ecommerce: true,
        onlineOrders: true,
        campaigns: true,
        messageTemplates: true,
        catalogAnalytics: true,
        attendance: true,
        expenses: true,
        enquiries: true
      }
    }
  });

  console.log("Seeding default branch (Apia, Samoa)...");

  const mainBranch = await prisma.branch.create({
    data: {
      salonId: cafe.id,
      name: "Main Branch",
      address: "Apia, Samoa",
      phone: "+6857700000",
      isActive: true
    }
  });

  console.log("Connecting owner to Alpha Group Cafe...");

  await prisma.userSalon.create({
    data: {
      userId: ownerUser.id,
      salonId: cafe.id,
      branchId: mainBranch.id,
      salonRole: "SALON_OWNER",
      permissions: defaultOwnerPermissions
    }
  });

  await prisma.subscription.create({
    data: {
      salonId: cafe.id,
      planId: growthPlan.id,
      status: "ACTIVE",
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    }
  });

  await prisma.salonSetting.create({
    data: {
      salonId: cafe.id,
      branchId: null,
      taxLabel: "VAGST",
      advancedSettings: {
        genericSettings: {
          salonName: "Alpha Group Cafe",
          currency: "NZD",
          defaultCurrency: "NZD",
          timezone: "Pacific/Apia",
          country: "Samoa",
          city: "Apia"
        }
      }
    }
  });

  console.log({
    seeded: true,
    owner: ownerUser.email,
    cafe: cafe.name,
    branch: mainBranch.name,
    currency: cafe.currency,
    plans: [starterPlan.name, growthPlan.name]
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
