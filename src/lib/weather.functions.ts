import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const WMO_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Heavy freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Heavy freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Light showers",
  81: "Showers",
  82: "Heavy showers",
  85: "Light snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Heavy thunderstorm",
};

const inputSchema = z.object({
  postcode: z.string().trim().min(1).max(32),
});

export type WeatherResult =
  | {
      temp: number;
      condition: string;
      resolvedName: string;
    }
  | { error: string };

export const getWeatherForPostcode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input))
  .handler(async ({ data }): Promise<WeatherResult> => {
    const trimmed = data.postcode.trim();
    let latitude: number | null = null;
    let longitude: number | null = null;
    let name = trimmed;

    const ukPostcode = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
    try {
      if (ukPostcode.test(trimmed)) {
        const r = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(trimmed)}`);
        const j = await r.json();
        if (j?.status === 200 && j.result) {
          latitude = j.result.latitude;
          longitude = j.result.longitude;
          name = j.result.admin_district || j.result.parish || trimmed;
        }
      }
      if (latitude === null || longitude === null) {
        const r = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=1&language=en`,
        );
        const j = await r.json();
        if (j?.results?.length) {
          latitude = j.results[0].latitude;
          longitude = j.results[0].longitude;
          name = j.results[0].name;
        }
      }
      if (latitude === null || longitude === null) {
        return { error: "Location not found" };
      }
      const r = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`,
      );
      const j = await r.json();
      const cw = j?.current_weather;
      if (!cw || typeof cw.temperature !== "number") {
        return { error: "Weather unavailable" };
      }
      return {
        temp: Math.round(cw.temperature),
        condition: WMO_CODES[cw.weathercode] ?? "Unknown",
        resolvedName: name,
      };
    } catch (e) {
      console.error("[weather] lookup failed:", e);
      return { error: "Weather unavailable" };
    }
  });
