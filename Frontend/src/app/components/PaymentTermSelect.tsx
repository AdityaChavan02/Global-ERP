import React, { useState, useRef, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";

export interface PaymentTermInfo {
  term: string;
  code: string;
  description: string;
  category: string;
}

export const PAYMENT_TERMS_LIST: PaymentTermInfo[] = [
  {
    "term": "Cash in Advance (CIA)",
    "code": "CIA",
    "description": "Full payment received before goods are shipped or work begins. Zero risk for seller.",
    "category": "Advance"
  },
  {
    "term": "Prepayment",
    "code": "PIA",
    "description": "100% payment made upfront before order processing or production starts.",
    "category": "Advance"
  },
  {
    "term": "Partial Advance + Balance on Delivery",
    "code": "e.g. 30/70",
    "description": "A percentage (e.g. 30%) paid upfront; remaining balance paid upon delivery.",
    "category": "Advance"
  },
  {
    "term": "Cash on Delivery (COD)",
    "code": "COD",
    "description": "Buyer pays in full at the time goods are delivered. Common in retail/e-commerce.",
    "category": "Advance"
  },
  {
    "term": "Cash Before Shipment (CBS)",
    "code": "CBS",
    "description": "Full payment needs to clear before goods are dispatched from seller's location.",
    "category": "Advance"
  },
  {
    "term": "Immediate Payment",
    "code": "-",
    "description": "Payment due upon receipt of invoice. No credit period allowed.",
    "category": "Net Terms"
  },
  {
    "term": "Net 7",
    "code": "Net 7",
    "description": "Full payment due within 7 days of invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net 10",
    "code": "Net 10",
    "description": "Full payment due within 10 days of invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net 15",
    "code": "Net 15",
    "description": "Full payment due within 15 days of invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net 30",
    "code": "Net 30",
    "description": "Most common trade term. Full payment due within 30 days of invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net 45",
    "code": "Net 45",
    "description": "Full payment due within 45 days of invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net 60",
    "code": "Net 60",
    "description": "Full payment due within 60 days of invoice date. Common in manufacturing.",
    "category": "Net Terms"
  },
  {
    "term": "Net 90",
    "code": "Net 90",
    "description": "Full payment due within 90 days. Used for large orders or long-term buyers.",
    "category": "Net Terms"
  },
  {
    "term": "2/10 Net 30",
    "code": "2/10 Net 30",
    "description": "2% discount if paid within 10 days; otherwise full amount due in 30 days.",
    "category": "Net Terms"
  },
  {
    "term": "1/10 Net 30",
    "code": "1/10 Net 30",
    "description": "1% discount if paid within 10 days; full amount due in 30 days.",
    "category": "Net Terms"
  },
  {
    "term": "3/10 Net 60",
    "code": "3/10 Net 60",
    "description": "3% discount if paid within 10 days; otherwise full amount due in 60 days.",
    "category": "Net Terms"
  },
  {
    "term": "End of Month (EOM)",
    "code": "EOM",
    "description": "Payment due at the end of the calendar month in which the invoice is issued.",
    "category": "Net Terms"
  },
  {
    "term": "15 MFI (Month Following Invoice)",
    "code": "15 MFI",
    "description": "Payment due on the 15th of the month following the invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "21 MFI",
    "code": "21 MFI",
    "description": "Payment due on the 21st of the month following the invoice date.",
    "category": "Net Terms"
  },
  {
    "term": "Net EOM 30",
    "code": "Net EOM 30",
    "description": "Payment due 30 days after end of the invoice month.",
    "category": "Net Terms"
  },
  {
    "term": "Letter of Credit (LC / L/C)",
    "code": "LC",
    "description": "Bank-guaranteed payment instrument. Bank pays seller when shipping documents are presented.",
    "category": "Letter of Credit"
  },
  {
    "term": "Irrevocable LC",
    "code": "ILC",
    "description": "LC that can't yet be changed or cancelled without agreement of all parties. Most secure.",
    "category": "Letter of Credit"
  },
  {
    "term": "Confirmed LC",
    "code": "CLC",
    "description": "LC confirmed by a second bank in the seller's country, adding extra security.",
    "category": "Letter of Credit"
  },
  {
    "term": "Standby Letter of Credit",
    "code": "SBLC",
    "description": "Backup payment guarantee - activated only if buyer defaults on payment.",
    "category": "Letter of Credit"
  },
  {
    "term": "Revolving LC",
    "code": "RLC",
    "description": "LC that automatically renews for recurring shipments over a set period.",
    "category": "Letter of Credit"
  },
  {
    "term": "Transferable LC",
    "code": "TLC",
    "description": "LC that can be transferred by the first beneficiary to a second beneficiary (supplier).",
    "category": "Letter of Credit"
  },
  {
    "term": "Red Clause LC",
    "code": "RCLC",
    "description": "Allows seller to draw partial advance payment before shipment is made.",
    "category": "Letter of Credit"
  },
  {
    "term": "Back-to-Back LC",
    "code": "B2B LC",
    "description": "New LC issued against an existing LC; used when middlemen are involved.",
    "category": "Letter of Credit"
  },
  {
    "term": "Documents Against Payment (D/P)",
    "code": "D/P",
    "description": "Buyer receives shipping documents only after paying the bank. Also called Cash Against Documents.",
    "category": "Documentary Collection"
  },
  {
    "term": "Documents Against Acceptance (D/A)",
    "code": "D/A",
    "description": "Buyer receives documents by accepting a bill of exchange (promise to pay later).",
    "category": "Documentary Collection"
  },
  {
    "term": "Cash Against Documents (CAD)",
    "code": "CAD",
    "description": "Documents (title to goods) released to buyer only upon immediate payment to the bank.",
    "category": "Documentary Collection"
  },
  {
    "term": "Open Account (OA)",
    "code": "OA",
    "description": "Goods shipped and delivered before payment is due. High risk for seller; favoured by buyers.",
    "category": "Open Account"
  },
  {
    "term": "Open Account - Net 30/60/90",
    "code": "OA Net",
    "description": "Open account with agreed credit period of 30, 60, or 90 days after delivery.",
    "category": "Open Account"
  },
  {
    "term": "Consignment",
    "code": "-",
    "description": "Seller ships goods; payment made only after buyer sells the goods to end customers.",
    "category": "Open Account"
  },
  {
    "term": "Trade Credit",
    "code": "-",
    "description": "Seller extends credit allowing buyer to purchase now and pay later per agreed terms.",
    "category": "Trade Finance"
  },
  {
    "term": "Bank Guarantee (BG)",
    "code": "BG",
    "description": "Bank commits to pay seller if buyer fails to fulfil payment obligations.",
    "category": "Trade Finance"
  },
  {
    "term": "Factoring",
    "code": "-",
    "description": "Seller sells invoices to a third party (factor) at a discount for immediate cash.",
    "category": "Trade Finance"
  },
  {
    "term": "Forfaiting",
    "code": "-",
    "description": "Exporter sells medium/long-term receivables to a forfaiter at a discount, without recourse.",
    "category": "Trade Finance"
  },
  {
    "term": "Supply Chain Finance (SCF)",
    "code": "SCF",
    "description": "Buyer's bank pays supplier early; buyer repays bank later. Also called reverse factoring.",
    "category": "Trade Finance"
  },
  {
    "term": "Export Credit",
    "code": "-",
    "description": "Government-backed credit extended to foreign buyers to purchase exporter's goods.",
    "category": "Trade Finance"
  },
  {
    "term": "Deferred Payment",
    "code": "-",
    "description": "Payment postponed to a future agreed date, beyond normal credit terms.",
    "category": "Special Terms"
  },
  {
    "term": "Milestone-based Payment",
    "code": "-",
    "description": "Payment triggered upon completion of specific project milestones or deliverables.",
    "category": "Special Terms"
  },
  {
    "term": "Progress Payment",
    "code": "-",
    "description": "Incremental payments made as work or production progresses (common in construction).",
    "category": "Special Terms"
  },
  {
    "term": "Payment on Acceptance",
    "code": "-",
    "description": "Payment due after buyer inspects and formally accepts the goods or services.",
    "category": "Special Terms"
  },
  {
    "term": "Payment on Proof of Delivery (POD)",
    "code": "POD",
    "description": "Payment triggered when confirmed proof of delivery is received by buyer.",
    "category": "Special Terms"
  },
  {
    "term": "Installment Payment",
    "code": "EMI / Instalment",
    "description": "Total amount split into equal periodic payments over an agreed time frame.",
    "category": "Special Terms"
  },
  {
    "term": "Telegraphic Transfer (TT / Wire)",
    "code": "TT",
    "description": "Direct bank-to-bank electronic transfer. Fast and widely used in international trade.",
    "category": "Special Terms"
  },
  {
    "term": "Swift Payment",
    "code": "SWIFT",
    "description": "International payment via SWIFT network between banks, with a unique reference code.",
    "category": "Special Terms"
  },
  {
    "term": "Bill of Exchange (BoE)",
    "code": "BoE",
    "description": "Written order requiring buyer to pay a fixed amount on a specified date. Negotiable instrument.",
    "category": "Special Terms"
  },
  {
    "term": "Promissory Note",
    "code": "PN",
    "description": "Written promise by buyer to pay a specified amount on a future date.",
    "category": "Special Terms"
  }
];

interface PaymentTermSelectProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
}

