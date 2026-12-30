/** A booking item created by a partner business (API source "PARTNER") is labelled "Partner: <name>". */
export function partnerSourceLabel(booking: { source?: string; metadata?: any } | null | undefined): string | null {
  if (!booking || booking.source !== 'PARTNER') return null;
  const name = booking.metadata?.partnership?.requesterName;
  return typeof name === 'string' && name.trim() ? `Partner: ${name.trim()}` : 'Partner';
}
