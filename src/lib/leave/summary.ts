/**
 * Зведення заявки перед підтвердженням.
 *
 * `AC-LEAVE-23` каже дослівно: працівник **відкриває зведення**, бачить
 * нагадування про довгу «Personal leave» — і лише після підтвердження заявка
 * створюється. Доти портал показував нагадування вже після створення записів,
 * тобто тоді, коли вирішувати було пізно (знайшов PM на прийманні релізу,
 * issue 117).
 *
 * Чернетка живе в httpOnly cookie, а не в адресі: у ній є коментар працівника,
 * а персональні дані в query-рядок не кладемо. Той самий прийом, що в помічника
 * календаря (`src/app/calendar/assistant/actions.ts`).
 */

/** Ім'я й життя cookie з чернеткою заявки. */
export const LEAVE_DRAFT_COOKIE = "leave-draft";
export const LEAVE_DRAFT_MAX_AGE = 15 * 60;

/** Межа розміру cookie: 4 КБ на пару ім'я-значення — обмеження браузерів. */
const MAX_ENCODED = 3500;

export type LeaveDraft = {
  readonly leaveType: string;
  readonly relationship: string | null;
  readonly comment: string | null;
  readonly dates: readonly string[];
  readonly positionIds: readonly string[];
  readonly substituteId: string | null;
  /** Текст нагадування PM — показуємо його у зведенні дослівно. */
  readonly reminder: string;
};

/** Чернетка → рядок cookie, або `null`, якщо вона завелика. */
export function encodeDraft(draft: LeaveDraft): string | null {
  const encoded = Buffer.from(JSON.stringify(draft), "utf8").toString("base64url");
  return encoded.length > MAX_ENCODED ? null : encoded;
}

/**
 * Рядок cookie → чернетка, або `null`, якщо його немає, він зіпсований чи не
 * схожий на чернетку. Жодного винятку назовні: cookie приходить від браузера,
 * тобто це дані, а не наш стан.
 */
export function decodeDraft(raw: string | undefined): LeaveDraft | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (typeof value !== "object" || value === null) return null;

    const draft = value as Record<string, unknown>;
    if (typeof draft.leaveType !== "string" || typeof draft.reminder !== "string") return null;
    if (!Array.isArray(draft.dates) || !draft.dates.every((d) => typeof d === "string")) return null;
    if (!Array.isArray(draft.positionIds) || !draft.positionIds.every((p) => typeof p === "string")) {
      return null;
    }

    return {
      leaveType: draft.leaveType,
      relationship: typeof draft.relationship === "string" ? draft.relationship : null,
      comment: typeof draft.comment === "string" ? draft.comment : null,
      dates: draft.dates as string[],
      positionIds: draft.positionIds as string[],
      substituteId: typeof draft.substituteId === "string" ? draft.substituteId : null,
      reminder: draft.reminder,
    };
  } catch {
    return null;
  }
}

/**
 * Чи показувати зведення перед створенням заявки.
 *
 * Зведення з'являється лише тоді, коли є що сказати до підтвердження — зараз
 * це нагадування про «Personal leave» від двох днів. Підтверджену заявку
 * (`confirmed`) пропускаємо далі без другого кола.
 */
export function needsSummary(reminder: string | null, confirmed: boolean): boolean {
  return Boolean(reminder) && !confirmed;
}
