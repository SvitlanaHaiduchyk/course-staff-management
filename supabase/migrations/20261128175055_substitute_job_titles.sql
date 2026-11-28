-- Позначка «With upgrade» не з'являлася, бо назву посади заміни нікому не видно.
--
-- Знайшов PM на прийманні релізу (issue 118): на записі, де assistant1 підміняє
-- вчителя, немає «With upgrade: 210 min», а менеджер у «Awaiting decision» не
-- бачить навіть самої заміни.
--
-- Причина в правах, а не в розрахунку: позначку (AC-SUBST-08) дає пара назв
-- посад — відсутнього («…Teacher») і заміни («Assistant»). Посади віддає
-- політика positions_select_own_managed_or_admin, тобто лише свої, свої як
-- менеджера й усі — адміністраторові. Працівник назви посади своєї заміни не
-- бачив, менеджер — назви посади заміни з чужого відділу теж, і обидва
-- отримували порожньо замість позначки.
--
-- Відкриваємо рівно ці два випадки. Розкладу це не стосується:
-- schedule_blocks — окрема таблиця з власними політиками.

-- AC-SUBST-08: працівник бачить посади тих, кого обирає заміною.
create policy positions_select_my_substitutes
  on public.positions for select to authenticated
  using (
    exists (
      select 1 from public.substitutes as s
      where s.employee_id = (select auth.uid())
        and s.substitute_id = public.positions.employee_id
    )
  );

-- AC-SUBST-02: той, хто вирішує запис, бачить посади його заміни — інакше
-- менеджер не може відрізнити підміну з підвищенням від звичайної.
create policy positions_select_substitute_of_decided_record
  on public.positions for select to authenticated
  using (
    exists (
      select 1 from public.leave_records as rec
      where rec.substitute_id = public.positions.employee_id
        and (select private.decides_record(rec.id))
    )
  );

-- Та сама пара випадків для профілів: менеджер має побачити адресу заміни на
-- записі, який вирішує (AC-SUBST-02). Випадок «мій список замін» уже відкрила
-- міграція 20261127141415_substitutes.sql.
create policy profiles_select_substitute_of_decided_record
  on public.profiles for select to authenticated
  using (
    exists (
      select 1 from public.leave_records as rec
      where rec.substitute_id = public.profiles.id
        and (select private.decides_record(rec.id))
    )
  );
