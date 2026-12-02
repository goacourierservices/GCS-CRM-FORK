export function formatTicketNumber(year: number, sequenceNumber: number, prefix = 'GCS'): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new Error(`Invalid ticket year: ${year}`);
  }
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new Error(`Invalid ticket sequence number: ${sequenceNumber}`);
  }
  const padded = String(sequenceNumber).padStart(6, '0');
  return `${prefix}-${year}-${padded}`;
}

export function isValidTicketNumber(ticketNumber: string, prefix = 'GCS'): boolean {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}-\\d{4}-\\d{6,}$`).test(ticketNumber.trim().toUpperCase());
}
