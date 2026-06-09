import React, { useState, useRef, useEffect } from "react";

const INCOTERMS = [
  "FAS – Free Alongside Ship (Seller places goods beside vessel)",
  "FOB – Free On Board (Seller loads goods on vessel)",
  "CFR – Cost and Freight (Seller pays freight to destination port)",
  "CIF – Cost, Insurance and Freight (Seller pays freight + marine insurance)",
];

interface IncotermInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export const IncotermInput: React.FC<IncotermInputProps> = ({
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
    ? INCOTERMS.filter((t) => t.toLowerCase().includes(query.toLowerCase()))
    : INCOTERMS;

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
        placeholder="Select Incoterm..."
        className={className}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg text-sm">
          {filtered.map((term) => (
            <li
              key={term}
              onMouseDown={() => { setQuery(term); onChange(term); setOpen(false); }}
              className="cursor-pointer px-3 py-2 hover:bg-[#010073] hover:text-white"
            >
              {term}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
