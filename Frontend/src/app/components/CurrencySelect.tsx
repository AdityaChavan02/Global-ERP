import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";

export interface CurrencyInfo {
  name: string;
  code: string;
  symbol: string;
  country: string;
}

export const CURRENCY_LIST: CurrencyInfo[] = [
  {
    "name": "UAE Dirham",
    "code": "AED",
    "symbol": "د.إ",
    "country": "United Arab Emirates"
  },
  {
    "name": "Afghan Afghani",
    "code": "AFN",
    "symbol": "؋",
    "country": "Afghanistan"
  },
  {
    "name": "Albanian Lek",
    "code": "ALL",
    "symbol": "L",
    "country": "Albania"
  },
  {
    "name": "Armenian Dram",
    "code": "AMD",
    "symbol": "֏",
    "country": "Armenia"
  },
  {
    "name": "Netherlands Antillean Guilder",
    "code": "ANG",
    "symbol": "ƒ",
    "country": "Curaçao / Sint Maarten"
  },
  {
    "name": "Angolan Kwanza",
    "code": "AOA",
    "symbol": "Kz",
    "country": "Angola"
  },
  {
    "name": "Argentine Peso",
    "code": "ARS",
    "symbol": "$",
    "country": "Argentina"
  },
  {
    "name": "Australian Dollar",
    "code": "AUD",
    "symbol": "A$",
    "country": "Australia"
  },
  {
    "name": "Aruban Florin",
    "code": "AWG",
    "symbol": "ƒ",
    "country": "Aruba"
  },
  {
    "name": "Azerbaijani Manat",
    "code": "AZN",
    "symbol": "₼",
    "country": "Azerbaijan"
  },
  {
    "name": "Bosnia-Herzegovina Mark",
    "code": "BAM",
    "symbol": "KM",
    "country": "Bosnia & Herzegovina"
  },
  {
    "name": "Barbadian Dollar",
    "code": "BBD",
    "symbol": "Bds$",
    "country": "Barbados"
  },
  {
    "name": "Bangladeshi Taka",
    "code": "BDT",
    "symbol": "৳",
    "country": "Bangladesh"
  },
  {
    "name": "Bulgarian Lev",
    "code": "BGN",
    "symbol": "лв",
    "country": "Bulgaria"
  },
  {
    "name": "Bahraini Dinar",
    "code": "BHD",
    "symbol": "BD",
    "country": "Bahrain"
  },
  {
    "name": "Burundian Franc",
    "code": "BIF",
    "symbol": "Fr",
    "country": "Burundi"
  },
  {
    "name": "Bermudian Dollar",
    "code": "BMD",
    "symbol": "BD$",
    "country": "Bermuda"
  },
  {
    "name": "Brunei Dollar",
    "code": "BND",
    "symbol": "B$",
    "country": "Brunei"
  },
  {
    "name": "Bolivian Boliviano",
    "code": "BOB",
    "symbol": "Bs",
    "country": "Bolivia"
  },
  {
    "name": "Brazilian Real",
    "code": "BRL",
    "symbol": "R$",
    "country": "Brazil"
  },
  {
    "name": "Bahamian Dollar",
    "code": "BSD",
    "symbol": "B$",
    "country": "Bahamas"
  },
  {
    "name": "Bhutanese Ngultrum",
    "code": "BTN",
    "symbol": "Nu",
    "country": "Bhutan"
  },
  {
    "name": "Botswana Pula",
    "code": "BWP",
    "symbol": "P",
    "country": "Botswana"
  },
  {
    "name": "Belarusian Ruble",
    "code": "BYN",
    "symbol": "Br",
    "country": "Belarus"
  },
  {
    "name": "Belize Dollar",
    "code": "BZD",
    "symbol": "BZ$",
    "country": "Belize"
  },
  {
    "name": "Canadian Dollar",
    "code": "CAD",
    "symbol": "C$",
    "country": "Canada"
  },
  {
    "name": "Congolese Franc",
    "code": "CDF",
    "symbol": "Fr",
    "country": "DR Congo"
  },
  {
    "name": "Swiss Franc",
    "code": "CHF",
    "symbol": "Fr",
    "country": "Switzerland"
  },
  {
    "name": "Chilean Peso",
    "code": "CLP",
    "symbol": "$",
    "country": "Chile"
  },
  {
    "name": "Chinese Yuan",
    "code": "CNY",
    "symbol": "¥",
    "country": "China"
  },
  {
    "name": "Colombian Peso",
    "code": "COP",
    "symbol": "$",
    "country": "Colombia"
  },
  {
    "name": "Costa Rican Colón",
    "code": "CRC",
    "symbol": "₡",
    "country": "Costa Rica"
  },
  {
    "name": "Cuban Peso",
    "code": "CUP",
    "symbol": "$",
    "country": "Cuba"
  },
  {
    "name": "Cape Verdean Escudo",
    "code": "CVE",
    "symbol": "$",
    "country": "Cape Verde"
  },
  {
    "name": "Czech Koruna",
    "code": "CZK",
    "symbol": "Kč",
    "country": "Czech Republic"
  },
  {
    "name": "Djiboutian Franc",
    "code": "DJF",
    "symbol": "Fr",
    "country": "Djibouti"
  },
  {
    "name": "Danish Krone",
    "code": "DKK",
    "symbol": "kr",
    "country": "Denmark"
  },
  {
    "name": "Dominican Peso",
    "code": "DOP",
    "symbol": "RD$",
    "country": "Dominican Republic"
  },
  {
    "name": "Algerian Dinar",
    "code": "DZD",
    "symbol": "د.ج",
    "country": "Algeria"
  },
  {
    "name": "Egyptian Pound",
    "code": "EGP",
    "symbol": "E£",
    "country": "Egypt"
  },
  {
    "name": "Eritrean Nakfa",
    "code": "ERN",
    "symbol": "Nfk",
    "country": "Eritrea"
  },
  {
    "name": "Ethiopian Birr",
    "code": "ETB",
    "symbol": "Br",
    "country": "Ethiopia"
  },
  {
    "name": "Euro",
    "code": "EUR",
    "symbol": "€",
    "country": "Eurozone (20+ countries)"
  },
  {
    "name": "Fijian Dollar",
    "code": "FJD",
    "symbol": "FJ$",
    "country": "Fiji"
  },
  {
    "name": "Falkland Islands Pound",
    "code": "FKP",
    "symbol": "FK£",
    "country": "Falkland Islands"
  },
  {
    "name": "British Pound Sterling",
    "code": "GBP",
    "symbol": "£",
    "country": "United Kingdom"
  },
  {
    "name": "Georgian Lari",
    "code": "GEL",
    "symbol": "₾",
    "country": "Georgia"
  },
  {
    "name": "Ghanaian Cedi",
    "code": "GHS",
    "symbol": "₵",
    "country": "Ghana"
  },
  {
    "name": "Gibraltar Pound",
    "code": "GIP",
    "symbol": "£",
    "country": "Gibraltar"
  },
  {
    "name": "Gambian Dalasi",
    "code": "GMD",
    "symbol": "D",
    "country": "Gambia"
  },
  {
    "name": "Guinean Franc",
    "code": "GNF",
    "symbol": "Fr",
    "country": "Guinea"
  },
  {
    "name": "Guatemalan Quetzal",
    "code": "GTQ",
    "symbol": "Q",
    "country": "Guatemala"
  },
  {
    "name": "Guyanese Dollar",
    "code": "GYD",
    "symbol": "G$",
    "country": "Guyana"
  },
  {
    "name": "Hong Kong Dollar",
    "code": "HKD",
    "symbol": "HK$",
    "country": "Hong Kong"
  },
  {
    "name": "Honduran Lempira",
    "code": "HNL",
    "symbol": "L",
    "country": "Honduras"
  },
  {
    "name": "Croatian Kuna",
    "code": "HRK",
    "symbol": "kn",
    "country": "Croatia (historical)"
  },
  {
    "name": "Haitian Gourde",
    "code": "HTG",
    "symbol": "G",
    "country": "Haiti"
  },
  {
    "name": "Hungarian Forint",
    "code": "HUF",
    "symbol": "Ft",
    "country": "Hungary"
  },
  {
    "name": "Indonesian Rupiah",
    "code": "IDR",
    "symbol": "Rp",
    "country": "Indonesia"
  },
  {
    "name": "Israeli New Shekel",
    "code": "ILS",
    "symbol": "₪",
    "country": "Israel"
  },
  {
    "name": "Indian Rupee",
    "code": "INR",
    "symbol": "₹",
    "country": "India"
  },
  {
    "name": "Iraqi Dinar",
    "code": "IQD",
    "symbol": "ع.د",
    "country": "Iraq"
  },
  {
    "name": "Iranian Rial",
    "code": "IRR",
    "symbol": "﷼",
    "country": "Iran"
  },
  {
    "name": "Icelandic Króna",
    "code": "ISK",
    "symbol": "kr",
    "country": "Iceland"
  },
  {
    "name": "Jamaican Dollar",
    "code": "JMD",
    "symbol": "J$",
    "country": "Jamaica"
  },
  {
    "name": "Jordanian Dinar",
    "code": "JOD",
    "symbol": "JD",
    "country": "Jordan"
  },
  {
    "name": "Japanese Yen",
    "code": "JPY",
    "symbol": "¥",
    "country": "Japan"
  },
  {
    "name": "Kenyan Shilling",
    "code": "KES",
    "symbol": "KSh",
    "country": "Kenya"
  },
  {
    "name": "Kyrgyzstani Som",
    "code": "KGS",
    "symbol": "с",
    "country": "Kyrgyzstan"
  },
  {
    "name": "Cambodian Riel",
    "code": "KHR",
    "symbol": "៛",
    "country": "Cambodia"
  },
  {
    "name": "Comorian Franc",
    "code": "KMF",
    "symbol": "Fr",
    "country": "Comoros"
  },
  {
    "name": "South Korean Won",
    "code": "KRW",
    "symbol": "₩",
    "country": "South Korea"
  },
  {
    "name": "Kuwaiti Dinar",
    "code": "KWD",
    "symbol": "KD",
    "country": "Kuwait"
  },
  {
    "name": "Cayman Islands Dollar",
    "code": "KYD",
    "symbol": "CI$",
    "country": "Cayman Islands"
  },
  {
    "name": "Kazakhstani Tenge",
    "code": "KZT",
    "symbol": "₸",
    "country": "Kazakhstan"
  },
  {
    "name": "Laotian Kip",
    "code": "LAK",
    "symbol": "₭",
    "country": "Laos"
  },
  {
    "name": "Lebanese Pound",
    "code": "LBP",
    "symbol": "L£",
    "country": "Lebanon"
  },
  {
    "name": "Sri Lankan Rupee",
    "code": "LKR",
    "symbol": "Rs",
    "country": "Sri Lanka"
  },
  {
    "name": "Liberian Dollar",
    "code": "LRD",
    "symbol": "L$",
    "country": "Liberia"
  },
  {
    "name": "Lesotho Loti",
    "code": "LSL",
    "symbol": "L",
    "country": "Lesotho"
  },
  {
    "name": "Libyan Dinar",
    "code": "LYD",
    "symbol": "LD",
    "country": "Libya"
  },
  {
    "name": "Moroccan Dirham",
    "code": "MAD",
    "symbol": "MAD",
    "country": "Morocco"
  },
  {
    "name": "Moldovan Leu",
    "code": "MDL",
    "symbol": "L",
    "country": "Moldova"
  },
  {
    "name": "Malagasy Ariary",
    "code": "MGA",
    "symbol": "Ar",
    "country": "Madagascar"
  },
  {
    "name": "Macedonian Denar",
    "code": "MKD",
    "symbol": "ден",
    "country": "North Macedonia"
  },
  {
    "name": "Myanmar Kyat",
    "code": "MMK",
    "symbol": "K",
    "country": "Myanmar"
  },
  {
    "name": "Mongolian Tögrög",
    "code": "MNT",
    "symbol": "₮",
    "country": "Mongolia"
  },
  {
    "name": "Macanese Pataca",
    "code": "MOP",
    "symbol": "P",
    "country": "Macao"
  },
  {
    "name": "Mauritanian Ouguiya",
    "code": "MRU",
    "symbol": "UM",
    "country": "Mauritania"
  },
  {
    "name": "Mauritian Rupee",
    "code": "MUR",
    "symbol": "Rs",
    "country": "Mauritius"
  },
  {
    "name": "Maldivian Rufiyaa",
    "code": "MVR",
    "symbol": "Rf",
    "country": "Maldives"
  },
  {
    "name": "Malawian Kwacha",
    "code": "MWK",
    "symbol": "MK",
    "country": "Malawi"
  },
  {
    "name": "Mexican Peso",
    "code": "MXN",
    "symbol": "$",
    "country": "Mexico"
  },
  {
    "name": "Malaysian Ringgit",
    "code": "MYR",
    "symbol": "RM",
    "country": "Malaysia"
  },
  {
    "name": "Mozambican Metical",
    "code": "MZN",
    "symbol": "MT",
    "country": "Mozambique"
  },
  {
    "name": "Namibian Dollar",
    "code": "NAD",
    "symbol": "N$",
    "country": "Namibia"
  },
  {
    "name": "Nigerian Naira",
    "code": "NGN",
    "symbol": "₦",
    "country": "Nigeria"
  },
  {
    "name": "Nicaraguan Córdoba",
    "code": "NIO",
    "symbol": "C$",
    "country": "Nicaragua"
  },
  {
    "name": "Norwegian Krone",
    "code": "NOK",
    "symbol": "kr",
    "country": "Norway"
  },
  {
    "name": "Nepalese Rupee",
    "code": "NPR",
    "symbol": "Rs",
    "country": "Nepal"
  },
  {
    "name": "New Zealand Dollar",
    "code": "NZD",
    "symbol": "NZ$",
    "country": "New Zealand"
  },
  {
    "name": "Omani Rial",
    "code": "OMR",
    "symbol": "﷼",
    "country": "Oman"
  },
  {
    "name": "Panamanian Balboa",
    "code": "PAB",
    "symbol": "B/.",
    "country": "Panama"
  },
  {
    "name": "Peruvian Sol",
    "code": "PEN",
    "symbol": "S/.",
    "country": "Peru"
  },
  {
    "name": "Papua New Guinean Kina",
    "code": "PGK",
    "symbol": "K",
    "country": "Papua New Guinea"
  },
  {
    "name": "Philippine Peso",
    "code": "PHP",
    "symbol": "₱",
    "country": "Philippines"
  },
  {
    "name": "Pakistani Rupee",
    "code": "PKR",
    "symbol": "Rs",
    "country": "Pakistan"
  },
  {
    "name": "Polish Złoty",
    "code": "PLN",
    "symbol": "zł",
    "country": "Poland"
  },
  {
    "name": "Paraguayan Guaraní",
    "code": "PYG",
    "symbol": "₲",
    "country": "Paraguay"
  },
  {
    "name": "Qatari Riyal",
    "code": "QAR",
    "symbol": "﷼",
    "country": "Qatar"
  },
  {
    "name": "Romanian Leu",
    "code": "RON",
    "symbol": "lei",
    "country": "Romania"
  },
  {
    "name": "Serbian Dinar",
    "code": "RSD",
    "symbol": "din",
    "country": "Serbia"
  },
  {
    "name": "Russian Ruble",
    "code": "RUB",
    "symbol": "₽",
    "country": "Russia"
  },
  {
    "name": "Rwandan Franc",
    "code": "RWF",
    "symbol": "Fr",
    "country": "Rwanda"
  },
  {
    "name": "Saudi Riyal",
    "code": "SAR",
    "symbol": "﷼",
    "country": "Saudi Arabia"
  },
  {
    "name": "Solomon Islands Dollar",
    "code": "SBD",
    "symbol": "SI$",
    "country": "Solomon Islands"
  },
  {
    "name": "Seychellois Rupee",
    "code": "SCR",
    "symbol": "Rs",
    "country": "Seychelles"
  },
  {
    "name": "Sudanese Pound",
    "code": "SDG",
    "symbol": "ج.س.",
    "country": "Sudan"
  },
  {
    "name": "Swedish Krona",
    "code": "SEK",
    "symbol": "kr",
    "country": "Sweden"
  },
  {
    "name": "Singapore Dollar",
    "code": "SGD",
    "symbol": "S$",
    "country": "Singapore"
  },
  {
    "name": "Saint Helena Pound",
    "code": "SHP",
    "symbol": "£",
    "country": "Saint Helena"
  },
  {
    "name": "Sierra Leonean Leone",
    "code": "SLE",
    "symbol": "Le",
    "country": "Sierra Leone"
  },
  {
    "name": "Somali Shilling",
    "code": "SOS",
    "symbol": "Sh",
    "country": "Somalia"
  },
  {
    "name": "Surinamese Dollar",
    "code": "SRD",
    "symbol": "$",
    "country": "Suriname"
  },
  {
    "name": "South Sudanese Pound",
    "code": "SSP",
    "symbol": "SS£",
    "country": "South Sudan"
  },
  {
    "name": "São Tomé Dobra",
    "code": "STN",
    "symbol": "Db",
    "country": "São Tomé & Príncipe"
  },
  {
    "name": "Syrian Pound",
    "code": "SYP",
    "symbol": "£S",
    "country": "Syria"
  },
  {
    "name": "Swazi Lilangeni",
    "code": "SZL",
    "symbol": "L",
    "country": "Eswatini"
  },
  {
    "name": "Thai Baht",
    "code": "THB",
    "symbol": "฿",
    "country": "Thailand"
  },
  {
    "name": "Tajikistani Somoni",
    "code": "TJS",
    "symbol": "SM",
    "country": "Tajikistan"
  },
  {
    "name": "Turkmenistani Manat",
    "code": "TMT",
    "symbol": "T",
    "country": "Turkmenistan"
  },
  {
    "name": "Tunisian Dinar",
    "code": "TND",
    "symbol": "DT",
    "country": "Tunisia"
  },
  {
    "name": "Tongan Paʻanga",
    "code": "TOP",
    "symbol": "T$",
    "country": "Tonga"
  },
  {
    "name": "Turkish Lira",
    "code": "TRY",
    "symbol": "₺",
    "country": "Turkey"
  },
  {
    "name": "Trinidad & Tobago Dollar",
    "code": "TTD",
    "symbol": "TT$",
    "country": "Trinidad & Tobago"
  },
  {
    "name": "New Taiwan Dollar",
    "code": "TWD",
    "symbol": "NT$",
    "country": "Taiwan"
  },
  {
    "name": "Tanzanian Shilling",
    "code": "TZS",
    "symbol": "Sh",
    "country": "Tanzania"
  },
  {
    "name": "Ukrainian Hryvnia",
    "code": "UAH",
    "symbol": "₴",
    "country": "Ukraine"
  },
  {
    "name": "Ugandan Shilling",
    "code": "UGX",
    "symbol": "Sh",
    "country": "Uganda"
  },
  {
    "name": "US Dollar",
    "code": "USD",
    "symbol": "$",
    "country": "United States"
  },
  {
    "name": "Uruguayan Peso",
    "code": "UYU",
    "symbol": "$U",
    "country": "Uruguay"
  },
  {
    "name": "Uzbekistani Som",
    "code": "UZS",
    "symbol": "лв",
    "country": "Uzbekistan"
  },
  {
    "name": "Venezuelan Bolívar",
    "code": "VES",
    "symbol": "Bs.S",
    "country": "Venezuela"
  },
  {
    "name": "Vietnamese Dong",
    "code": "VND",
    "symbol": "₫",
    "country": "Vietnam"
  },
  {
    "name": "Vanuatu Vatu",
    "code": "VUV",
    "symbol": "Vt",
    "country": "Vanuatu"
  },
  {
    "name": "Samoan Tālā",
    "code": "WST",
    "symbol": "T",
    "country": "Samoa"
  },
  {
    "name": "CFA Franc BEAC",
    "code": "XAF",
    "symbol": "Fr",
    "country": "Central Africa (6 countries)"
  },
  {
    "name": "East Caribbean Dollar",
    "code": "XCD",
    "symbol": "EC$",
    "country": "Eastern Caribbean (8 countries)"
  },
  {
    "name": "CFA Franc BCEAO",
    "code": "XOF",
    "symbol": "Fr",
    "country": "West Africa (8 countries)"
  },
  {
    "name": "CFP Franc",
    "code": "XPF",
    "symbol": "Fr",
    "country": "French Polynesia / New Caledonia"
  },
  {
    "name": "Yemeni Rial",
    "code": "YER",
    "symbol": "﷼",
    "country": "Yemen"
  },
  {
    "name": "South African Rand",
    "code": "ZAR",
    "symbol": "R",
    "country": "South Africa"
  },
  {
    "name": "Zambian Kwacha",
    "code": "ZMW",
    "symbol": "ZK",
    "country": "Zambia"
  },
  {
    "name": "Zimbabwean Dollar",
    "code": "ZWL",
    "symbol": "Z$",
    "country": "Zimbabwe"
  }
];

