export const PHONE_RE = /^0[7-9][01]\d{8}$/

// Keeps digits only and converts +234 / 234 into the local 0… format
export function cleanPhoneInput(raw: string): string {
  let d = raw.replace(/\D/g, "")
  if (d.startsWith("234")) d = "0" + d.slice(3)
  return d.slice(0, 11)
}