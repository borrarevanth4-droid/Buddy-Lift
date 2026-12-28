// Creates or updates the admin account. Credentials come from the environment, never the code:
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long password' npm run seed:admin
// (Loads .env.local, then .env.) The previous seed_admin.js hardcoded the email and password.

require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

async function main() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !email.includes('@')) throw new Error('Set ADMIN_EMAIL.');
  if (password.length < 12) throw new Error('Set ADMIN_PASSWORD (at least 12 characters).');

  const prisma = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    await prisma.user.upsert({
      where: { email },
      update: { role: 'ADMIN', isVerified: true, isBlocked: false, deletedAt: null, passwordHash, emailVerifiedAt: now },
      create: { email, fullName: process.env.ADMIN_NAME || 'BuddyLift Admin', passwordHash, role: 'ADMIN', isVerified: true, emailVerifiedAt: now },
    });
    console.log(`Admin account ready: ${email}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
