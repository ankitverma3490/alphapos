import { PrismaClient } from "@prisma/client";
const globalForPrisma = global;
export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    transactionOptions: {
      maxWait: 10000,
      timeout: 30000
    }
  });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
