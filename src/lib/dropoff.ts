import type { Status } from '@/lib/access-admin-format';
import type { DropoffStatus } from '@/types/dropoff';

/**
 * The file types the server takes by default (DROPOFF_ALLOWED_EXTENSIONS). The server is the
 * authority and may be set differently; this list only saves a member a wasted upload.
 */
export const DROPOFF_EXTENSIONS = [
  'svg',
  'dxf',
  'ai',
  'eps',
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'bmp',
  'gif',
  'tif',
  'tiff',
  'webp',
  'lbrn',
  'lbrn2',
  'lbart',
  'stl',
  '3mf',
  'step',
  'stp',
  'obj',
  'gcode',
  'nc',
  'txt',
  'csv',
] as const;

/** The server's default size limit (UPLOAD_MAX_FILE_SIZE_MB is 50). */
export const DROPOFF_MAX_BYTES = 50 * 1024 * 1024;

/** How often the lists check again while something is still being uploaded or waiting. */
export const DROPOFF_REFRESH_MS = 2000;

/** A size in plain words: "340 KB", "12.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** The part of a file name after its last dot, lower case; empty when there is none. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot > 0 && dot < fileName.length - 1 ? fileName.slice(dot + 1).toLowerCase() : '';
}

/** The types a laptop takes: its own list, or the default list when it has none. */
export function laptopExtensions(laptop?: { allowedExtensions?: string[] } | null): string[] {
  return laptop?.allowedExtensions?.length ? laptop.allowedExtensions : [...DROPOFF_EXTENSIONS];
}

/** What a laptop can't open, in one short sentence a phone can show. */
export function notOnLaptopMessage(
  laptop: { name: string; allowedExtensions?: string[] },
  extension: string,
): string {
  return `${laptop.name} can't open .${extension} files. It takes: ${laptopExtensions(laptop).join(', ')}.`;
}

/**
 * Why this file cannot be sent, in words for a member, or null when it looks fine. The file type
 * is checked against [laptop] when one is chosen; without one only the name and size are checked.
 */
export function dropoffFileProblem(
  file: { name: string; size: number },
  laptop?: { name: string; allowedExtensions?: string[] } | null,
): string | null {
  const extension = extensionOf(file.name);
  if (!extension) {
    return 'This file has no type at the end of its name (like .svg or .stl). Rename it and try again.';
  }
  if (laptop && !laptopExtensions(laptop).includes(extension)) {
    return notOnLaptopMessage(laptop, extension);
  }
  if (file.size < 1) return 'This file is empty.';
  if (file.size > DROPOFF_MAX_BYTES) {
    return `This file is ${formatSize(file.size)}. The most you can send is ${formatSize(DROPOFF_MAX_BYTES)}.`;
  }
  return null;
}

/**
 * The file types typed into the admin field ("SVG, .dxf; stl") as a clean list: lower case, no
 * dots, no repeats. Empty text gives an empty list.
 */
export function parseExtensions(text: string): string[] {
  const seen = new Set<string>();
  for (const token of text.split(/[\s,;]+/)) {
    const clean = token
      .trim()
      .toLowerCase()
      .replace(/^\*?\.+/, '');
    if (clean) seen.add(clean);
  }
  return [...seen];
}

/** Names the first thing wrong with a typed list of file types, or null when it reads fine. */
export function extensionsProblem(extensions: string[]): string | null {
  const bad = extensions.find((extension) => !/^[a-z0-9]+$/.test(extension));
  return bad
    ? `"${bad}" is not a file type. Use letters and numbers only, like svg, stl, 3mf.`
    : null;
}

/** "svg, dxf, ai +22 more": a list short enough for a phone card. */
export function compactExtensions(extensions: string[], max = 6): string {
  if (extensions.length <= max) return extensions.join(', ');
  return `${extensions.slice(0, max).join(', ')} +${extensions.length - max} more`;
}

export const DROPOFF_STATUS_LABELS: Record<DropoffStatus, string> = {
  UPLOADING: 'Uploading',
  WAITING: 'Waiting for the laptop',
  DELIVERED: 'On the desktop',
  FAILED: 'Did not arrive',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};

const DROPOFF_STATUS_TONES: Record<DropoffStatus, Status['tone']> = {
  UPLOADING: 'warn',
  WAITING: 'warn',
  DELIVERED: 'good',
  FAILED: 'bad',
  CANCELLED: 'neutral',
  EXPIRED: 'neutral',
};

/** The badge for a drop-off: the status in plain words, with a tone. */
export function dropoffStatus(status: DropoffStatus): Status {
  return {
    tone: DROPOFF_STATUS_TONES[status] ?? 'neutral',
    label: DROPOFF_STATUS_LABELS[status] ?? status,
  };
}

/** One more sentence under the status, when the status alone does not say enough. */
export function dropoffStatusNote(dropoff: {
  status: DropoffStatus;
  failureReason: string | null;
}): string | null {
  switch (dropoff.status) {
    case 'FAILED':
      return dropoff.failureReason || 'The laptop could not save the file.';
    case 'EXPIRED':
      return 'The laptop did not pick it up in time, so it was removed.';
    default:
      return null;
  }
}

/** Still in progress: it can be cancelled, and the lists keep checking for news. */
export function isDropoffActive(status: DropoffStatus): boolean {
  return status === 'UPLOADING' || status === 'WAITING';
}