interface CurrencySelectProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

export const CurrencySelect: React.FC<CurrencySelectProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
  compact = true,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, bottom: 0, width: 0 });

  const updateCoords = () => {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setCoords({
        top: rect.top,
        left: rect.left,
        bottom: rect.bottom,
        width: rect.width,
      });
    }
  };

  useEffect(() => {
    if (open) {
      updateCoords();
      window.addEventListener("resize", updateCoords);
      window.addEventListener("scroll", updateCoords, true);
    }
    return () => {
      window.removeEventListener("resize", updateCoords);
      window.removeEventListener("scroll", updateCoords, true);
    };
  }, [open]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const insidePortal = target.closest(".currency-portal-panel");
      if (ref.current && !ref.current.contains(target) && !insidePortal) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Reset search when opening/closing
  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const selected = useMemo(() => {
    return CURRENCY_LIST.find((c) => c.code === value);
  }, [value]);

  const filtered = useMemo(() => {
    if (!search.trim()) return CURRENCY_LIST;
    const term = search.toLowerCase();
    return CURRENCY_LIST.filter(
      (c) =>
        c.code.toLowerCase().includes(term) ||
        c.name.toLowerCase().includes(term) ||
        c.country.toLowerCase().includes(term)
    );
  }, [search]);

  const select = (curr: CurrencyInfo) => {
    onChange(curr.code);
    setOpen(false);
  };

  const isDarkBg = className.includes("text-white") || className.includes("!text-white");

  if (disabled) {
    const disp = selected ? `${selected.code} (${selected.symbol})` : value || "";
    return (
      <input
        type="text"
        readOnly
        value={disp}
        className={className}
      />
    );
  }

  const dropdownWidth = 460;
  const dropdownHeight = 350;
  const spaceBelow = window.innerHeight - coords.bottom;
  const spaceAbove = coords.top;
  const openUpward = spaceBelow < dropdownHeight && spaceAbove > spaceBelow;

  const portalStyle: React.CSSProperties = {
    position: "fixed",
    left: `${Math.max(10, Math.min(coords.left, window.innerWidth - Math.min(dropdownWidth, window.innerWidth * 0.95) - 10))}px`,
    width: `min(${dropdownWidth}px, 95vw)`,
    zIndex: 99999,
  };

  if (openUpward) {
    portalStyle.bottom = `${window.innerHeight - coords.top + 4}px`;
  } else {
    portalStyle.top = `${coords.bottom + 4}px`;
  }

  return (
    <div ref={ref} className="relative inline-block w-full text-left">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`
          flex w-full items-center justify-between gap-1.5 rounded border
          ${open ? "border-primary ring-1 ring-primary/30" : "border-border"}
          bg-card text-left transition-colors hover:border-primary/90
          ${compact ? "px-2 py-1 text-caption" : "px-3 py-2 text-body"}
          ${className}
        `}
      >
        {selected ? (
          <span className="flex items-center gap-1.5 min-w-0">
            <span className={`font-bold px-1 py-0.5 rounded text-caption ${isDarkBg ? "bg-card/20 text-primary-foreground" : "text-primary bg-primary/10"}`}>
              {selected.code}
            </span>
            <span className={`font-mono font-bold ${isDarkBg ? "text-primary-foreground/80" : "text-foreground"}`}>{selected.symbol}</span>
          </span>
        ) : (
          <span className={isDarkBg ? "text-white/50" : "text-muted-foreground/70"}>Select Currency...</span>
        )}
        <svg
          className={`shrink-0 h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""} ${isDarkBg ? "text-primary-foreground/60" : "text-muted-foreground/70"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Dropdown Menu via Portal */}
      {open && createPortal(
        <div
          className="currency-portal-panel rounded-xl border border-border bg-card shadow-2xl flex flex-col text-foreground overflow-hidden"
          style={portalStyle}
        >
          {/* Header & Search */}
          <div className="bg-primary px-3.5 py-2.5 flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between text-primary-foreground">
              <span className="text-caption font-bold uppercase tracking-wider">Select Currency</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-primary-foreground/60 hover:text-primary-foreground text-section leading-none font-bold"
              >
                ×
              </button>
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by code, name, or country..."
              autoFocus
              className="w-full px-3 py-1.5 rounded-lg border-0 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>

          {/* List Headings */}
          <div className="grid grid-cols-[80px_1fr_120px] gap-x-2 bg-muted border-b border-border px-4 py-1.5 text-caption font-bold uppercase tracking-widest text-muted-foreground/70 shrink-0">
            <span>Code / Sym</span>
            <span>Currency Name</span>
            <span className="text-right">Country / Region</span>
          </div>

          {/* Items Container */}
          <div className="flex-1 overflow-y-auto max-h-[250px]">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-body text-muted-foreground">No currencies found</div>
            ) : (
              filtered.map((curr) => {
                const isSelected = value === curr.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    onClick={() => select(curr)}
                    className={`
                      w-full text-left px-4 py-2 border-b border-border last:border-0
                      transition-colors flex items-center justify-between gap-2 text-caption
                      ${isSelected ? "bg-primary/5 border-l-4 border-l-primary" : "hover:bg-blue-50 border-l-4 border-l-transparent"}
                    `}
                  >
                    <div className="grid grid-cols-[80px_1fr_120px] gap-x-2 w-full items-center">
                      {/* Code and Symbol */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`font-bold px-1 py-0.5 rounded text-caption ${isSelected ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>
                          {curr.code}
                        </span>
                        <span className="font-mono text-muted-foreground font-bold truncate">{curr.symbol}</span>
                      </div>
                      {/* Name */}
                      <span className={`truncate font-medium ${isSelected ? "text-primary font-bold" : "text-foreground"}`}>
                        {curr.name}
                      </span>
                      {/* Country */}
                      <span className="text-caption text-muted-foreground/70 truncate text-right">
                        {curr.country}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default CurrencySelect;
