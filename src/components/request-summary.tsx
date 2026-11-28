import { confirmLeaveRequest, discardLeaveDraft } from "@/app/requests/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMessages } from "@/lib/i18n/server";
import { LEAVE_TYPE_LABELS } from "@/lib/leave/balance";
import type { LeaveDraft } from "@/lib/leave/summary";
import { substituteLabel } from "@/lib/leave/substitutes";

/**
 * Зведення заявки перед підтвердженням (`AC-LEAVE-23`, `AC-LEAVE-11`).
 *
 * З'являється лише тоді, коли є що сказати до створення записів — зараз це
 * нагадування про «Personal leave» від двох днів. Нагадування НЕ помилка:
 * `Alert` варіанта `default`, а не `destructive` (DESIGN.md, розділ 6), і
 * підтвердити заявку воно не заважає.
 */
export async function RequestSummary({
  draft,
  jobTitleById,
  substituteEmail,
}: {
  draft: LeaveDraft;
  jobTitleById: Map<string, string>;
  substituteEmail: string | null;
}) {
  const { m } = await getMessages();

  return (
    <Card data-testid="request-summary">
      <CardHeader>
        <CardTitle as="h2" className="text-lg">
          {m("requests.summary")}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Alert role="status" data-testid="request-reminder">
          <AlertDescription>{draft.reminder}</AlertDescription>
        </Alert>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">{m("table.type")}</dt>
          <dd>{LEAVE_TYPE_LABELS[draft.leaveType as "personal"] ?? draft.leaveType}</dd>

          <dt className="text-muted-foreground">{m("table.date")}</dt>
          <dd className="tabular-nums">{draft.dates.join(", ")}</dd>

          <dt className="text-muted-foreground">{m("table.position")}</dt>
          <dd>
            {draft.positionIds.map((id) => jobTitleById.get(id) ?? id).join(", ") || "—"}
          </dd>

          <dt className="text-muted-foreground">{m("requests.substitute")}</dt>
          <dd>{substituteLabel(substituteEmail)}</dd>

          {draft.comment ? (
            <>
              <dt className="text-muted-foreground">{m("table.comment")}</dt>
              <dd>{draft.comment}</dd>
            </>
          ) : null}
        </dl>

        <div className="flex flex-wrap gap-2">
          <form action={confirmLeaveRequest}>
            <Button type="submit">{m("requests.confirm")}</Button>
          </form>
          {/* AC-LEAVE-11: зі зведення можна повернутися до редагування. */}
          <form action={discardLeaveDraft}>
            <Button type="submit" variant="outline">
              {m("requests.backToEdit")}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
