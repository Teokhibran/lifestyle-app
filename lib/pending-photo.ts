// Photos picked from the + sheet (camera, receipt, workout screenshots), handed to the Log on the next screen.
// Lives in memory only: client-side navigation keeps it, a reload drops it (the user just picks again).
export type PendingPhoto = { files: File[]; note: string };

let pending: PendingPhoto | null = null;

export function setPendingPhoto(p: PendingPhoto): void {
  pending = p;
}
export function peekPendingPhoto(): PendingPhoto | null {
  return pending;
}
export function clearPendingPhoto(): void {
  pending = null;
}
