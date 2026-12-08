/**
 * What each field may hold. As you type, characters that do not belong are dropped (letters only in a name, digits
 * only in a number). The server applies the same rules again when saving.
 */
export type Kind = "name" | "phone10" | "phoneAny" | "digits12" | "pan" | "ifsc" | "bankAccount" | "pincode" | "email" | "passport" | "text";

export function sanitize(kind: Kind, v: string): string {
  switch (kind) {
    case "name": return v.replace(/[^\p{L} .'’-]/gu, "").replace(/\s{2,}/g, " ");
    case "phone10": return v.replace(/[^0-9]/g, "").slice(0, 10);
    case "phoneAny": return v.replace(/[^0-9]/g, "").slice(0, 13);
    case "digits12": return v.replace(/[^0-9]/g, "").slice(0, 12);
    case "bankAccount": return v.replace(/[^0-9]/g, "").slice(0, 20);
    case "pincode": return v.replace(/[^0-9]/g, "").slice(0, 6);
    case "pan": return v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10);
    case "ifsc": return v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 11);
    case "passport": return v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 9);
    case "email": return v.replace(/\s/g, "").toLowerCase();
    default: return v;
  }
}

export const INPUT_MODE: Partial<Record<Kind, "numeric" | "text" | "email" | "tel">> = {
  phone10: "tel", phoneAny: "tel", digits12: "numeric", bankAccount: "numeric", pincode: "numeric", email: "email",
};

const PATTERN: Partial<Record<Kind, RegExp>> = {
  name: /^[\p{L}][\p{L} .'’-]*$/u, phone10: /^[0-9]{10}$/, phoneAny: /^[0-9]{6,13}$/, digits12: /^[0-9]{12}$/,
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/, ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/, bankAccount: /^[0-9]{6,20}$/, pincode: /^[0-9]{6}$/,
  email: /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/, passport: /^[A-Z][0-9]{7}$/,
};
const SAY: Partial<Record<Kind, string>> = {
  name: "letters only", phone10: "10 digits", phoneAny: "digits only", digits12: "12 digits", pan: "like ABCDE1234F", ifsc: "like HDFC0001234",
  bankAccount: "digits only", pincode: "6 digits", email: "not a valid email", passport: "like A1234567",
};

/** A short problem for a half-typed or wrong value; empty when fine or blank. */
export function problemOf(kind: Kind, v: string | null | undefined): string {
  const t = String(v ?? "").trim();
  if (!t) return "";
  const re = PATTERN[kind];
  return re && !re.test(t) ? SAY[kind] ?? "check this" : "";
}

export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
  "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
  "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi", "Jammu and Kashmir", "Ladakh",
  "Chandigarh", "Puducherry", "Andaman and Nicobar Islands", "Dadra and Nagar Haveli and Daman and Diu", "Lakshadweep",
];

export const COMMON_CITIES = [
  "Pune", "Mumbai", "Pimpri-Chinchwad", "Nashik", "Nagpur", "Aurangabad", "Kolhapur", "Solapur", "Satara", "Sangli", "Ahmednagar", "Thane",
  "Navi Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Ahmedabad", "Surat", "Indore", "Kolkata", "Jaipur", "Lucknow", "Bhopal",
];
