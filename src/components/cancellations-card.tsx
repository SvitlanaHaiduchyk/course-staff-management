import { cancelRecordWithNote, decideCancellation } from "@/app/decisions/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getMessages } from "@/lib/i18n/server";
import { CANCELLATION_REQUESTED } from "@/lib/leave/cancel";

const hhmm = (time: string) => time.slice(0, 5);

/** Погоджений запис так, як його показує картка скасувань. */
export type ApprovedRecord = {
  id: string;
  on_date: string;
  starts_at: string;
  ends_at: string;
  positions: {
    job_title: string;
    profiles: { full_name: string | null; email: string | null } | null;
  } | null;
};

/**
 * Картка «Запити на скасування» на сторінці менеджера.
 *
 * Винесено зі сторінки: разом зі списком «Awaiting decision» вона зробила
 * `DecisionsPage` критичною за складністю (ворота `fallow`). Поведінки це не
 * змінює.
 */
export async function CancellationsCard({
  records,
  reasonByRecord,
}: {
  records: readonly ApprovedRecord[];
  reasonByRecord: Map<string, string>;
}) {
  const { m } = await getMessages();

  /*
    Зріз WS11: скасування погодженого запису. Запит працівника (AC-CANCEL-01)
      і скасування самим менеджером із приміткою (AC-CANCEL-08) живуть на одній
    картці: це той самий список погоджених записів, лише з різними діями.
  */
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="text-lg font-medium">
          {m("decisions.cancellations")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <p data-testid="cancellations-empty" className="text-sm text-muted-foreground">
            {m("decisions.approvedEmpty")}
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{m("table.date")}</TableHead>
                <TableHead>{m("table.employeeAndRecord")}</TableHead>
                <TableHead>{m("table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="cancellations">
              {records.map((r) => {
                const reason = reasonByRecord.get(r.id);
                return (
                  <TableRow key={r.id}>
                    <TableCell className="tabular-nums">
                      {r.on_date} {hhmm(r.starts_at)}–{hhmm(r.ends_at)}
                    </TableCell>
                    <TableCell>
                      <div>{r.positions?.profiles?.full_name ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.positions?.profiles?.email ?? "—"} · {r.positions?.job_title ?? "—"}
                      </div>
                      {/*
                        AC-CANCEL-01: менеджер бачить позначку й причину —
                        завжди текстом, колір тут нічого не означає.
                      */}
                      {reason === undefined ? null : (
                        <div data-testid="cancellation-requested" className="mt-1 text-sm">
                          {CANCELLATION_REQUESTED}: {reason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {reason === undefined ? (
                        /* AC-CANCEL-08, AC-CANCEL-09: скасування з приміткою. */
                        <form
                          action={cancelRecordWithNote}
                          className="flex flex-col gap-1"
                        >
                          <input type="hidden" name="recordId" value={r.id} />
                          <Label htmlFor={`note-${r.id}`} className="text-xs">
                            {m("decisions.note")}
                          </Label>
                          {/*
                            Без `required`: інакше браузер зупиняє форму своїм
                            «Please fill in this field», і людина не бачить
                            тексту PM «Tell the employee why the record is
                            cancelled» (AC-CANCEL-09). Та сама пастка вже
                            ховала текст AC-DECIDE-04 у зрізі WS8. Порожню
                            примітку відхиляє дія і функція бази.
                          */}
                          <Input id={`note-${r.id}`} name="note" maxLength={500} className="w-56" />
                          <Button type="submit" variant="outline" size="sm" className="self-start">
                            {m("decisions.cancelWithNote")}
                          </Button>
                        </form>
                      ) : (
                        /* AC-CANCEL-02, AC-CANCEL-03, AC-CANCEL-04. */
                        <div className="flex flex-col gap-2">
                          <form action={decideCancellation}>
                            <input type="hidden" name="recordId" value={r.id} />
                            <input type="hidden" name="decision" value="confirmed" />
                            <Button type="submit" size="sm">
                              {m("decisions.confirmCancellation")}
                            </Button>
                          </form>
                          <form action={decideCancellation} className="flex flex-col gap-1">
                            <input type="hidden" name="recordId" value={r.id} />
                            <input type="hidden" name="decision" value="declined" />
                            <Label htmlFor={`decline-${r.id}`} className="text-xs">
                              {m("decisions.comment")}
                            </Label>
                            {/* Так само без `required` (AC-CANCEL-04). */}
                            <Input
                              id={`decline-${r.id}`}
                              name="comment"
                              maxLength={500}
                              className="w-56"
                            />
                            <Button type="submit" variant="outline" size="sm" className="self-start">
                              {m("decisions.declineCancellation")}
                            </Button>
                          </form>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
