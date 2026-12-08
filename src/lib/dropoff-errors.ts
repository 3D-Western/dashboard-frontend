import { ApiError } from '@/api/client/errors';
import { extensionOf, notOnLaptopMessage } from '@/lib/dropoff';
import { adminErrorMessage } from '@/lib/training-admin-errors';
import { VideoUploadError } from '@/lib/video-upload';

/** The server's code for a file type the chosen laptop cannot open. */
export const FILE_TYPE_NOT_ALLOWED = 'DROPOFF_FILE_TYPE_NOT_ALLOWED_ON_LAPTOP';

/** What a failed call was for, so the message can name the laptop and the file type. */
export interface DropoffErrorContext {
  fileName: string;
  laptop: { name: string; allowedExtensions?: string[] };
}

/** A plain sentence for why a drop-off call or upload failed. The server's own wording is used when it gives one. */
export function dropoffErrorMessage(
  error: unknown,
  fallback: string,
  context?: DropoffErrorContext,
): string {
  if (error instanceof VideoUploadError) return error.message;
  if (error instanceof ApiError && error.code === 'PAYLOAD_TOO_LARGE') {
    return 'That file is too large to send.';
  }
  if (error instanceof ApiError && error.code === FILE_TYPE_NOT_ALLOWED && context) {
    return notOnLaptopMessage(context.laptop, extensionOf(context.fileName));
  }
  return adminErrorMessage(error, fallback);
}
