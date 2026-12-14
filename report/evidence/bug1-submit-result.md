# 틀린 곳 1: 제출 뒤 result에 「제출」이 아니라 「막힘」이 나옴

- 발견: 2026-12-14 22:14 KST (처음 기록에 셸 시간대 오류로 13:14로 잘못 적었던 것을 고침), 배포 build-sha 605a94b (캡처 bug1-submit-result-before.jpg의 Footer)
- git log -1 --oneline (고치기 전): baee0a4 test: 채점용 계정 5개·역할 확인 캡처(E-3)
- 재현: 응시자1로 「시험 대회 1」 응시 → 답 5개 선택 → submit-answers
- 기대(공고 기본 기능 ③): result 첫 낱말 「제출」
- 실제: 화면이 다시 그려져 「막힘: 이미 제출한 응시입니다」(캡처)
- 틀린 곳: app/actions.ts 의 submitAnswers 안 revalidatePath(`/contests/${contestId}`)
  - 서버 액션 안의 revalidatePath가 현재 경로(/attempt)까지 새로 그리게 해, 제출된 응시용 「막힘」 화면으로 바뀜
- 클로드가 화면 코드를 쓸 때 「제출」 문구가 나오도록 만들었다고 보았으나, 실제 배포에서 확인하니 나오지 않았음

## 고친 뒤 (같은 시험 재실행)
- 고친 커밋: 99b01d7 fix: 제출 뒤 응시 화면을 다시 그리지 않아 result에 「제출」이 남게 함 (app/actions.ts submitAnswers에서 revalidatePath 제거)
- 배포 build-sha 99b01d7에서 응시자2로 같은 절차 → result: 「제출: 답안을 제출했습니다(걸린 시간 13초)」 (캡처 bug1-submit-result-after.jpg)
