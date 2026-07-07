import { useQuery } from "@tanstack/react-query";
import { Cloud, Loader2, MapPin } from "lucide-react";
import { DashCard } from "@/components/DashCard";
import { callAuthedServerFn } from "@/lib/server-fn-auth";
import { getWeatherForPostcode, type WeatherResult } from "@/lib/weather.functions";
import { StatusSummary } from "./StatusSummary";
import { useRecentStats } from "../hooks/useRecentStats";

interface Props {
  postcode: string | null;
  locationName: string | null;
  onSetLocation: () => void;
  onLogToday?: () => void;
  todayLabel?: string | null;
}

export function WeatherCard({
  postcode,
  locationName,
  onSetLocation,
  onLogToday,
  todayLabel,
}: Props) {
  const enabled = !!postcode?.trim();
  const { buckets, total } = useRecentStats(enabled ? "prg_outdoor_feeling" : undefined);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["weather", postcode],
    queryFn: async (): Promise<WeatherResult | null> =>
      callAuthedServerFn(getWeatherForPostcode, {
        data: { postcode: postcode!.trim() },
      }),
    enabled,
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  if (!enabled) {
    return (
      <DashCard
        label="Weather"
        value="Not set"
        muted
        size="lg"
        icon={<MapPin className="h-3.5 w-3.5 text-baby-blue" />}
        accentBg="bg-baby-blue/15"
        subtitle="Add your home postcode to see the weather"
        onClick={onSetLocation}
      />
    );
  }

  const success = data && !("error" in data) ? data : null;
  const errorMsg = data && "error" in data ? data.error : isError ? "Weather unavailable" : null;
  const subtitleBase = success
    ? `${success.condition} · ${locationName || success.resolvedName}`
    : isLoading
      ? "Fetching current weather…"
      : errorMsg
        ? `${errorMsg}${locationName ? ` · ${locationName}` : ""}`
        : locationName || postcode || undefined;
  const subtitle = todayLabel
    ? `Today: ${todayLabel}`
    : onLogToday
      ? `${subtitleBase} · Tap to log`
      : subtitleBase;

  return (
    <DashCard
      label="Weather"
      size="lg"
      icon={
        isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-baby-blue" />
        ) : (
          <Cloud className="h-3.5 w-3.5 text-baby-blue" />
        )
      }
      accentBg="bg-baby-blue/15"
      value={isLoading ? "," : success ? `${success.temp}°C` : ","}
      muted={isLoading || !success}
      subtitle={subtitle}
      onClick={onLogToday}
      onEdit={onLogToday ? onSetLocation : undefined}
      footer={<StatusSummary buckets={buckets} total={total} />}
    />
  );
}
