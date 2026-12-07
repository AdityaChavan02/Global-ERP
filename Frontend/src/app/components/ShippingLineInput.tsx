import React, { useState, useRef, useEffect } from "react";

const SHIPPING_LINES = [
  // Global Shipping Lines
  "Mediterranean Shipping Company (MSC), Switzerland",
  "A.P. Moller - Maersk, Denmark",
  "CMA CGM, France",
  "COSCO Shipping Lines, China",
  "Hapag-Lloyd, Germany",
  "Ocean Network Express (ONE), Japan",
  "Evergreen Marine, Taiwan",
  "HMM (Hyundai Merchant Marine), South Korea",
  "Yang Ming Marine Transport Corporation, Taiwan",
  "ZIM Integrated Shipping Services, Israel",
  "Wan Hai Lines, Taiwan",
  "PIL (Pacific International Lines), Singapore",
  // Indian Shipping Lines
  "Shipping Corporation of India",
  "Great Eastern Shipping Company",
  "Essar Shipping",
  "Shreyas Shipping and Logistics",
  "Seamec",
  "Chowgule Steamships",
];

interface ShippingLineInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export const ShippingLineInput: React.FC<ShippingLineInputProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
}) => {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setQuery(value); }, [value]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = query.trim()
    ? SHIPPING_LINES.filter((s) => s.toLowerCase().includes(query.toLowerCase()))
    : SHIPPING_LINES;

  if (disabled) {
    return <input type="text" value={value} disabled className={className} />;
  }

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder="Search or select shipping line..."
        className={className}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg text-body">
          {filtered.map((line) => (
            <li
              key={line}
              onMouseDown={() => { setQuery(line); onChange(line); setOpen(false); }}
              className="cursor-pointer px-3 py-2 hover:bg-primary/90 hover:text-primary-foreground"
            >
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
