/**
 * What is at a spot: nearby named businesses and the street address, from OpenStreetMap's free public services
 * (data © OpenStreetMap contributors, ODbL). Only the coordinates leave the server, never who was there.
 * Their usage rules: at most one request a second, a named client, light use. A failure just leaves the names empty.
 */
export interface Nearby { name: string; kind: string; meters: number }
export interface Place { name: string | null; address: string | null; nearby: Nearby[] }

const AGENT = "ClusterHR-attendance/1.0";
const KINDS = ["office", "shop", "amenity", "company", "industrial", "craft", "building", "man_made"];

let queue: Promise<unknown> = Promise.resolve();
function politely<T>(work: () => Promise<T>): Promise<T> {
    const next = queue.then(work, work);
    queue = next.then(() => new Promise((r) => setTimeout(r, 1100)), () => new Promise((r) => setTimeout(r, 1100)));
    return next;
}

const get = async (url: string, init?: RequestInit) => {
    const r = await fetch(url, { ...init, headers: { "User-Agent": AGENT, Accept: "application/json", ...(init?.headers ?? {}) }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`map service answered ${r.status}`);
    return r.json() as Promise<any>;
};

const meters = (a: number, b: number, c: number, d: number) => {
    const rad = (x: number) => (x * Math.PI) / 180;
    const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

async function around(lat: number, lng: number, radius: number): Promise<Nearby[]> {
    const query = `[out:json][timeout:5];nwr(around:${radius},${lat},${lng})[name];out center 30;`;
    const data = await politely(() => get("https://overpass-api.de/api/interpreter", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `data=${encodeURIComponent(query)}` }));
    const found: Nearby[] = [];
    for (const el of data.elements ?? []) {
        const tags = el.tags ?? {};
        const kind = KINDS.find((k) => tags[k]);
        if (!kind || tags.highway) continue;
        const at = el.center ?? el;
        found.push({ name: String(tags.name).slice(0, 120), kind: tags[kind] === "yes" ? kind : String(tags[kind]).replace(/_/g, " "), meters: Math.round(meters(lat, lng, at.lat, at.lon)) });
    }
    return found.sort((a, b) => a.meters - b.meters).slice(0, 5);
}

export async function placeAt(lat: number, lng: number): Promise<Place> {
    const [near, address] = await Promise.all([
        around(lat, lng, 40).catch(() => [] as Nearby[]),
        politely(() => get(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lng}`)).then((d) => (typeof d?.display_name === "string" ? d.display_name.slice(0, 300) : null)).catch(() => null),
    ]);
    return { name: near[0]?.name ?? null, address, nearby: near };
}
