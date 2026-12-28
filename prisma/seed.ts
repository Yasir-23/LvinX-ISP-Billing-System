import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  OrganizationStatus,
  PrismaClient,
  Role,
  SubscriberStatus,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  // 1. Platform Super Admin (organizationId = null)
  const superAdminPasswordHash = await bcrypt.hash("SuperAdmin@123", 10);

  const superAdmin = await prisma.user.upsert({
    where: { email: "superadmin@lvinx.local" },
    update: {
      fullName: "Platform Super Admin",
      phone: "03000000000",
      passwordHash: superAdminPasswordHash,
      role: Role.SUPER_ADMIN,
      organizationId: null,
      isActive: true,
    },
    create: {
      fullName: "Platform Super Admin",
      email: "superadmin@lvinx.local",
      phone: "03000000000",
      passwordHash: superAdminPasswordHash,
      role: Role.SUPER_ADMIN,
      organizationId: null,
      isActive: true,
    },
  });

  // 2. Demo Organization
  const demoOrg = await prisma.organization.upsert({
    where: { slug: "demo-isp" },
    update: {
      name: "Demo ISP",
      status: OrganizationStatus.ACTIVE,
    },
    create: {
      name: "Demo ISP",
      slug: "demo-isp",
      status: OrganizationStatus.ACTIVE,
    },
  });

  // 3. Organization Company Settings
  const companySetting = await prisma.companySetting.upsert({
    where: { organizationId: demoOrg.id },
    update: {
      ispName: "Demo ISP",
      phone: "051-111-222-333",
      address: "Main Boulevard, Blue Area, Islamabad",
      currencySymbol: "PKR",
      receiptFooter:
        "Thank you for your payment! For support, call 051-111-222-333.",
    },
    create: {
      organizationId: demoOrg.id,
      ispName: "Demo ISP",
      phone: "051-111-222-333",
      address: "Main Boulevard, Blue Area, Islamabad",
      currencySymbol: "PKR",
      receiptFooter:
        "Thank you for your payment! For support, call 051-111-222-333.",
    },
  });

  // 4. Tenant Staff Users (Admin & Cashier) with bcryptjs cost >= 10
  const adminPasswordHash = await bcrypt.hash("Admin@123", 10);
  const cashierPasswordHash = await bcrypt.hash("Staff@123", 10);

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@isp.local" },
    update: {
      organizationId: demoOrg.id,
      fullName: "System Admin",
      phone: "03001111111",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      fullName: "System Admin",
      email: "admin@isp.local",
      phone: "03001111111",
      passwordHash: adminPasswordHash,
      role: Role.ADMIN,
      isActive: true,
    },
  });

  const cashierUser = await prisma.user.upsert({
    where: { email: "ejaz@isp.local" },
    update: {
      organizationId: demoOrg.id,
      fullName: "Ejaz",
      phone: "03002222222",
      passwordHash: cashierPasswordHash,
      role: Role.CASHIER,
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      fullName: "Ejaz",
      email: "ejaz@isp.local",
      phone: "03002222222",
      passwordHash: cashierPasswordHash,
      role: Role.CASHIER,
      isActive: true,
    },
  });

  // 5. Areas / Zones (3 records for demo-isp)
  const sectorG11 = await prisma.area.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "Sector G-11",
      },
    },
    update: {
      description: "Residential & commercial zone G-11",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "Sector G-11",
      description: "Residential & commercial zone G-11",
      isActive: true,
    },
  });

  const sectorF10 = await prisma.area.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "Sector F-10",
      },
    },
    update: {
      description: "Residential sector F-10",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "Sector F-10",
      description: "Residential sector F-10",
      isActive: true,
    },
  });

  const mainMarket = await prisma.area.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "Main Market",
      },
    },
    update: {
      description: "Commercial hub & plazas",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "Main Market",
      description: "Commercial hub & plazas",
      isActive: true,
    },
  });

  // 6. Internet Packages (3 records for demo-isp)
  const pkg10 = await prisma.package.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "10 Mbps Home",
      },
    },
    update: {
      speedLabel: "10 Mbps",
      monthlyPrice: "1500.00",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "10 Mbps Home",
      speedLabel: "10 Mbps",
      monthlyPrice: "1500.00",
      isActive: true,
    },
  });

  const pkg25 = await prisma.package.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "25 Mbps Fiber",
      },
    },
    update: {
      speedLabel: "25 Mbps",
      monthlyPrice: "3000.00",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "25 Mbps Fiber",
      speedLabel: "25 Mbps",
      monthlyPrice: "3000.00",
      isActive: true,
    },
  });

  const pkg50 = await prisma.package.upsert({
    where: {
      organizationId_name: {
        organizationId: demoOrg.id,
        name: "50 Mbps Pro",
      },
    },
    update: {
      speedLabel: "50 Mbps",
      monthlyPrice: "5000.00",
      isActive: true,
    },
    create: {
      organizationId: demoOrg.id,
      name: "50 Mbps Pro",
      speedLabel: "50 Mbps",
      monthlyPrice: "5000.00",
      isActive: true,
    },
  });

  // 7. Sample Subscribers (4 records for demo-isp)
  const subscribersData = [
    {
      organizationId: demoOrg.id,
      fullName: "Tariq Mahmood",
      phone: "03111001001",
      cnicOrNationalId: "61101-1234567-1",
      address: "House 12, Street 4, G-11/2",
      areaId: sectorG11.id,
      packageId: pkg10.id,
      customPrice: null,
      pppoeUsername: "tariq.g11",
      macAddress: "AA:BB:CC:11:22:01",
      onuSerial: "ZTEG100001",
      staticIp: "10.10.1.10",
      status: SubscriberStatus.ACTIVE,
      notes: "Primary fiber line",
    },
    {
      organizationId: demoOrg.id,
      fullName: "Ayesha Khan",
      phone: "03111001002",
      cnicOrNationalId: "61101-2345678-2",
      address: "House 45, Street 9, F-10/3",
      areaId: sectorF10.id,
      packageId: pkg25.id,
      customPrice: null,
      pppoeUsername: "ayesha.f10",
      macAddress: "AA:BB:CC:11:22:02",
      onuSerial: "ZTEG100002",
      staticIp: "10.10.2.15",
      status: SubscriberStatus.ACTIVE,
      notes: null,
    },
    {
      organizationId: demoOrg.id,
      fullName: "Bilal Raza",
      phone: "03111001003",
      cnicOrNationalId: "61101-3456789-3",
      address: "Shop 7, Al-Noor Plaza, Main Market",
      areaId: mainMarket.id,
      packageId: pkg50.id,
      customPrice: "4500.00",
      pppoeUsername: "bilal.mkt",
      macAddress: "AA:BB:CC:11:22:03",
      onuSerial: "HWTC200003",
      staticIp: "10.10.3.20",
      status: SubscriberStatus.ACTIVE,
      notes: "Corporate discount applied",
    },
    {
      organizationId: demoOrg.id,
      fullName: "Kamran Siddiqui",
      phone: "03111001004",
      cnicOrNationalId: null,
      address: "Flat 3B, Crescent Apartments, G-11",
      areaId: sectorG11.id,
      packageId: pkg10.id,
      customPrice: null,
      pppoeUsername: "kamran.g11",
      macAddress: "AA:BB:CC:11:22:04",
      onuSerial: "ZTEG100004",
      staticIp: null,
      status: SubscriberStatus.SUSPENDED,
      notes: "Pending previous month clearance",
    },
  ];

  for (const sub of subscribersData) {
    await prisma.subscriber.upsert({
      where: {
        organizationId_pppoeUsername: {
          organizationId: demoOrg.id,
          pppoeUsername: sub.pppoeUsername,
        },
      },
      update: sub,
      create: sub,
    });
  }

  console.log("Seed completed successfully:", {
    superAdmin: superAdmin.email,
    organization: { id: demoOrg.id, slug: demoOrg.slug },
    companySetting: companySetting.id,
    users: [superAdmin.email, adminUser.email, cashierUser.email],
    areasCount: 3,
    packagesCount: 3,
    subscribersCount: subscribersData.length,
  });
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
