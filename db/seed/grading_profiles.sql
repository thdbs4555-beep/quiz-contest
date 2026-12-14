-- 채점용 계정 5개의 qz_profiles 행 (공고 4.2절 1번).
-- 계정(auth.users)은 대시보드 Authentication → Add user(Auto Confirm)로 먼저 만든다. 비밀번호는 여기 두지 않는다.
-- SQL Editor에서 실행. 여러 번 실행해도 같은 결과.
insert into public.qz_profiles (user_id, display_name, role)
select u.id, v.display_name, v.role
  from (values
    ('haewoong150+setter1@gmail.com', '출제자1', 'setter'),
    ('haewoong150+setter2@gmail.com', '출제자2', 'setter'),
    ('haewoong150+player1@gmail.com', '응시자1', 'player'),
    ('haewoong150+player2@gmail.com', '응시자2', 'player'),
    ('haewoong150+player3@gmail.com', '응시자3', 'player')
  ) as v(email, display_name, role)
  join auth.users u on lower(u.email) = v.email
on conflict (user_id) do update
  set display_name = excluded.display_name, role = excluded.role;

-- 확인: 5행, email_confirmed_at이 모두 채워져 있어야 함
select u.email, u.email_confirmed_at is not null as confirmed, p.display_name, p.role
  from auth.users u
  left join public.qz_profiles p on p.user_id = u.id
 where u.email like 'haewoong150+%'
 order by p.role desc, u.email;
