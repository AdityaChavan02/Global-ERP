import { useId } from "react";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { COMMON_CITIES, INDIAN_STATES, sanitize, problemOf } from "../../utils/fieldKinds";

export interface AddressParts { line: string; city: string; state: string; pincode: string }

/** Known places from the company's own records, to suggest as you type. */
export interface PlaceOptions { cities: string[]; states: string[]; pinsByCity: Record<string, string[]> }

/**
 * An address in parts: the line, then city, state and pin code, each picked from a list or typed in. The parts are
 * joined into one proper address when saved ("12 Made Up Road, Pune, Maharashtra - 411001").
 */
export function AddressFields({ value, onChange, places, disabled }: { value: AddressParts; onChange: (v: AddressParts) => void; places?: PlaceOptions; disabled?: boolean }) {
  const id = useId();
  const cities = [...new Set([...(places?.cities ?? []), ...COMMON_CITIES])].sort((a, b) => a.localeCompare(b));
  const states = [...new Set([...(places?.states ?? []), ...INDIAN_STATES])].sort((a, b) => a.localeCompare(b));
  const pins = places?.pinsByCity?.[value.city.trim().toLowerCase()] ?? [];
  const set = (k: keyof AddressParts, v: string) => onChange({ ...value, [k]: v });
  const pinProblem = problemOf("pincode", value.pincode);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <Label className="text-label">Address line</Label>
        <Input value={value.line} disabled={disabled} placeholder="House / flat, street, area" onChange={(e) => set("line", e.target.value)} />
      </div>
      <div>
        <Label className="text-label">City</Label>
        <Input list={`${id}-c`} value={value.city} disabled={disabled} placeholder="Choose or type" onChange={(e) => set("city", e.target.value)} />
        <datalist id={`${id}-c`}>{cities.map((c) => <option key={c} value={c} />)}</datalist>
      </div>
      <div>
        <Label className="text-label">State</Label>
        <Input list={`${id}-s`} value={value.state} disabled={disabled} placeholder="Choose or type" onChange={(e) => set("state", e.target.value)} />
        <datalist id={`${id}-s`}>{states.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      <div>
        <Label className="text-label">Pin code</Label>
        <Input list={`${id}-p`} inputMode="numeric" value={value.pincode} disabled={disabled} placeholder="6 digits" onChange={(e) => set("pincode", sanitize("pincode", e.target.value))} />
        <datalist id={`${id}-p`}>{pins.map((p) => <option key={p} value={p} />)}</datalist>
        {pinProblem && <p className="mt-1 text-caption text-crit">Pin code: {pinProblem}</p>}
      </div>
    </div>
  );
}

/** Joins the parts the same way the server does, for showing the result. */
export function joinAddress(p: AddressParts): string {
  const tail = [p.city.trim(), p.state.trim()].filter(Boolean).join(", ");
  const head = [p.line.trim(), tail].filter(Boolean).join(", ");
  return p.pincode.trim() ? `${head}${head ? " - " : ""}${p.pincode.trim()}` : head;
}
