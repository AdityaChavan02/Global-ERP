/**
 * One spot on a Google map (the Maps Embed API: a framed Google page, free of charge, no Google script inside our app).
 * The key is a browser key that only works from this site's own addresses and only for this kind of map, so the
 * site's address is sent as the referrer.
 */
export default function SpotMap({ lat, lng, mapKey, className = "h-48" }: { lat: number; lng: number; mapKey?: string | null; className?: string }) {
  const at = `${lat.toFixed(6)},${lng.toFixed(6)}`;
  const box = `w-full overflow-hidden rounded-field border border-border ${className}`;
  if (!mapKey) {
    return (
      <div className={`flex items-center justify-center ${box}`}>
        <a className="text-caption text-primary underline" href={`https://www.google.com/maps/search/?api=1&query=${at}`} target="_blank" rel="noopener noreferrer">Open this spot in Google Maps</a>
      </div>
    );
  }
  return (
    <iframe
      title="Map of the location"
      className={box}
      loading="lazy"
      referrerPolicy="origin"
      allowFullScreen
      src={`https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(mapKey)}&q=${at}&zoom=18`}
    />
  );
}
