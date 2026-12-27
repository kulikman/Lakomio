"use client";
import { useId, useRef, useState } from "react";
import { checkBookingDate } from "../inquiry";
import { field } from "./work-styles";

export function BookingDate({
  slug,
  today,
  label,
}: {
  slug: string;
  today: string;
  label: string;
}) {
  const id = useId();
  const sequence = useRef(0);
  const [message, setMessage] = useState("");
  return (
    <div>
      <label className="block">
        {label}
        <input
          className={field}
          type="date"
          name="eventDate"
          min={today}
          required
          aria-describedby={id}
          onChange={async (event) => {
            const value = event.currentTarget.value;
            const request = ++sequence.current;
            if (!value) {
              setMessage("");
              return;
            }
            setMessage("Проверяем дату…");
            const result = await checkBookingDate(slug, value).catch(() => ({
              message: "Не удалось проверить дату. При сохранении проверим её ещё раз.",
            }));
            if (request === sequence.current) setMessage(result.message);
          }}
        />
      </label>
      <p id={id} role="status" className="mt-2 text-sm font-normal">
        {message}
      </p>
    </div>
  );
}