// Category Badge Color Mapping
const BADGE_COLORS: Record<string, string> = {
  "Advance": "bg-emerald-100 text-emerald-700 border-emerald-200",
  "Net Terms": "bg-blue-100 text-blue-700 border-blue-200",
  "Letter of Credit": "bg-indigo-100 text-indigo-700 border-indigo-200",
  "Documentary Collection": "bg-amber-100 text-amber-700 border-amber-200",
  "Open Account": "bg-rose-100 text-rose-700 border-rose-200",
  "Trade Finance": "bg-purple-100 text-purple-700 border-purple-200",
  "Special Terms": "bg-sky-100 text-sky-700 border-sky-200",
};

export const PaymentTermSelect: React.FC<PaymentTermSelectProps> = ({
  value,
  onChange,
  disabled = false,
  className = "",
  compact = false,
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

  /* Close on outside click */
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const insidePortal = target.closest(".payment-term-portal-panel");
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
    return PAYMENT_TERMS_LIST.find((t) => t.term === value);
  }, [value]);

  const filtered = useMemo(() => {
    if (!search.trim()) return PAYMENT_TERMS_LIST;
    const term = search.toLowerCase();
    return PAYMENT_TERMS_LIST.filter(
      (t) =>
        t.term.toLowerCase().includes(term) ||
        t.code.toLowerCase().includes(term) ||
        t.category.toLowerCase().includes(term) ||
        t.description.toLowerCase().includes(term)
    );
  }, [search]);

  const select = (item: PaymentTermInfo) => {
    onChange(item.term);
    setOpen(false);
  };

  if (disabled) {
    return (
      <input
        type="text"
        readOnly
        value={value || ""}
        className={className}
      />
    );
  }

  const dropdownWidth = 560;
  const dropdownHeight = 380;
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
          <span className="flex items-center gap-2 min-w-0">
            <span className={`shrink-0 rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
              ${BADGE_COLORS[selected.category] ?? "bg-muted text-muted-foreground border-border"}`}>
              {selected.category}
            </span>
            <span className="truncate font-semibold text-foreground">{selected.term}</span>
          </span>
        ) : (
          <span className="text-muted-foreground/70">Select Payment Term...</span>
        )}
        <svg
          className={`shrink-0 h-3.5 w-3.5 text-muted-foreground/70 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {/* Dropdown Panel via Portal */}
      {open && createPortal(
        <div
          className="payment-term-portal-panel rounded-xl border border-border bg-card shadow-2xl flex flex-col text-foreground overflow-hidden"
          style={portalStyle}
        >
          {/* Header & Search */}
          <div className="bg-primary px-3.5 py-2.5 flex flex-col gap-2 shrink-0">
            <div className="flex items-center justify-between text-primary-foreground">
              <span className="text-caption font-bold uppercase tracking-wider">Select Payment Term</span>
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
              placeholder="Search by term, code, category, or description..."
              autoFocus
              className="w-full px-3 py-1.5 rounded-lg border-0 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>

          {/* List Columns Heading */}
          <div className="grid grid-cols-[140px_1fr_90px] gap-x-3 bg-muted border-b border-border px-4 py-1.5 text-caption font-bold uppercase tracking-widest text-muted-foreground/70 shrink-0">
            <span>Category / Code</span>
            <span>Payment Term & Description</span>
            <span className="text-right">Short Code</span>
          </div>

          {/* Items List */}
          <div className="flex-1 overflow-y-auto max-h-[300px]">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-body text-muted-foreground">No payment terms found</div>
            ) : (
              filtered.map((item) => {
                const isSelected = value === item.term;
                return (
                  <button
                    key={item.term}
                    type="button"
                    onClick={() => select(item)}
                    className={`
                      w-full text-left px-4 py-2.5 border-b border-border last:border-0
                      transition-colors flex flex-col gap-1
                      ${isSelected ? "bg-primary/5 border-l-4 border-l-primary" : "hover:bg-blue-50 border-l-4 border-l-transparent"}
                    `}
                  >
                    <div className="grid grid-cols-[140px_1fr_90px] gap-x-3 w-full items-start text-caption">
                      {/* Left: Category Badge */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-caption font-bold uppercase tracking-wide
                          ${BADGE_COLORS[item.category] ?? "bg-muted text-muted-foreground border-border"}`}>
                          {item.category}
                        </span>
                      </div>

                      {/* Middle: Term & Description */}
                      <div className="min-w-0">
                        <span className={`block font-semibold leading-tight ${isSelected ? "text-primary" : "text-foreground"}`}>
                          {item.term}
                        </span>
                        <span className="block text-caption text-muted-foreground mt-0.5 leading-snug">
                          {item.description}
                        </span>
                      </div>

                      {/* Right: Code */}
                      <span className="text-right font-mono text-caption font-bold text-muted-foreground">
                        {item.code !== "-" ? item.code : ""}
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

export default PaymentTermSelect;
