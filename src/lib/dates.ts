// Date formatting shared by every layout, e.g. "August 1, 2026".
// timeZone UTC so a date written as 2026-08-01 never shows as July 31.
export const formatDate = (d: Date) =>
  d.toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const formatMonth = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

// Compact form for timelines, e.g. "1 Aug 2026".
export const formatShort = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
