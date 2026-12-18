const formatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Vancouver",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function routeDay(value: string | Date) {
  // Local form values already describe a BC appointment.
  if (typeof value === "string" && !/(Z|[+-]\d\d:?\d\d)$/i.test(value))
    return value.slice(0, 10);
  const d = new Date(value);
  return Number.isFinite(+d) ? formatter.format(d) : "";
}
export function stopLocation(b?: {
  lat?: number;
  lng?: number;
  address?: string;
  city?: string;
}) {
  if (!b) return "";
  if (
    Number.isFinite(b.lat) &&
    Number.isFinite(b.lng) &&
    Math.abs(b.lat!) <= 90 &&
    Math.abs(b.lng!) <= 180 &&
    (b.lat || b.lng)
  )
    return b.lat + "," + b.lng;
  return b.address?.trim()
    ? [b.address.trim(), b.city?.trim(), "BC", "Canada"]
        .filter(Boolean)
        .join(", ")
    : "";
}
// Mobile Maps supports three intermediate waypoints. Reuse each segment's end.
export function directions(stops: string[]) {
  if (!stops.length || stops.some((x) => !x)) return [];
  const links: string[] = [];
  let start = 0;
  do {
    let end = Math.min(start + 4, stops.length - 1);
    for (;;) {
      const q = new URLSearchParams({
        api: "1",
        travelmode: "driving",
        destination: stops[end],
      });
      if (end > start) q.set("origin", stops[start]);
      if (end > start + 1)
        q.set("waypoints", stops.slice(start + 1, end).join("|"));
      const url = "https://www.google.com/maps/dir/?" + q;
      if (url.length <= 2048) {
        links.push(url);
        break;
      }
      if (end <= start + 1) return [];
      end--;
    }
    start = end;
  } while (start < stops.length - 1);
  return links;
}
