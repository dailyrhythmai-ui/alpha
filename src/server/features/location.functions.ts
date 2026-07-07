import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const lookupSchema = z.object({ query: z.string().trim().min(2).max(120) });

type PostcodesIoResult = {
  postcode?: string;
  admin_district?: string | null;
  parish?: string | null;
  region?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

type NominatimPlace = {
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    county?: string;
    country?: string;
    postcode?: string;
  };
};

function friendlyUkName(result: PostcodesIoResult) {
  const district = result.admin_district?.trim();
  const parish = result.parish?.trim();
  const isUnparished = parish ? /unparished/i.test(parish) : false;
  return (
    district ||
    (parish && !isUnparished ? parish : null) ||
    result.region ||
    result.country ||
    "United Kingdom"
  );
}

function friendlyPlaceName(place: NominatimPlace) {
  const address = place.address ?? {};
  return (
    [
      address.city ?? address.town ?? address.village ?? address.suburb,
      address.county,
      address.country,
    ]
      .filter(Boolean)
      .slice(0, 2)
      .join(", ") ||
    place.display_name?.split(",").slice(0, 2).join(",").trim() ||
    "Location found"
  );
}

export const lookupPostcode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => lookupSchema.parse(input))
  .handler(async ({ data }) => {
    const query = data.query.trim();
    const compact = encodeURIComponent(query.replace(/\s+/g, ""));

    try {
      const postcodeResponse = await fetch(`https://api.postcodes.io/postcodes/${compact}`);
      if (postcodeResponse.ok) {
        const body = (await postcodeResponse.json()) as { result?: PostcodesIoResult };
        if (body.result) {
          return {
            postcode: body.result.postcode ?? query.toUpperCase(),
            placeName: friendlyUkName(body.result),
            latitude: body.result.latitude ?? null,
            longitude: body.result.longitude ?? null,
            country: body.result.country ?? "United Kingdom",
          };
        }
      }
    } catch (error) {
      console.error("Postcode lookup failed", error);
    }

    const placeResponse = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`,
      {
        headers: { "User-Agent": "DailyRhythm/1.0" },
      },
    );
    if (!placeResponse.ok) throw new Error("We couldn't look up that location right now.");
    const places = (await placeResponse.json()) as NominatimPlace[];
    const place = places[0];
    if (!place) throw new Error("No matching location found.");
    return {
      postcode: place.address?.postcode ?? query.toUpperCase(),
      placeName: friendlyPlaceName(place),
      latitude: place.lat ? Number(place.lat) : null,
      longitude: place.lon ? Number(place.lon) : null,
      country: place.address?.country ?? null,
    };
  });
