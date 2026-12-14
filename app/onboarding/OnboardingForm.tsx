"use client";

import { chooseRole } from "@/app/actions";
import { ResultScope, useResultAction } from "@/components/Result";

function Inner() {
  const [action, pending] = useResultAction(chooseRole);
  return (
    <form action={action} className="card">
      <label htmlFor="display_name">표시 이름(순위표에 보임)</label>
      <input id="display_name" name="display_name" type="text" required maxLength={40} />
      <fieldset>
        <legend>역할</legend>
        <label>
          <input type="radio" name="role" value="player" defaultChecked /> 응시자
        </label>
        <label>
          <input type="radio" name="role" value="setter" /> 출제자
        </label>
      </fieldset>
      <p>
        <button type="submit" disabled={pending}>
          정하기
        </button>
      </p>
    </form>
  );
}

export default function OnboardingForm() {
  return (
    <ResultScope>
      <Inner />
    </ResultScope>
  );
}
