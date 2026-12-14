# 배포 앱 기능 시험(앱 내장 브라우저, 2026-12-14 22:00~22:18 KST)

대회 「시험 대회 1 (태양계)」 22:11~22:21 KST, id 9d5a9704-07d9-4047-ba21-ddadd6f173e7.
로그인은 사용자가 직접(비밀번호는 클로드가 입력하지 않음). 결과는 data-testid 요소를 읽어 기록.

| 번호 | 결과 | 관찰 |
|---|---|---|
| B-1 | 통과 | 출제자1이 contest-save → 대회 화면, 시각 22:11~22:21 (KST) 그대로 표시(R-2) |
| B-2 | 통과 | source-save → 「제출: 자료를 저장했습니다」, 문항 5개 question-save → 「제출: 문항을 초안으로 저장했습니다」, question-approve 5번 → 「승인됨」 5개, approve 단추 0개 |
| B-8 | 통과(실패 알림) | ai-draft → 「실패: AI 초안을 만들지 못했습니다. 아래 칸에 직접 문항을 넣으세요.」 (AI 호출 자체는 실패: 원인 조사 중) |
| R-8(시작 전) | 통과 | 22:08 응시자1 화면 start-attempt disabled + 「진행 중인 대회만 응시할 수 있습니다」 |
| B-3 | 고친 뒤 통과 | 605a94b에서 「막힘: 이미 제출한 응시입니다」(틀린 곳 1) → 99b01d7에서 「제출: 답안을 제출했습니다(걸린 시간 13초)」 |
| R-6 | 통과 | 응시 중 대회 화면: start-attempt 없음, 「이어 풀기」 링크. 응시 화면 다시 열면 같은 순서·고른 답 5개 유지, 남은 시간 이어짐(4:56 → 4:38) |
| R-9 | 통과 | 응시자1 순서: 가장 큰/위성/붉은/가까운/고리, 응시자2: 고리/붉은/위성/가까운/가장 큰. 선택지 순서도 다름 |
| B-4 | 통과 | 응시자1 my-score 4(1개 일부러 틀림), my-answer-row 5, my-choice 5, 공개 전 correct-choice 0개, 행 안 정답/오답/맞음/틀림/✓ 없음 |
| B-5 | 통과 | 순위표 1 | 응시자2 | 5 | 13, 2 | 응시자1 | 4 | 29 |
| B-6 | 통과 | 로그아웃 상태에서 순위표 같은 행 |
| R-10 | 통과 | 응시자2 내 답안: 22:25:08에는 correct-choice 없음, 22:26:21(공개 시각 22:26 뒤)에는 정답 5개 표시(R10-reveal-after.jpg, build-sha 1e8c129) |
| B-7 | 실패(설정) | 22:27 login-github → Supabase /auth/v1/authorize?provider=github&redirect_to=https://quiz-contest-eta.vercel.app/auth/callback 로 이동했으나 HTTP 400 「Unsupported provider: provider is not enabled」(B7-github-provider-not-enabled.jpg). 앱 쪽 요청은 맞고, Supabase GitHub 공급자가 아직 켜지지 않음 |
| B-7 | 고친 뒤 통과 | 22:31 Supabase GitHub 공급자에 Client ID·Secret 저장 뒤 login-github → github.com 「Sign in to GitHub to continue to quiz-contest」(B7-github-login-page.jpg) |
| 깃허브 로그인 | 통과 | 22:56 깃허브 계정 로그인 → 역할(응시자) 정함 → 첫 화면 머리글 「깃허브 응시자 (응시자)」(github-login-app.jpg, build-sha fabd37c). 직후 머리글이 갱신되지 않은 틀린 곳 2 발견 |
