// Sends one test email through the Brevo HTTP API, from SMTP_FROM to itself.
// Usage: node scripts/test-brevo-api.js   (reads BREVO_API_KEY and SMTP_FROM from .env.local)
// Prints only the HTTP status and Brevo's error code: never the key or any address.
require('dotenv').config({ path: '.env.local' });

async function main() {
  const apiKey = process.env.BREVO_API_KEY;
  const sender = process.env.SMTP_FROM;
  if (!apiKey || !sender) {
    console.error('Set BREVO_API_KEY and SMTP_FROM in .env.local first.');
    process.exit(1);
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { accept: 'application/json', 'api-key': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: { name: 'BuddyLift', email: sender },
      to: [{ email: sender }],
      subject: 'BuddyLift: Brevo test',
      htmlContent: '<p>Brevo is working.</p>',
    }),
  });
  const data = await res.json().catch(() => ({}));
  console.log(res.ok ? `Sent (HTTP ${res.status}).` : `Failed (HTTP ${res.status}): ${data.code || 'unknown error'}`);
  process.exitCode = res.ok ? 0 : 1;
}

main().catch((err) => {
  console.error('Request failed:', err.message);
  process.exit(1);
});
