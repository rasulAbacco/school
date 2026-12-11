// Who gets on or off, stop by stop
import { useEffect, useRef } from "react";
import { ArrowLeft, Check, X } from "lucide-react";
import { isWaiting, markStudent, statusOf, useSafety } from "../lib/safety";
import { t } from "../lib/strings";

/** Still to be marked? A child whose parent said "not coming" is not missing. */
export const isOpen = (safety, s) => !statusOf(safety, s) && !s.notComing;

export const presentStatus = (session) => (session === "DROP" ? "DROPPED" : "BOARDED");

/** [{ id, name, students }] in travel order; stops without a map position come last */
export function studentsByStop(route) {
  const groups = (route?.stops || []).filter((s) => !s.isSchool).map((s) => ({ id: s.stopId, name: s.name, students: [] }));
  for (const student of route?.students || []) {
    let group = groups.find((g) => g.id === student.stopId);
    if (!group) groups.push((group = { id: student.stopId, name: student.stopName, students: [] }));
    group.students.push(student);
  }
  return groups.filter((g) => g.students.length);
}

function Choice({ on, tone, icon: Icon, label, name, onClick }) {
  const color = on ? (tone === "ok" ? "border-ok bg-ok text-white" : "border-bad bg-bad text-white") : "border-line bg-white text-ink active:bg-paper";
  return (
    <button type="button" aria-pressed={on} aria-label={`${name}: ${label}`} onClick={onClick} className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-xl border-2 px-2 text-base font-bold ${color}`}>
      <Icon size={20} strokeWidth={3} aria-hidden /> {label}
    </button>
  );
}

export default function Students({ trip, route, stopId, atStop, online, onClose }) {
  const safety = useSafety();
  const focus = useRef(null);
  const present = presentStatus(trip.session);
  const groups = studentsByStop(route);
  useEffect(() => {
    focus.current?.scrollIntoView(); // returns a value in new browsers: do not pass it on
  }, []);

  return (
    <div className="fixed inset-0 z-20 flex flex-col bg-paper" role="dialog" aria-modal="true" aria-label={t("students")}>
      <header className="safe-top bg-ink px-3 pb-3 text-white">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t("back")} onClick={onClose} className="flex size-12 shrink-0 items-center justify-center rounded-full">
            <ArrowLeft size={26} />
          </button>
          <div>
            <h2 className="m-0 text-2xl font-extrabold">{t("students")}</h2>
            <p className="m-0 text-sm text-white/80">{t(online ? "marksNote" : "marksOffline")}</p>
          </div>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
        {!groups.length && <p className="mt-8 text-center text-lg text-mute">{t("noStudents")}</p>}
        {groups.map((g) => {
          const open = g.students.filter((s) => isOpen(safety, s));
          return (
            <section key={g.id} ref={g.id === stopId ? focus : null} className="pt-5">
              <div className="mb-2 flex min-h-12 items-center justify-between gap-3">
                <h3 className="m-0 text-xl font-extrabold wrap-anywhere">
                  {g.name}
                  {g.id === stopId && <span className="ml-2 rounded-md bg-bus px-2 py-0.5 align-middle text-sm">{t(atStop ? "thisStop" : "nextStop")}</span>}
                </h3>
                {open.length > 1 && (
                  <button type="button" onClick={() => open.forEach((s) => markStudent(trip.id, s, present))} className="min-h-12 shrink-0 rounded-xl px-3 text-base font-bold text-ok active:bg-white">
                    {t(`all_${present}`)}
                  </button>
                )}
              </div>
              <ul className="m-0 grid list-none gap-2.5 p-0">
                {g.students.map((s) => {
                  const status = statusOf(safety, s);
                  return (
                    <li key={s.id} className="rounded-2xl bg-white p-3.5">
                      <p className="m-0 mb-2.5 flex items-baseline justify-between gap-3 text-lg font-bold">
                        <span className="min-w-0 wrap-anywhere">{s.name}</span>
                        {isWaiting(safety, s.id) && !online && <span className="shrink-0 text-sm font-semibold text-warn">{t("waiting")}</span>}
                      </p>
                      {s.notComing && !status && <p className="mt-0 mb-2.5 text-base font-bold text-warn">{t("notComing")}</p>}
                      <div className="flex gap-2.5">
                        <Choice tone="ok" icon={Check} on={status === present} label={t(present)} name={s.name} onClick={() => markStudent(trip.id, s, present)} />
                        <Choice tone="bad" icon={X} on={status === "ABSENT"} label={t(`ABSENT_${trip.session}`)} name={s.name} onClick={() => markStudent(trip.id, s, "ABSENT")} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
