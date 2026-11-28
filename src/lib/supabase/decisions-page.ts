import type { SupabaseClient } from "@supabase/supabase-js";

import type { ApprovedRecord } from "@/components/cancellations-card";
import {
  dayShare,
  exceedsBalance,
  managerSplitWarning,
  schoolYearOf,
  suggestedSplit,
} from "@/lib/leave/balance";
import { minutesInsideBlocks, scheduleFor } from "@/lib/leave/schedule";
import { todayInKyiv } from "@/lib/leave/today";

import type { Database } from "./database.types";

type Client = SupabaseClient<Database>;

/**
 * Дані сторінки «Awaiting decision» одним місцем: записи на розгляді,
 * попередження про поділ, історія рішень, погоджені записи для скасування й
 * заміни на них.
 *
 * Винесено зі сторінки: разом із двома таблицями вона стала найскладнішою
 * функцією застосунку, і ворота `fallow` на цьому червоніли. Жодного фільтра
 * «лише своє» тут немає свідомо — чужого не віддають політики RLS.
 */
export async function loadDecisionsPage(supabase: Client, viewerId: string, role: string) {
  // RLS: менеджер бачить лише записи своїх посад, адміністратор — усі.
  const { data: awaiting } = await supabase
    .from("leave_records")
    .select(
      `id, on_date, starts_at, ends_at, status, position_id, substitute_id,
       positions(kind, job_title, employee_id,
                 profiles!positions_employee_id_fkey(full_name, email),
                 schedule_blocks(weekday, starts_at, ends_at)),
       leave_requests(leave_type, comment, employee_id)`,
    )
    .eq("status", "awaiting")
    .order("on_date");

  // AC-SUBST-02, AC-SUBST-08: менеджер має бачити заміну на записі й позначку
  // підвищення. Політики positions_select_substitute_of_decided_record і
  // profiles_select_substitute_of_decided_record віддають йому саме цих людей.
  const substituteIds = [
    ...new Set(
      (awaiting ?? []).map((r) => r.substitute_id).filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: substitutePeople } = substituteIds.length
    ? await supabase.from("profiles").select("id, email").in("id", substituteIds)
    : { data: [] };

  const { data: substitutePositions } = substituteIds.length
    ? await supabase
        .from("positions")
        .select("employee_id, job_title, kind")
        .in("employee_id", substituteIds)
        .eq("kind", "main")
    : { data: [] };

  const substituteEmail = new Map((substitutePeople ?? []).map((p) => [p.id, p.email ?? ""]));
  const substituteJobTitle = new Map(
    (substitutePositions ?? []).map((p) => [p.employee_id, p.job_title]),
  );

  // AC-DECIDE-11, AC-DECIDE-15: власні рішення цієї людини — її «History».
  const { data: history } = await supabase
    .from("leave_decisions")
    .select(
      `id, decision, comment, decided_at,
       leave_records(on_date, starts_at, ends_at,
                     positions(job_title, profiles!positions_employee_id_fkey(full_name)))`,
    )
    .eq("decided_by", viewerId)
    .order("decided_at", { ascending: false });

  // Зріз WS11: погоджені записи, які ще можна скасувати (AC-CANCEL-08), і
  // відкриті запити працівників (AC-CANCEL-01). RLS віддає лише записи своїх
  // посад; фільтра за менеджером тут свідомо немає.
  const { data: approved } = await supabase
    .from("leave_records")
    .select(
      `id, on_date, starts_at, ends_at, status,
       positions(job_title, employee_id,
                 profiles!positions_employee_id_fkey(full_name, email)),
       leave_requests(leave_type, employee_id)`,
    )
    .eq("status", "approved")
    .order("on_date");

  const { data: openCancellations } = await supabase
    .from("leave_cancellations")
    .select("record_id, reason, decision")
    .is("decision", null);

  const cancellationByRecord = new Map(
    (openCancellations ?? []).map((c) => [c.record_id, c.reason]),
  );

  // AC-DECIDE-18 діє й тут: власний запис менеджера скасовує адміністратор.
  //
  // Межа за датою — лише для скасування менеджером наперед. Записи з ВІДКРИТИМ
  // запитом лишаються в списку, навіть коли їхня дата вже минула: інакше
  // 28 листопада зник би запит, поданий на 27-ме, і менеджер не мав би чим його
  // вирішити (знайшло рев'ю CodeRabbit на PR 112).
  const today = todayInKyiv();
  const cancellable = (approved ?? []).filter(
    (r) =>
      (role === "admin" || r.leave_requests?.employee_id !== viewerId) &&
      (r.on_date >= today || cancellationByRecord.has(r.id)),
  );

  // AC-DECIDE-18: власні записи менеджера вирішує лише адміністратор, тож
  // кнопок на них не показуємо. Відмову з текстом PM дає дія й база.
  const decidable = (awaiting ?? []).filter(
    (r) => role === "admin" || r.leave_requests?.employee_id !== viewerId,
  );

  // AC-BALANCE-09, AC-BALANCE-14: попередження з підказаним поділом, за
  // залишком на МОМЕНТ, коли менеджер відкриває список.
  //
  // Знаменник частки дня — усі робочі хвилини працівника за всіма посадами,
  // і їх віддає функція `working_minutes_on`: читати чужі розклади менеджер
  // не може, а одне число — може.
  const employees = [...new Set(decidable.map((r) => r.positions?.employee_id ?? ""))].filter(
    Boolean,
  );
  const balances = new Map<string, Map<string, number>>();
  await Promise.all(
    employees.map(async (employeeId) => {
      const { data: rows } = await supabase.rpc("employee_balance", {
        p_employee_id: employeeId,
        p_school_year: schoolYearOf(new Date().toISOString().slice(0, 10)),
      });
      balances.set(
        employeeId,
        new Map(
          (rows ?? []).map((b) => [
            b.leave_type,
            Math.round((18 + Number(b.carried_over) - Number(b.used)) * 100),
          ]),
        ),
      );
    }),
  );

  const warnings = new Map<string, string>();
  await Promise.all(
    decidable.map(async (record) => {
      const type = record.leave_requests?.leave_type ?? "";
      if (type !== "sick" && type !== "personal") return;

      const employeeId = record.positions?.employee_id;
      const remaining = employeeId ? balances.get(employeeId)?.get(type) : undefined;
      if (remaining === undefined) return;

      const { data: working } = await supabase.rpc("working_minutes_on", {
        p_employee_id: employeeId!,
        p_date: record.on_date,
      });
      const blocks = scheduleFor(
        (record.positions?.schedule_blocks ?? []).map((b) => ({
          weekday: b.weekday,
          startsAt: b.starts_at.slice(0, 5),
          endsAt: b.ends_at.slice(0, 5),
        })),
        record.on_date,
      );
      const minutes = minutesInsideBlocks(blocks, {
        startsAt: record.starts_at.slice(0, 5),
        endsAt: record.ends_at.slice(0, 5),
      });
      const share = dayShare(minutes, Number(working ?? 0));

      if (exceedsBalance(remaining, share)) {
        warnings.set(record.id, managerSplitWarning(type, Math.max(remaining, 0), suggestedSplit(remaining, share)));
      }
    }),
  );
  return {
    decidable,
    cancellable: cancellable as unknown as ApprovedRecord[],
    cancellationByRecord,
    warnings,
    history: history ?? [],
    substituteEmail,
    substituteJobTitle,
  };
}
