"use client";

import { useState } from "react";
import { CalendarDays, Check, Clock3 } from "lucide-react";
import { PlatformIcon, platforms } from "./PlatformIcon";

const times = ["09:00", "12:30", "17:00"];

export function SchedulerPreview() {
  const [time, setTime] = useState("12:30");
  const [enabled, setEnabled] = useState<string[]>(["youtube", "instagram"]);
  function toggle(key: string) {
    setEnabled((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }
  return (
    <section
      className="app-frame schedule-preview"
      aria-labelledby="preview-heading"
    >
      <div className="preview-toolbar">
        <CalendarDays aria-hidden size={18} />
        <strong id="preview-heading">Try the scheduler</strong>
        <span>Draft preview</span>
      </div>
      <div className="preview-content">
        <fieldset className="time-picker">
          <legend>
            <Clock3 size={15} aria-hidden /> Local publish time
          </legend>
          {times.map((slot) => (
            <label key={slot}>
              <input
                name="preview-time"
                type="radio"
                value={slot}
                checked={time === slot}
                onChange={() => setTime(slot)}
              />
              <span>{slot}</span>
            </label>
          ))}
        </fieldset>
        <fieldset className="destination-picker">
          <legend>Destinations</legend>
          <div className="preview-lanes">
            {platforms.map(({ id, name }) => (
              <label
                key={id}
                className={
                  enabled.includes(id)
                    ? "preview-lane selected"
                    : "preview-lane"
                }
              >
                <input
                  type="checkbox"
                  checked={enabled.includes(id)}
                  onChange={() => toggle(id)}
                />
                <PlatformIcon id={id} />
                <strong>{name}</strong>
                <span className="preview-slot">
                  {enabled.includes(id) ? time : "—"}
                </span>
                {enabled.includes(id) && (
                  <Check size={15} className="lane-check" aria-hidden />
                )}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}
