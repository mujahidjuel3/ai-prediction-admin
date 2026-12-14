const RECIPIENT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isRecipientEmail(value: string): boolean {
  const email = value.trim().toLowerCase();
  return email.length > 0 && email.length <= 254 && RECIPIENT_EMAIL.test(email);
}

export function recipientLabel(recipient: string | null | undefined, status: string | null | undefined): string {
  if (!recipient || status === "missing") return "Recipient email not available";
  return recipient;
}
