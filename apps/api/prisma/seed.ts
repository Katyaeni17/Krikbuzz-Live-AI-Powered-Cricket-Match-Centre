import dotenv from "dotenv";
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || "../../.env" });
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
async function seed() {
  await prisma.match.upsert({ where: { id: "demo" }, update: {}, create: { id: "demo", homeTeam: "India", awayTeam: "Australia", battingTeam: "India" } });
  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (email && password) await prisma.user.upsert({ where: { email: email.toLowerCase() }, update: {}, create: { email: email.toLowerCase(), name: "Demo Admin", role: "ADMIN", passwordHash: await bcrypt.hash(password, 12) } });
  else console.log("Demo admin not created; configure DEMO_ADMIN_EMAIL and DEMO_ADMIN_PASSWORD to seed it.");
}
seed().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
