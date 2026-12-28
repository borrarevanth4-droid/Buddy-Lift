/**
 * Resume storage.
 *
 * Cloudinary (when CLOUDINARY_CLOUD_NAME is set): files are uploaded as private "raw" assets with no
 * public URL, and read back through a 60-second signed download URL on the server. The API then
 * streams the bytes to the applicant or referrer after checking access. (Previously resumes were
 * public Cloudinary links, and local uploads were written into /public.)
 *
 * Without Cloudinary, outside production: files go to .uploads/ in the project, which isn't served.
 */
import { mkdir, readFile, writeFile } from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { v2 as cloudinary } from 'cloudinary';

function cloudinaryConfigured() {
  const name = process.env.CLOUDINARY_CLOUD_NAME;
  return !!(name && name !== 'your_cloud_name' && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

function configureCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const LOCAL_ROOT = path.join(process.cwd(), '.uploads');

function localPath(key) {
  const file = path.resolve(LOCAL_ROOT, key);
  if (!file.startsWith(LOCAL_ROOT + path.sep)) throw new Error('Invalid storage key');
  return file;
}

/** Storage keys never contain user input, so file names can't be used for path tricks. */
export function resumeKey(kind) {
  return `buddylift/resumes/${kind}/${randomUUID()}.pdf`;
}

export async function putFile(key, bytes) {
  if (cloudinaryConfigured()) {
    configureCloudinary();
    await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { resource_type: 'raw', type: 'private', public_id: key, overwrite: false },
        (error) => (error ? reject(new Error(`Cloudinary upload failed: ${error.message}`)) : resolve()),
      );
      stream.end(Buffer.from(bytes));
    });
    return;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Resume storage is not configured: set the CLOUDINARY_* variables.');
  }
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, bytes, { flag: 'wx' });
}

/** File bytes, or null if it doesn't exist. */
export async function getFile(key) {
  if (cloudinaryConfigured()) {
    configureCloudinary();
    const url = cloudinary.utils.private_download_url(key, '', {
      resource_type: 'raw',
      type: 'private',
      expires_at: Math.floor(Date.now() / 1000) + 60,
    });
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Cloudinary download failed: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  try {
    return new Uint8Array(await readFile(localPath(key)));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/**
 * Resumes stored before this change are public URLs in resumeFileUrl. Read them server-side so they
 * keep working, but only from Cloudinary (or the old /public/uploads folder in development), never
 * an arbitrary URL.
 */
export async function getLegacyResume(url) {
  if (!url || typeof url !== 'string') return null;
  // Only this app's own Cloudinary account, and no redirects elsewhere.
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (cloud && url.startsWith(`https://res.cloudinary.com/${cloud}/`)) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000), redirect: 'error' });
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  }
  const match = /\/uploads\/([A-Za-z0-9_.-]+\.pdf)$/.exec(url);
  if (match && process.env.NODE_ENV !== 'production') {
    try {
      return new Uint8Array(await readFile(path.join(process.cwd(), 'public', 'uploads', match[1])));
    } catch {
      return null;
    }
  }
  return null;
}
