-- Senior management keep their login but move out of the EMP series (device numbers) into DIR001..DIR003.
-- Employee.EMPNO changes cascade to every table with a real foreign key; the columns below hold the number as plain text.
-- audit_logs is history and is left as it was written.
begin;
create temp table m(old text, new text) on commit drop;
insert into m values ('EMP028','DIR001'),('EMP029','DIR002'),('EMP030','DIR003');
do $$ begin
  if exists (select 1 from "Employee" e join m on e."EMPNO" = m.new) then raise exception 'a DIR key already exists'; end if;
  if (select count(*) from "Employee" e join m on e."EMPNO" = m.old where e.grade ilike '%senior%') <> 3 then raise exception 'the three directors were not found as expected'; end if;
end $$;
update "Employee" e set "EMPNO" = m.new from m where e."EMPNO" = m.old;
update "Employee" set "reportingManagerIds" = (select array_agg(coalesce((select new from m where old = x), x) order by ord) from unnest("reportingManagerIds") with ordinality as t(x, ord))
  where "reportingManagerIds" && array['EMP028','EMP029','EMP030'];
update "Employee" e set "reportingManagerId" = m.new from m where e."reportingManagerId" = m.old;
update "User" u set employee_id = m.new from m where u.employee_id = m.old;
update hr_appraisals a set employee_id = m.new from m where a.employee_id = m.old;
update task_assignees a set employee_id = m.new from m where a.employee_id = m.old;
update tasks t set created_by = m.new from m where t.created_by = m.old;
update tasks t set auto_source = replace(t.auto_source, m.old, m.new) from m where t.auto_source like '%' || m.old;
update hr_notifications n set recipient_employee_id = m.new from m where n.recipient_employee_id = m.old;
update hr_notifications n set dedupe_key = replace(n.dedupe_key, m.old, m.new) from m where n.dedupe_key like '%' || m.old;
commit;
