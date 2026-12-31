export interface Patch { left: number; right: number; top: number; bottom: number }

/** How far to move something on the screen, so that it and what must stay in sight do not lie over each other: to the left or down, whichever is less, and nothing if they are clear already. */
export function clearOf(a: Patch, keep: Patch, room = 10): { x: number; y: number } {
  if (a.right <= keep.left - room || a.left >= keep.right + room || a.bottom <= keep.top - room || a.top >= keep.bottom + room) return { x: 0, y: 0 };
  const x = keep.left - room - a.right, y = keep.bottom + room - a.top;
  return -x <= y ? { x, y: 0 } : { x: 0, y };
}
