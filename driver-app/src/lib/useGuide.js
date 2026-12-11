// Voice during the trip, and the reminder to end it
import { useEffect, useState } from "react";
import { announcement, roundDone } from "./progress";
import { say } from "./voice";
import { t } from "./strings";

const SETTLE_MS = 1500; // the first position and the server's answer come close together
const REMIND_MS = 3 * 60 * 1000;

/** Returns true when the driver has to be reminded to end the trip */
export function useGuide(trip, stops, progress) {
  const next = announcement(stops, progress, trip?.session);
  const id = next && `${next.key}|${progress.at >= 0 ? progress.at : progress.next}`;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => say(t(next.key, { stop: next.stop })), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = !!trip && roundDone(stops, progress);
  const [remind, setRemind] = useState(false);
  useEffect(() => {
    setRemind(false);
    if (!done) return;
    const timer = setInterval(() => {
      setRemind(true);
      say(t("say_remind"));
    }, REMIND_MS);
    return () => clearInterval(timer);
  }, [done]);
  return remind;
}
