import React, { useState, useRef, useEffect } from "react";

const PORT_LIST = [
  // Major Seaports in India — Government
  "Deendayal Port, Gujarat",
  "Jawaharlal Nehru Port, Maharashtra",
  "Mumbai Port, Maharashtra",
  "Mormugao Port, Goa",
  "New Mangalore Port, Karnataka",
  "Cochin Port, Kerala",
  "V.O. Chidambaranar Port, Tamil Nadu",
  "Chennai Port, Tamil Nadu",
  "Kamarajar Port, Tamil Nadu",
  "Visakhapatnam Port, Andhra Pradesh",
  "Paradip Port, Odisha",
  "Syama Prasad Mookerjee Port, West Bengal",
  "Port Blair Port, Andaman & Nicobar",
  // Private / Commercial Ports India
  "Mundra Port, Gujarat",
  "Hazira Port, Gujarat",
  "Krishnapatnam Port, Andhra Pradesh",
  "Dhamra Port, Odisha",
  "Gangavaram Port, Andhra Pradesh",
  // Asia
  "Port of Shanghai, China",
  "Port of Singapore, Singapore",
  "Port of Ningbo-Zhoushan, China",
  "Port of Shenzhen, China",
  "Port of Busan, South Korea",
  "Port Klang, Malaysia",
  "Port of Tanjung Pelepas, Malaysia",
  "Port of Colombo, Sri Lanka",
  "Port of Jebel Ali, UAE",
  // Europe
  "Port of Rotterdam, Netherlands",
  "Port of Antwerp, Belgium",
  "Port of Hamburg, Germany",
  "Port of Felixstowe, UK",
  "Port of Algeciras, Spain",
  // North America
  "Port of Los Angeles, USA",
  "Port of Long Beach, USA",
  "Port of New York and New Jersey, USA",
  "Port of Vancouver, Canada",
  // Middle East & Africa
  "Port Said, Egypt",
  "Port of Durban, South Africa",
  "Port of Tanger Med, Morocco",
  // ICDs India
  "ICD Tughlakabad, Delhi NCR",
  "ICD Dadri, Uttar Pradesh",
  "ICD Whitefield, Karnataka",
  "ICD Sabarmati, Gujarat",
  "ICD Nagpur, Maharashtra",
  "ICD Tondiarpet, Tamil Nadu",
  "ICD Coimbatore, Tamil Nadu",
  "ICD Sanathnagar, Telangana",
  "ICD Kanpur, Uttar Pradesh",
  "ICD Ludhiana, Punjab",
  "ICD Jaipur, Rajasthan",
  "ICD Guwahati, Assam",
  "ICD Patna, Bihar",
  "ICD Aurangabad, Maharashtra",
  "ICD Ankleshwar, Gujarat",
];

interface PortSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export const PortSearchInput: React.FC<PortSearchInputProps> = ({
  value,
  onChange,
  placeholder = "Search port or type...",
  disabled = false,
  className = "",
}) => {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Sync external value changes
  useEffect(() => { setQuery(value); }, [value]);

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = query.trim()
    ? PORT_LIST.filter((p) => p.toLowerCase().includes(query.toLowerCase()))
    : PORT_LIST;

  const handleSelect = (port: string) => {
    setQuery(port);
    onChange(port);
    setOpen(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    onChange(e.target.value);
    setOpen(true);
  };

  if (disabled) {
    return <input type="text" value={value} disabled className={className} />;
  }

  return (
    <div ref={ref} className="relative">
      <input
        type="text"
        value={query}
        onChange={handleChange}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={className}
        autoComplete="off"
      />
      {open && filtered.length > 0 && (
        <ul className="absolute z-50 mt-1 max-h-52 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg text-sm">
          {filtered.map((port) => (
            <li
              key={port}
              onMouseDown={() => handleSelect(port)}
              className="cursor-pointer px-3 py-2 hover:bg-[#010073] hover:text-white"
            >
              {port}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
