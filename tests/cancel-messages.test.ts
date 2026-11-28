/**
 * Повідомлення PM на сторінці менеджера мають бути ВИДИМІ — тобто форму не
 * повинен зупиняти браузер раніше за сервер.
 *
 * Чому це тест по вихідному коду, а не по поведінці: `required` на полі змушує
 * браузер показати власну підказку «Please fill in this field» і не надсилати
 * форму взагалі. Серверна дія при цьому правильна, усі тести бази зелені — і
 * саме тому вада дожила до приймання релізу (issue 119). Та сама пастка вже
 * ховала текст `AC-DECIDE-04` у зрізі WS8, тож ловимо її деревом коду.
 *
 * Самі відмови перевіряє `tests/db/cancel.test.ts`: функції Postgres
 * повертають тексти PM дослівно.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Форми скасування живуть у картці, винесеній зі сторінки рішень.
const page = readFileSync(
  path.join(process.cwd(), "src", "components", "cancellations-card.tsx"),
  "utf8",
);

/** Властивості поля `<Input name="…" …/>` як вони записані в коді. */
function fieldProps(name: string) {
  const match = page.match(new RegExp(`<Input[^>]*name=["']${name}["'][^>]*/>`, "s"));
  expect(match, `немає поля ${name} у картці скасувань`).not.toBeNull();
  return match?.[0] ?? "";
}

describe("поля, чий текст задає AC, не зупиняє браузер", () => {
  it("AC-CANCEL-09: примітка скасування без required — повідомлення дає сервер", () => {
    expect(fieldProps("note")).not.toMatch(/\brequired\b/);
  });

  it("AC-CANCEL-04: коментар відхилення без required — повідомлення дає сервер", () => {
    expect(fieldProps("comment")).not.toMatch(/\brequired\b/);
  });
});
