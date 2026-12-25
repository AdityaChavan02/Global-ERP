/**
 * What is at a spot: the street address and named places next to it, from Google Maps (Geocoding API and Places
 * Nearby Search). Only the coordinates leave the server, never who was there.
 *
 * Google's terms do not allow these answers to be kept: they are shown when someone opens a punch and never saved.
 */
export interface Nearby { name: string; kind: string; meters: number }
export interface Place { address: string | null; nearby: Nearby[]; available: boolean }

const key = () => process.env.MAPS_SERVER_KEY || "";

const meters = (a: number, b: number, c: number, d: number) => {
    const rad = (x: number) => (x * Math.PI) / 180;
    const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const get = async (url: string, init?: RequestInit) => {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`Google Maps answered ${r.status}`);
    return r.json() as Promise<any>;
};

async function address(lat: number, lng: number): Promise<string | null> {
    const d = await get(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=en&region=in&key=${encodeURIComponent(key())}`);
    if (d.status !== "OK" && d.status !== "ZERO_RESULTS") throw new Error(`Google geocoding: ${d.status}`);
    return typeof d.results?.[0]?.formatted_address === "string" ? d.results[0].formatted_address.slice(0, 300) : null;
}

async function around(lat: number, lng: number): Promise<Nearby[]> {
    const d = await get("https://places.googleapis.com/v1/places:searchNearby", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key(), "X-Goog-FieldMask": "places.displayName,places.primaryTypeDisplayName,places.location" },
        body: JSON.stringify({ maxResultCount: 10, rankPreference: "DISTANCE", languageCode: "en", regionCode: "IN", locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 150 } } }),
    });
    return (d.places ?? []).map((p: any) => ({
        name: String(p.displayName?.text ?? "").slice(0, 120),
        kind: String(p.primaryTypeDisplayName?.text ?? "place").toLowerCase(),
        meters: p.location ? Math.round(meters(lat, lng, p.location.latitude, p.location.longitude)) : 0,
    })).filter((n: Nearby) => n.name);
}

export async function placeAt(lat: number, lng: number): Promise<Place> {
    if (!key()) return { address: null, nearby: [], available: false };
    const [a, n] = await Promise.allSettled([address(lat, lng), around(lat, lng)]);
    for (const r of [a, n]) if (r.status === "rejected") console.error("[maps]", (r.reason as Error)?.message);
    return {
        address: a.status === "fulfilled" ? a.value : null,
        nearby: n.status === "fulfilled" ? n.value : [],
        available: a.status === "fulfilled" || n.status === "fulfilled",
    };
}
