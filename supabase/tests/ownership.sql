begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','crew-rls-a@example.invalid'),
 ('10000000-0000-4000-8000-000000000002','crew-rls-b@example.invalid');
insert into public.crew_profiles(user_id,name,role,region) values
 ('10000000-0000-4000-8000-000000000001','Fixture A','音響','東京'),
 ('10000000-0000-4000-8000-000000000002','Fixture B','照明','大阪');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}',true);
do $$
begin
  if (select count(*) from public.crew_profiles) <> 1 then raise exception 'Profile ownership failed'; end if;
  update public.crew_profiles set name='Updated A' where user_id='10000000-0000-4000-8000-000000000001';
  if not exists(select 1 from public.crew_profiles where name='Updated A') then raise exception 'Own update failed'; end if;
  begin
    update public.crew_profiles set user_id='10000000-0000-4000-8000-000000000002' where name='Updated A';
    raise exception 'Ownership reassignment was allowed';
  exception when insufficient_privilege then null;
  end;
  insert into public.crew_saved_profiles(user_id,directory_id) values('10000000-0000-4000-8000-000000000001','haru');
  begin
    insert into public.crew_saved_profiles(user_id,directory_id) values('10000000-0000-4000-8000-000000000002','haru');
    raise exception 'Cross-user favorite insert was allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.crew_payment_orders(user_id,kind,amount,status) values('10000000-0000-4000-8000-000000000001','subscription',2980,'paid');
    raise exception 'Client financial write was allowed';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","role":"authenticated"}',true);
do $$
begin
  if (select count(*) from public.crew_saved_profiles) <> 0 then raise exception 'Cross-user favorites were visible'; end if;
end $$;
reset role;
set local role anon;
do $$
begin
  if (select count(*) from public.crew_directory) <> 6 then raise exception 'Public directory unavailable'; end if;
  begin
    perform * from public.crew_profiles;
    raise exception 'Private profiles visible to guests';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
select 'ownership, cross-user isolation, guest isolation, financial write protection: passed' as result;
