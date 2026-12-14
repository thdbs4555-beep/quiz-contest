# 틀린 곳 2: 역할을 정한 직후 머리글에 이름 대신 이메일이 남음

- 발견: 2026-12-14 22:56 KST 무렵, 배포 build-sha fabd37c (bug2-header-stale-before.jpg의 Footer)
- 재현: 깃허브 계정으로 처음 로그인 → /onboarding에서 표시 이름·역할(응시자) 정하기 → 첫 화면으로 이동
- 실제: 머리글에 「thdbs4555@gmail.com 로그아웃」(역할 없는 상태의 머리글). 새로 고침하면 「깃허브 응시자 (응시자)」(github-login-app.jpg)
- 원인: app/actions.ts chooseRole이 redirect("/")만 하고 layout을 새로 그리게 하지 않음(클라이언트 이동에서 layout은 유지됨)
- 고침: a2ed6d8 — loginWithPassword·logout·chooseRole에서 redirect 전에 revalidatePath("/", "layout")
- 같은 시험 재실행: 【미실시 — 새 깃허브 계정이 없어 온보딩을 다시 거칠 수 없음】
