/** Shapes of the file drop-off API (docs/specs/file-dropoff.md). Dates are ISO strings. */

export type DropoffId = number | string;

export type DropoffStatus =
  | 'UPLOADING'
  | 'WAITING'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface Dropoff {
  id: DropoffId;
  fileName: string;
  sizeBytes: number;
  status: DropoffStatus;
  failureReason: string | null;
  laptopId: DropoffId;
  laptopName: string;
  createdAt: string;
  deliveredAt: string | null;
}

/** A drop-off in the admin list: who sent it as well. */
export interface AdminDropoff extends Dropoff {
  ownerName: string;
  ownerStudentNumber: number;
}

/** A laptop a member can send to. `online` means a student is signed in on it right now. */
export interface DropoffLaptopChoice {
  id: DropoffId;
  name: string;
  online: boolean;
  /** The file types this laptop can open, lower case, no dot. */
  allowedExtensions: string[];
}

export interface DropoffLaptop {
  id: DropoffId;
  name: string;
  active: boolean;
  online: boolean;
  allowedExtensions: string[];
  lastSeenAt: string | null;
  createdAt: string;
}

export interface UpdateLaptopBody {
  name?: string;
  /** An empty list puts the laptop back on the default types. */
  allowedExtensions?: string[];
}

/** The token is in this response and nowhere else. */
export interface DropoffLaptopSecret {
  laptop: DropoffLaptop;
  token: string;
}

export interface CreateDropoffBody {
  fileName: string;
  sizeBytes: number;
  laptopId: DropoffId;
}

export interface CreateDropoffResult {
  dropoff: Dropoff;
  uploadUrl: string;
}
