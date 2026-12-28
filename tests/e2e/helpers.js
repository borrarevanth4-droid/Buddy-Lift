import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5185';
const MAIL_DIR = path.resolve(process.cwd(), '.dev-mail');

// Each request gets its own client IP so per-IP rate limits only trigger where a test wants them.
let ipCounter = 0;
export function freshIp() {
  ipCounter++;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

export async function api(pathname, { method = 'GET', token, cookie, body, form, ip, headers: extra = {} } = {}) {
  const headers = { 'x-forwarded-for': ip || freshIp(), ...extra };
  if (token) headers.authorization = `Bearer ${token}`;
  if (cookie) headers.cookie = cookie;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(BASE_URL + pathname, { method, headers, body: payload, redirect: 'manual' });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: res.status, json, text, headers: res.headers };
}

/** Newest .dev-mail email to `to` written after `since` whose subject contains `subject`. */
export async function mailTo(to, subject, since) {
  for (let attempt = 0; attempt < 25; attempt++) {
    const files = (await readdir(MAIL_DIR).catch(() => []))
      .filter((f) => Number(f.split('-')[0]) >= since)
      .sort()
      .reverse();
    for (const file of files) {
      const html = await readFile(path.join(MAIL_DIR, file), 'utf8');
      const header = html.slice(0, html.indexOf('-->'));
      if (header.includes(`To: ${to} |`) && header.includes(subject)) return html;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

/** The 6-digit code in an OTP or reset email. */
export function otpFrom(html) {
  const match = html && /letter-spacing:\d+px[^>]*>\s*(\d{6})\s*</.exec(html);
  if (!match) throw new Error('No code found in email');
  return match[1];
}

/** The invitation code in an invitation email. */
export function inviteCodeFrom(html) {
  const match = html && /letter-spacing:6px;color:#4ade80;">([A-Z0-9_]+)<\/span>/.exec(html);
  if (!match) throw new Error('No invitation code found in email');
  return match[1];
}

/** A small valid one-page PDF containing `text`. */
export function pdfFile(text, name = 'resume.pdf') {
  const escaped = text.replace(/[\\()]/g, (c) => `\\${c}`);
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((obj, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new File([new TextEncoder().encode(pdf)], name, { type: 'application/pdf' });
}
