// Stops, road line and progress of the running trip
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { load, save } from "./store";
import { openTripSafety } from "./safety";
import { START, advance, furthest } from "./progress";

const RETRY_MS = 20000;
const REFRESH_MS = 60000; // a parent may say "not coming" during the trip

export function useTripRoute(trip, fix, online) {
  const tripId = trip?.id;
  const [route, setRoute] = useState(null); // { tripId, name, stops, line }
  const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState(START);
  const complete = useRef(false);
  const fetched = useRef(0);

  const fetchRoute = useCallback(async () => {
    try {
      const { data } = await api("GET", "/trip/route");
      if (data.tripId !== tripId) return;
      const { progress: seen, alert, ...rest } = data;
      openTripSafety(tripId, alert);
      complete.current = !!rest.line || rest.stops.length < 2;
      fetched.current = Date.now();
      setRoute((old) => {
        const now = { ...rest, line: rest.line || old?.line || null };
        // Unchanged parts stay the same objects, so the map does not draw them again
        for (const k of ["stops", "line", "students"])
          if (old && JSON.stringify(old[k]) === JSON.stringify(now[k])) now[k] = old[k];
        return now;
      });
      setProgress((p) => furthest(p, seen));
      setFailed(false);
      save("tripRoute", rest);
    } catch {
      setFailed(true); // the map still shows the bus
    }
  }, [tripId]);

  useEffect(() => {
    if (!tripId) return;
    complete.current = false;
    openTripSafety(tripId);
    let closed = false;
    (async () => {
      const [r, p] = [await load("tripRoute"), await load("tripProgress")];
      if (closed) return;
      if (r?.tripId === tripId) setRoute((now) => now || r);
      if (p?.tripId === tripId) setProgress((now) => furthest(now, p));
    })();
    return () => {
      closed = true;
    };
  }, [tripId]);

  // Ask again until the stops and the road line are here
  useEffect(() => {
    if (!tripId || !online) return;
    fetchRoute();
    const id = setInterval(
      () => (complete.current && Date.now() - fetched.current < REFRESH_MS - 1000) || fetchRoute(),
      RETRY_MS,
    );
    return () => clearInterval(id);
  }, [tripId, online, fetchRoute]);

  // The app was in the background: the server may know stops we did not see
  useEffect(() => {
    const onShow = () => document.visibilityState === "visible" && fetchRoute();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [fetchRoute]);

  const stops = route?.stops;
  useEffect(() => {
    if (fix && stops?.length) setProgress((p) => advance(p, fix, stops));
  }, [fix, stops]);
  useEffect(() => {
    if (tripId && progress !== START) save("tripProgress", { tripId, ...progress });
  }, [tripId, progress]);

  return { route, failed, progress };
}
