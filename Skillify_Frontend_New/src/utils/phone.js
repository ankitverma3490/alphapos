export const COUNTRY_DIAL_CODES = [
  { code: "+685", label: "WS +685", country: "Samoa" },
  { code: "+64", label: "NZ +64", country: "New Zealand" },
  { code: "+61", label: "AU +61", country: "Australia" },
  { code: "+1684", label: "AS +1684", country: "American Samoa" },
  { code: "+679", label: "FJ +679", country: "Fiji" },
  { code: "+676", label: "TO +676", country: "Tonga" },
  { code: "+1", label: "US/CA +1", country: "United States / Canada" },
  { code: "+44", label: "UK +44", country: "United Kingdom" },
  { code: "+91", label: "IN +91", country: "India" },
  { code: "+86", label: "CN +86", country: "China" },
  { code: "+81", label: "JP +81", country: "Japan" },
  { code: "+82", label: "KR +82", country: "South Korea" },
  { code: "+65", label: "SG +65", country: "Singapore" },
  { code: "+63", label: "PH +63", country: "Philippines" },
  { code: "+49", label: "DE +49", country: "Germany" },
  { code: "+33", label: "FR +33", country: "France" },
  { code: "+971", label: "AE +971", country: "UAE" },
  { code: "+27", label: "ZA +27", country: "South Africa" },
  { code: "+", label: "Other +", country: "Other Country" }
];

export const DEFAULT_DIAL_CODE = "+685";

const SORTED_KNOWN_CODES = COUNTRY_DIAL_CODES
  .map((c) => c.code)
  .filter((c) => c !== "+")
  .sort((a, b) => b.length - a.length);

export const splitPhoneNumber = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return { dialCode: DEFAULT_DIAL_CODE, localNumber: "" };
  const cleaned = raw.startsWith("00") ? `+${raw.slice(2).replace(/\D/g, "")}` : raw.startsWith("+") ? `+${raw.slice(1).replace(/\D/g, "")}` : raw.replace(/\D/g, "");
  if (cleaned.startsWith("+")) {
    const matched = SORTED_KNOWN_CODES.find((code) => cleaned.startsWith(code));
    if (matched) {
      return { dialCode: matched, localNumber: cleaned.slice(matched.length) };
    }
    return { dialCode: "+", localNumber: cleaned.slice(1) };
  }
  return { dialCode: DEFAULT_DIAL_CODE, localNumber: cleaned };
};

export const normalizeInternationalPhone = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (raw.startsWith("+")) {
    const digits = raw.slice(1).replace(/\D/g, "");
    return digits ? `+${digits}` : "";
  }
  if (raw.startsWith("00")) {
    const digits = raw.slice(2).replace(/\D/g, "");
    return digits ? `+${digits}` : "";
  }
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return `${DEFAULT_DIAL_CODE}${digits}`;
};

export const normalizeIndianPhone = normalizeInternationalPhone;

export const isValidPhone = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return false;
  const digits = raw.replace(/\D/g, "");
  // Accept any international phone number (E.164: 6-15 digits, including Samoa 5-7 local digits + 685)
  return digits.length >= 6 && digits.length <= 15;
};

export const isValidIndianPhone = isValidPhone;

export const extractIndianPhoneDigits = (value) => {
  return splitPhoneNumber(value).localNumber;
};

export const normalizeIndianPhoneInputDigits = (value) => {
  return String(value ?? "").replace(/\D/g, "").slice(0, 15);
};

const phoneKeys = new Set([
  "phone",
  "phoneNumber",
  "customerPhone",
  "supportPhone",
  "whatsappNumber",
  "alternatePhone",
  "mobile",
  "mobileNumber"
]);

export const isPhoneLikeKey = (key) => {
  if (!key || typeof key !== "string") return false;
  if (key === "whatsapp" || key === "whatsappLogs") return false;
  return phoneKeys.has(key) || /(^|_)(phone|mobile|whatsapp_?number)$/i.test(key);
};

export const normalizePhoneFields = (value, key = "", path = []) => {
  if (path.includes("permissions") || path.includes("featureFlags") || key === "permissions" || key === "featureFlags") {
    return value;
  }
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") {
    if (!key || !isPhoneLikeKey(key) || value == null || value === "") return value;
    if (typeof value !== "string") return value;
    return normalizeInternationalPhone(value);
  }
  return Object.fromEntries(
    Object.entries(value).map(([entryKey, entryValue]) => [
      entryKey,
      normalizePhoneFields(entryValue, entryKey, [...path, entryKey])
    ])
  );
};

export const validatePhoneFields = (value, path = []) => {
  if (path.includes("permissions") || path.includes("featureFlags")) return;
  if (Array.isArray(value)) return;
  if (!value || typeof value !== "object") return;
  Object.entries(value).forEach(([key, entryValue]) => {
    if (key === "permissions" || key === "featureFlags") return;
    const nextPath = [...path, key];
    if (
      isPhoneLikeKey(key) &&
      typeof entryValue === "string" &&
      entryValue.trim() !== "" &&
      !isValidPhone(entryValue)
    ) {
      const label = key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
      throw new Error(`${label} must be a valid international phone number (6–15 digits)`);
    }
    validatePhoneFields(entryValue, nextPath);
  });
};
