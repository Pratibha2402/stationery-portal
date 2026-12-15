import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config';

/**
 * Upload handling (OWASP file-upload cheat sheet):
 *  - allow-list of extensions, size limits, count limit
 *  - content ("magic bytes") must match the extension; the browser-sent MIME type is ignored
 *  - the stored name is a random UUID; the original name is only kept as text for display
 *  - files live OUTSIDE the web root (UPLOAD_DIR) and are served only through authenticated routes
 */
export type Kind = 'image' | 'document';
export type CheckedFile = { originalName: string; ext: string; mime: string; size: number; buffer: Buffer };

const DOC_EXT: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', doc: 'application/msword', csv: 'text/csv',
};
const IMG_EXT: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

export const LIMITS = { docBytes: 5 * 1024 * 1024, imageBytes: 2 * 1024 * 1024, maxDocs: 5 };

const startsWith = (b: Buffer, sig: number[]) => sig.every((v, i) => b[i] === v);
function magicOk(ext: string, b: Buffer): boolean {
  switch (ext) {
    case 'pdf': return startsWith(b, [0x25, 0x50, 0x44, 0x46]);
    case 'png': return startsWith(b, [0x89, 0x50, 0x4e, 0x47]);
    case 'jpg': case 'jpeg': return startsWith(b, [0xff, 0xd8, 0xff]);
    case 'webp': return startsWith(b, [0x52, 0x49, 0x46, 0x46]) && b.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'xlsx': case 'docx': return startsWith(b, [0x50, 0x4b, 0x03, 0x04]);                       // zip container
    case 'xls': case 'doc': return startsWith(b, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]); // OLE2
    case 'csv': return !b.includes(0);                                                               // plain text, no NUL bytes
    default: return false;
  }
}

/** Display name only: no path parts, no control characters, bounded length. */
export function safeDisplayName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  return base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim().slice(0, 150) || 'file';
}

/** Returns an error message, or the validated file. */
export async function checkUpload(file: File, kind: Kind): Promise<CheckedFile | string> {
  const allowed = kind === 'image' ? IMG_EXT : DOC_EXT;
  const limit = kind === 'image' ? LIMITS.imageBytes : LIMITS.docBytes;
  const originalName = safeDisplayName(file.name);
  const ext = (originalName.split('.').pop() ?? '').toLowerCase();
  if (!allowed[ext]) return `"${originalName}": file type not allowed. Allowed: ${Object.keys(allowed).join(', ')}.`;
  if (file.size === 0) return `"${originalName}" is empty.`;
  if (file.size > limit) return `"${originalName}" is larger than ${limit / 1024 / 1024} MB.`;
  const buffer = Buffer.from(await file.arrayBuffer());
  if (!magicOk(ext, buffer)) return `"${originalName}" does not look like a real .${ext} file.`;
  return { originalName, ext, mime: allowed[ext]!, size: buffer.length, buffer };
}

const STORED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/;
const dirOf = (kind: Kind) => path.join(config.uploadDir(), kind === 'image' ? 'images' : 'docs');

/** Writes the file and returns the random stored name. */
export async function saveUpload(f: CheckedFile, kind: Kind): Promise<string> {
  const dir = dirOf(kind);
  await mkdir(dir, { recursive: true });
  const stored = `${randomUUID()}.${f.ext}`;
  await writeFile(path.join(dir, stored), f.buffer, { flag: 'wx', mode: 0o640 });
  return stored;
}

export async function removeUploads(names: { name: string; kind: Kind }[]) {
  await Promise.all(names.map(({ name, kind }) => (STORED.test(name) ? unlink(path.join(dirOf(kind), name)).catch(() => {}) : undefined)));
}

/** Reads a stored file. Rejects any name that is not exactly what saveUpload produces (blocks path traversal). */
export async function readUpload(stored: string, kind: Kind): Promise<Buffer | null> {
  if (!STORED.test(stored)) return null;
  try { return await readFile(path.join(dirOf(kind), stored)); } catch { return null; }
}

export const mimeForStored = (stored: string, kind: Kind) =>
  (kind === 'image' ? IMG_EXT : DOC_EXT)[stored.split('.').pop() ?? ''] ?? 'application/octet-stream';
