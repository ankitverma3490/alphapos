import { useEffect, useRef, useState } from "react";
import { COUNTRY_DIAL_CODES, splitPhoneNumber } from "../utils/phone";

export default function IndianPhoneInput({
  value,
  onChange,
  placeholder = "771 2345",
  required = false,
  disabled = false,
  className = "",
  style = {},
  inputStyle = {},
  name,
  id
}) {
  const parsed = splitPhoneNumber(value);
  const [dialCode, setDialCode] = useState(parsed.dialCode);
  const [draftDigits, setDraftDigits] = useState(parsed.localNumber);
  const lastEmittedRef = useRef(value || "");

  useEffect(() => {
    if ((value || "") !== lastEmittedRef.current) {
      const next = splitPhoneNumber(value);
      setDialCode(next.dialCode);
      setDraftDigits(next.localNumber);
      lastEmittedRef.current = value || "";
    }
  }, [value]);

  const emit = (nextDial, rawNumber) => {
    const trimmed = String(rawNumber ?? "").trim();
    // If user typed or pasted a full international number starting with + or 00, auto-detect country code
    if (trimmed.startsWith("+") || trimmed.startsWith("00")) {
      const detected = splitPhoneNumber(trimmed);
      const digits = detected.localNumber.replace(/\D/g, "").slice(0, 15);
      const formatted = digits ? `${detected.dialCode}${digits}` : "";
      setDialCode(detected.dialCode);
      setDraftDigits(digits);
      lastEmittedRef.current = formatted;
      onChange?.(formatted);
      return;
    }

    const digits = trimmed.replace(/\D/g, "").slice(0, 15);
    const formatted = digits ? `${nextDial}${digits}` : "";
    setDialCode(nextDial);
    setDraftDigits(digits);
    lastEmittedRef.current = formatted;
    onChange?.(formatted);
  };

  return (
    <div
      className={className}
      style={{
        display: "flex",
        alignItems: "center",
        border: "1px solid #cbd5e1",
        borderRadius: 8,
        background: disabled ? "#f8fafc" : "#fff",
        overflow: "hidden",
        flexShrink: 0,
        ...style
      }}
    >
      <select
        aria-label="Country code"
        disabled={disabled}
        value={dialCode}
        onChange={(event) => emit(event.target.value, draftDigits)}
        style={{
          padding: "10px 8px",
          background: "#f8fafc",
          color: "#334155",
          fontWeight: 700,
          fontSize: "0.85rem",
          border: "none",
          borderRight: "1px solid #e2e8f0",
          outline: "none",
          cursor: disabled ? "not-allowed" : "pointer",
          maxWidth: 112
        }}
      >
        {COUNTRY_DIAL_CODES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.label}
          </option>
        ))}
      </select>
      <input
        id={id}
        name={name}
        type="tel"
        inputMode="tel"
        autoComplete="off"
        required={required}
        disabled={disabled}
        value={draftDigits}
        maxLength={15}
        placeholder={dialCode === "+" ? "Country code + number" : placeholder}
        onChange={(event) => emit(dialCode, event.target.value)}
        onPaste={(event) => {
          event.preventDefault();
          emit(dialCode, event.clipboardData?.getData("text") || "");
        }}
        style={{
          flex: 1,
          border: "none",
          outline: "none",
          padding: "10px 14px",
          fontSize: "0.95rem",
          background: "transparent",
          minWidth: 0,
          ...inputStyle
        }}
      />
    </div>
  );
}
