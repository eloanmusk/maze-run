/** 83456 -> "1:23.45" */
export function formatTime(ms: number): string {
  const totalCs = Math.max(0, Math.floor(ms / 10));
  const minutes = Math.floor(totalCs / 6000);
  const seconds = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/** 3_725_000 -> "1h 02m" or "02:05" style countdown text. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const formatPercent = (ratio: number): string => `${Math.round(ratio * 100)}%`;

export const formatDistance = (metres: number): string => `${Math.round(metres)} m`;
