"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { FixtureSearchResult } from "@/lib/types";

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getThisWeekendDates(today: Date): { from: string; to: string } {
  const saturday = new Date(today);
  const day = saturday.getDay();
  const offset = day === 6 ? 0 : day === 0 ? 6 : 6 - day;
  saturday.setDate(saturday.getDate() + offset);

  const sunday = new Date(saturday);
  sunday.setDate(sunday.getDate() + 1);
  return {
    from: formatDateInput(saturday),
    to: formatDateInput(sunday),
  };
}

function formatDisplayDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(new Date(`${date}T12:00:00`));
}

function formatKickoff(kickoffUtc: string): string {
  const date = new Date(kickoffUtc);
  if (Number.isNaN(date.valueOf())) return "Time TBC";

  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(date);
}

function formatKickoffDate(kickoffUtc: string): string {
  const date = new Date(kickoffUtc);
  if (Number.isNaN(date.valueOf())) return "";

  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Europe/London",
  }).format(date);
}

function LocationIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <path d="M12 21s6-5.13 6-11a6 6 0 1 0-12 0c0 5.87 6 11 6 11Z" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <rect x="3" y="5" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 3v4M16 3v4M3 10h18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-5 w-5">
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4 shrink-0">
      <path d="M12 21s5-4.72 5-10a5 5 0 1 0-10 0c0 5.28 5 10 5 10Z" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="11" r="1.8" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export default function FixtureSearch() {
  const today = useMemo(() => new Date(), []);
  const todayValue = formatDateInput(today);
  const weekendDates = useMemo(() => getThisWeekendDates(today), [today]);
  const [postcode, setPostcode] = useState("");
  const [fromDate, setFromDate] = useState(weekendDates.from);
  const [toDate, setToDate] = useState(weekendDates.to);
  const [radius, setRadius] = useState(25);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [result, setResult] = useState<FixtureSearchResult | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isSearching && result) {
      resultsRef.current?.scrollIntoView({ block: "start" });
    }
  }, [isSearching, result]);

  function setToday() {
    setFromDate(todayValue);
    setToDate(todayValue);
  }

  function setThisWeekend() {
    setFromDate(weekendDates.from);
    setToDate(weekendDates.to);
  }

  async function useCurrentLocation() {
    setLocationMessage("");
    setError("");

    if (!navigator.geolocation) {
      setError("Location is not supported by this browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const params = new URLSearchParams({
            latitude: String(position.coords.latitude),
            longitude: String(position.coords.longitude),
          });
          const response = await fetch(`/api/location?${params.toString()}`);
          const body = (await response.json()) as
            | { postcode: string }
            | { error: string };

          if (!response.ok) {
            throw new Error(
              "error" in body
                ? body.error
                : "Could not find a postcode near your location.",
            );
          }

          if ("postcode" in body) {
            setPostcode(body.postcode);
            setLocationMessage(`Location found: ${body.postcode}`);
          }
        } catch (locationError) {
          setError(
            locationError instanceof Error
              ? locationError.message
              : "Could not determine a postcode from your location.",
          );
        } finally {
          setIsLocating(false);
        }
      },
      (positionError) => {
        setIsLocating(false);
        if (positionError.code === positionError.PERMISSION_DENIED) {
          setError("Location permission was denied. Enter a postcode instead.");
        } else {
          setError("Could not determine your current location.");
        }
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLocationMessage("");
    setHasSearched(true);

    if (!postcode.trim()) {
      setError("Enter a UK postcode to search.");
      return;
    }

    if (!fromDate) {
      setError("Choose a date or date range.");
      return;
    }

    if (toDate && toDate < fromDate) {
      setError("The end date cannot be before the start date.");
      return;
    }

    setIsSearching(true);
    setResult(null);

    try {
      const params = new URLSearchParams({
        postcode: postcode.trim(),
        from: fromDate,
        to: toDate || fromDate,
        radius: String(radius),
      });
      const response = await fetch(`/api/fixtures?${params.toString()}`);
      const body = (await response.json()) as
        | FixtureSearchResult
        | { error: string };

      if (!response.ok) {
        throw new Error(
          "error" in body
            ? body.error
            : "The fixture search could not be completed.",
        );
      }

      if ("fixtures" in body) {
        setResult(body);
      }
    } catch (searchError) {
      setError(
        searchError instanceof Error
          ? searchError.message
          : "The fixture search could not be completed.",
      );
    } finally {
      setIsSearching(false);
    }
  }

  const weekendSelected =
    fromDate === weekendDates.from && toDate === weekendDates.to;

  return (
    <main className="min-h-screen">
      <header className="border-b border-[#dfe5df] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <a
            href="#main-search"
            className="flex items-center gap-2 rounded-md text-[#173725] outline-none focus-visible:ring-2 focus-visible:ring-[#176b45] focus-visible:ring-offset-4"
            aria-label="Non-League Near Me home"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#176b45] text-sm font-bold text-white">
              NL
            </span>
            <span className="font-semibold tracking-tight">
              Non-League Near Me
            </span>
          </a>
        </div>
      </header>

      <section id="main-search" className="mx-auto max-w-6xl px-5 pb-14 pt-8 sm:px-8 sm:pt-12">
        <div className="mb-7 max-w-2xl">
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.16em] text-[#176b45]">
            Find a match nearby
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-[#17211b] sm:text-5xl">
            Football, closer to home.
          </h1>
          <p className="mt-3 text-base leading-7 text-[#667268]">
            Discover upcoming non-league fixtures around your postcode.
          </p>
        </div>

        <form
          onSubmit={search}
          className="rounded-3xl border border-[#dde5de] bg-white p-5 shadow-[0_16px_50px_rgba(30,54,39,0.08)] sm:p-7"
          noValidate
        >
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div>
              <label htmlFor="postcode" className="mb-2 block text-sm font-semibold text-[#29352e]">
                Postcode
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#667268]">
                  <LocationIcon />
                </span>
                <input
                  id="postcode"
                  name="postcode"
                  value={postcode}
                  onChange={(event) => setPostcode(event.target.value)}
                  placeholder="e.g. SW1A 1AA"
                  autoComplete="postal-code"
                  aria-describedby="location-message postcode-hint"
                  className="h-14 w-full rounded-xl border border-[#ccd7cf] bg-[#fbfcfa] pl-12 pr-4 text-lg font-semibold uppercase tracking-wide outline-none transition placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-[#929b94] focus:border-[#176b45] focus:ring-4 focus:ring-[#176b45]/10"
                />
              </div>
              <div className="mt-2 flex min-h-9 items-center justify-between gap-3">
                <p id="postcode-hint" className="text-xs text-[#7a867d]">
                  UK postcode
                </p>
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  disabled={isLocating}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[#176b45] outline-none hover:bg-[#edf5ef] disabled:cursor-wait disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#176b45]"
                >
                  <LocationIcon />
                  {isLocating ? "Locating..." : "Use my location"}
                </button>
              </div>
              <p id="location-message" className="sr-only" aria-live="polite">
                {locationMessage}
              </p>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-[#29352e]">
                Match dates
              </legend>
              <div className="mb-3 flex gap-2">
                <button
                  type="button"
                  onClick={setToday}
                  aria-pressed={fromDate === todayValue && toDate === todayValue}
                  className={`min-h-9 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#176b45] ${
                    fromDate === todayValue && toDate === todayValue
                      ? "bg-[#176b45] text-white"
                      : "border border-[#ccd7cf] bg-white text-[#465247] hover:bg-[#f2f5f2]"
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={setThisWeekend}
                  aria-pressed={weekendSelected}
                  className={`min-h-9 rounded-full px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#176b45] ${
                    weekendSelected
                      ? "bg-[#176b45] text-white"
                      : "border border-[#ccd7cf] bg-white text-[#465247] hover:bg-[#f2f5f2]"
                  }`}
                >
                  This weekend
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="from-date" className="mb-1 block text-xs font-semibold text-[#667268]">
                    From
                  </label>
                  <input
                    id="from-date"
                    type="date"
                    value={fromDate}
                    onChange={(event) => setFromDate(event.target.value)}
                    className="h-12 w-full rounded-xl border border-[#ccd7cf] bg-[#fbfcfa] px-3 text-sm outline-none focus:border-[#176b45] focus:ring-4 focus:ring-[#176b45]/10"
                  />
                </div>
                <div>
                  <label htmlFor="to-date" className="mb-1 block text-xs font-semibold text-[#667268]">
                    To
                  </label>
                  <input
                    id="to-date"
                    type="date"
                    min={fromDate}
                    value={toDate}
                    onChange={(event) => setToDate(event.target.value)}
                    className="h-12 w-full rounded-xl border border-[#ccd7cf] bg-[#fbfcfa] px-3 text-sm outline-none focus:border-[#176b45] focus:ring-4 focus:ring-[#176b45]/10"
                  />
                </div>
              </div>
            </fieldset>
          </div>

          <div className="mt-6 border-t border-[#edf0ed] pt-6">
            <div className="grid items-end gap-5 sm:grid-cols-[1fr_auto]">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="radius" className="text-sm font-semibold text-[#29352e]">
                    Search radius
                  </label>
                  <output htmlFor="radius" className="rounded-md bg-[#eef5f0] px-2 py-1 text-sm font-bold text-[#176b45]">
                    {radius} miles
                  </output>
                </div>
                <input
                  id="radius"
                  type="range"
                  min="5"
                  max="100"
                  step="5"
                  value={radius}
                  onChange={(event) => setRadius(Number(event.target.value))}
                  className="h-2 w-full cursor-pointer"
                />
                <div className="mt-1 flex justify-between text-xs text-[#8a958d]">
                  <span>5 mi</span>
                  <span>100 mi</span>
                </div>
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#176b45] px-7 text-base font-bold text-white shadow-[0_10px_24px_rgba(23,107,69,0.22)] outline-none transition hover:bg-[#125938] disabled:cursor-wait disabled:opacity-70 sm:w-auto focus-visible:ring-4 focus-visible:ring-[#176b45]/25"
              >
                {isSearching ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                    Searching
                  </>
                ) : (
                  <>
                    <SearchIcon />
                    Search fixtures
                  </>
                )}
              </button>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-[#efc4bd] bg-[#fff7f5] px-4 py-3 text-sm font-semibold text-[#96382b]"
            >
              {error}
            </div>
          ) : null}
        </form>
      </section>

      <section
        ref={resultsRef}
        className="mx-auto max-w-6xl px-5 pb-16 sm:px-8"
        aria-live="polite"
      >
        {isSearching ? (
          <div>
            <div className="mb-4 h-6 w-44 animate-pulse rounded bg-[#dfe6df]" />
            <div className="grid gap-4">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-2xl border border-[#e2e7e2] bg-white" />
              ))}
            </div>
          </div>
        ) : result ? (
          result.fixtures.length > 0 ? (
            <div>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#176b45]">
                    {formatDisplayDate(result.search.from)}
                    {result.search.to !== result.search.from
                      ? ` to ${formatDisplayDate(result.search.to)}`
                      : ""}
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-[#17211b]">
                    {result.fixtures.length} {result.fixtures.length === 1 ? "fixture" : "fixtures"} found
                  </h2>
                </div>
                <p className="text-sm text-[#667268]">
                  Within {result.search.radiusMiles} miles of {result.search.postcode}
                </p>
              </div>

              <div className="grid gap-4">
                {result.fixtures.map((fixture) => (
                  <article
                    key={fixture.id}
                    className="rounded-2xl border border-[#dde5de] bg-white p-5 shadow-[0_8px_28px_rgba(30,54,39,0.055)] sm:p-6"
                  >
                    <div className="grid gap-5 sm:grid-cols-[92px_1fr] sm:items-center">
                      <div className="flex items-center justify-between rounded-xl bg-[#edf5ef] px-4 py-3 text-center sm:block">
                        <p className="text-xs font-bold uppercase tracking-wide text-[#176b45]">
                          {formatKickoffDate(fixture.kickoffUtc)}
                        </p>
                        <p className="mt-1 text-2xl font-bold text-[#173725]">
                          {formatKickoff(fixture.kickoffUtc)}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="mb-2 text-xs font-bold uppercase tracking-[0.12em] text-[#7b887e]">
                          {fixture.competition}
                        </p>
                        <h3 className="text-xl font-bold leading-tight text-[#17211b] sm:text-2xl">
                          {fixture.homeTeam.name}
                          <span className="mx-2 text-[#97a29a]">vs</span>
                          {fixture.awayTeam.name}
                        </h3>
                        {fixture.ground ? (
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#667268]">
                            <a
                              href={fixture.ground.groundUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-md font-semibold text-[#176b45] underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-[#176b45]"
                            >
                              <PinIcon />
                              {fixture.ground.groundName}
                            </a>
                            {fixture.distanceMiles !== null ? (
                              <span>{fixture.distanceMiles.toFixed(1)} miles away</span>
                            ) : null}
                          </div>
                        ) : (
                          <p className="mt-3 text-sm text-[#667268]">Ground details unavailable</p>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-[#ccd7cf] bg-white px-6 py-14 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#edf5ef] text-[#176b45]">
                <CalendarIcon />
              </div>
              <h2 className="mt-4 text-xl font-bold text-[#17211b]">No fixtures found</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#667268]">
                Try a wider radius or a different date range.
              </p>
            </div>
          )
        ) : hasSearched ? null : (
          <div className="border-t border-[#e5eae5] pt-8 text-center text-sm text-[#7a867d]">
            Enter your postcode and choose a date to get started.
          </div>
        )}
      </section>
    </main>
  );
}
