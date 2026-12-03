-- ASJA school portal: run this whole file once in Supabase > SQL Editor > New query > Run
create extension if not exists pgcrypto with schema extensions;

create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null check (role in ('admin','teacher')), full_name text);
create table public.students(admission_no text primary key, full_name text not null, class text not null, gender text);
create table public.student_pins(admission_no text primary key references public.students(admission_no) on delete cascade, pin_hash text not null, parent_pin_hash text not null);
create table public.results(admission_no text not null references public.students(admission_no) on delete cascade, session text not null, term text not null, subject text not null,
  ca1 numeric check (ca1 between 0 and 20), ca2 numeric check (ca2 between 0 and 20), exam numeric check (exam between 0 and 60),
  updated_by uuid, updated_at timestamptz default now(), primary key(admission_no,session,term,subject));
create table public.login_attempts(key text primary key, fails int not null default 0, last_fail timestamptz not null default now());

alter table public.profiles enable row level security;
alter table public.students enable row level security;
alter table public.student_pins enable row level security;
alter table public.results enable row level security;
alter table public.login_attempts enable row level security;

create function public.is_staff() returns boolean language sql security definer stable set search_path=public as $$ select exists(select 1 from profiles where id=auth.uid()) $$;
create function public.is_admin() returns boolean language sql security definer stable set search_path=public as $$ select exists(select 1 from profiles where id=auth.uid() and role='admin') $$;

create policy "own profile" on public.profiles for select using (id=auth.uid());
create policy "staff read students" on public.students for select using (public.is_staff());
create policy "staff read results" on public.results for select using (public.is_staff());
-- student_pins and login_attempts have no policies: nobody can read them directly.

create function public.import_students(rows jsonb) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare r record; adm text; p1 text; p2 text; b bytea; res jsonb:='[]';
begin
  if not is_admin() then raise exception 'Only an administrator can import students'; end if;
  for r in select * from jsonb_to_recordset(rows) as x(admission_no text, full_name text, class text, gender text, pin text, parent_pin text) loop
    adm:=upper(trim(r.admission_no));
    insert into students values(adm,trim(r.full_name),trim(r.class),nullif(trim(r.gender),''))
      on conflict(admission_no) do update set full_name=excluded.full_name, class=excluded.class, gender=excluded.gender;
    if nullif(trim(r.pin),'') is not null or nullif(trim(r.parent_pin),'') is not null or not exists(select 1 from student_pins where admission_no=adm) then
      b:=gen_random_bytes(4); p1:=coalesce(nullif(trim(r.pin),''), lpad(((get_byte(b,0)*16777216::bigint+get_byte(b,1)*65536+get_byte(b,2)*256+get_byte(b,3)) % 1000000)::text,6,'0'));
      b:=gen_random_bytes(4); p2:=coalesce(nullif(trim(r.parent_pin),''), lpad(((get_byte(b,0)*16777216::bigint+get_byte(b,1)*65536+get_byte(b,2)*256+get_byte(b,3)) % 1000000)::text,6,'0'));
      insert into student_pins values(adm,crypt(p1,gen_salt('bf')),crypt(p2,gen_salt('bf')))
        on conflict(admission_no) do update set pin_hash=excluded.pin_hash, parent_pin_hash=excluded.parent_pin_hash;
      res:=res||jsonb_build_object('admission_no',adm,'full_name',trim(r.full_name),'class',trim(r.class),'pin',p1,'parent_pin',p2);
    end if;
  end loop;
  return res;
end $$;

create function public.save_results(rows jsonb) returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  with ins as (
    insert into results(admission_no,session,term,subject,ca1,ca2,exam,updated_by)
    select upper(trim(x.admission_no)),trim(x.session),trim(x.term),trim(x.subject),x.ca1,x.ca2,x.exam,auth.uid()
    from jsonb_to_recordset(rows) as x(admission_no text,session text,term text,subject text,ca1 numeric,ca2 numeric,exam numeric)
    join students s on s.admission_no=upper(trim(x.admission_no))
    on conflict(admission_no,session,term,subject) do update set ca1=coalesce(excluded.ca1,results.ca1), ca2=coalesce(excluded.ca2,results.ca2), exam=coalesce(excluded.exam,results.exam), updated_by=auth.uid(), updated_at=now()
    returning 1) select count(*) into n from ins;
  return n;
end $$;

create function public.get_results(adm text, pin_in text, who text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare k text; a login_attempts; st students; ok boolean;
begin
  adm:=upper(trim(adm)); k:=adm||':'||who;
  if who not in ('student','parent') then return jsonb_build_object('error','Invalid request.'); end if;
  select * into a from login_attempts where key=k;
  if found and a.fails>=5 and a.last_fail>now()-interval '15 minutes' then return jsonb_build_object('error','Too many failed attempts. Please try again in 15 minutes.'); end if;
  select exists(select 1 from student_pins p where p.admission_no=adm and (case when who='parent' then p.parent_pin_hash=crypt(pin_in,p.parent_pin_hash) else p.pin_hash=crypt(pin_in,p.pin_hash) end)) into ok;
  if not ok then
    insert into login_attempts(key,fails,last_fail) values(k,1,now()) on conflict(key) do update set fails=case when login_attempts.last_fail>now()-interval '15 minutes' then login_attempts.fails+1 else 1 end, last_fail=now();
    return jsonb_build_object('error','Invalid admission number or PIN.');
  end if;
  delete from login_attempts where key=k;
  select * into st from students where admission_no=adm;
  return jsonb_build_object('student',to_jsonb(st),'results',coalesce((select jsonb_agg(to_jsonb(r)-'updated_by'-'updated_at' order by r.session,r.term,r.subject) from results r where r.admission_no=adm),'[]'::jsonb));
end $$;

grant execute on function public.get_results(text,text,text), public.save_results(jsonb), public.import_students(jsonb) to anon, authenticated;

-- AFTER you create your own login under Authentication > Users, make yourself administrator (change the email):
-- insert into public.profiles(id,role,full_name) select id,'admin','Your Name' from auth.users where email='you@example.com';
-- Same for each teacher, using role 'teacher'.
