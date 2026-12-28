// Runs a command with .env.local (then .env) loaded, the way Next.js loads them for the app.
// The Prisma CLI only reads .env, so `npm run db:deploy` goes through this.
// Usage: node scripts/with-env.js prisma migrate deploy

require('dotenv').config({ path: '.env.local' });
require('dotenv').config();
const { spawnSync } = require('child_process');

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error('Usage: node scripts/with-env.js <command> [args...]');
  process.exit(1);
}
const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(result.status ?? 1);
