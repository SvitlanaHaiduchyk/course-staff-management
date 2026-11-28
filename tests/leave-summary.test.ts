/**
 * Зведення заявки перед підтвердженням — `src/lib/leave/summary.ts`.
 *
 * Знайшов PM на прийманні релізу (issue 117): нагадування про довгу
 * «Personal leave» показувалося вже ПІСЛЯ створення записів, тобто тоді, коли
 * вирішувати було пізно, а зведення не було взагалі.
 *
 * Тут перевіряємо рішення «чи показувати зведення» і чернетку, яка переживає
 * перехід між двома кроками. Саму межу 2.00 дня перевіряє
 * `tests/leave-balance.test.ts`.
 */

import { describe, expect, it } from "vitest";

import { LONG_PERSONAL_LEAVE_REMINDER } from "@/lib/leave/balance";
import { type LeaveDraft, decodeDraft, encodeDraft, needsSummary } from "@/lib/leave/summary";

const draft: LeaveDraft = {
  leaveType: "personal",
  relationship: null,
  comment: "Family matters",
  dates: ["2026-12-07", "2026-12-08"],
  positionIds: ["pos-main"],
  substituteId: null,
  reminder: LONG_PERSONAL_LEAVE_REMINDER,
};

describe("чи показувати зведення", () => {
  it("AC-LEAVE-23: заявка з нагадуванням спершу показує зведення, а не створює записи", () => {
    expect(needsSummary(LONG_PERSONAL_LEAVE_REMINDER, false)).toBe(true);
  });

  it("AC-LEAVE-23: після підтвердження зведення вдруге не показуємо", () => {
    // Інакше підтвердження крутилося б по колу й заявка не створилася б ніколи.
    expect(needsSummary(LONG_PERSONAL_LEAVE_REMINDER, true)).toBe(false);
  });

  it("AC-LEAVE-24: без нагадування зведення не з'являється", () => {
    expect(needsSummary(null, false)).toBe(false);
  });
});

describe("чернетка заявки", () => {
  it("AC-LEAVE-23: переживає перехід до зведення без втрат", () => {
    const encoded = encodeDraft(draft);
    expect(encoded).not.toBeNull();
    expect(decodeDraft(encoded!)).toEqual(draft);
  });

  it("зіпсована cookie не валить сторінку", () => {
    // Значення приходить від браузера, тобто це дані, а не наш стан.
    expect(decodeDraft(undefined)).toBeNull();
    expect(decodeDraft("не base64")).toBeNull();
    expect(decodeDraft(Buffer.from('{"leaveType":1}', "utf8").toString("base64url"))).toBeNull();
  });

  it("завеликий коментар у cookie не вміщається — і ми це бачимо", () => {
    // 4 КБ — межа браузера на cookie; мовчки обрізати чернетку не можна.
    const huge = { ...draft, comment: "я".repeat(4000) };
    expect(encodeDraft(huge)).toBeNull();
  });
});
