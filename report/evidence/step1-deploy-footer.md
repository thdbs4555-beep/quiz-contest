# 배포 Footer 확인 (2026-12-14 21:34 KST)

명령: curl -s https://quiz-contest-eta.vercel.app/ | grep -oE 'data-testid="(build-sha|submitter)">[^<]*<'
출력:
data-testid="build-sha">ef224da<
data-testid="submitter">1985 진소윤<

git log -1 --oneline: ef224da db: 2단계 확인 요약 SQL과 SQL Editor 실행 결과 증거

틀린 곳 사례: 이전 배포(f9bf316)에서는 submitter가 `1985wlsthdbs`(한글 입력기 영문 상태로 입력)였음.
Vercel 환경 변수 NEXT_PUBLIC_SUBMITTER를 지우고 `1985 진소윤`으로 다시 넣은 뒤 재배포해 고침.
