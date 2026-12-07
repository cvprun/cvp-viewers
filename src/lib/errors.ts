/**
 * 오류를 화면의 한 줄로. files.cvp.run 의 `lib/errors.ts` 에서 뷰어가 쓰는 함수만 옮겼다(앱의 API 오류
 * 번역은 뺐다).
 */

/**
 * 알 수 없는 throw 값을 화면에 표시할 한 줄로 만든다.
 *
 * 있는 그대로의 `String(error)` 를 쓰면 안 되는 이유가 이 함수의 존재 이유다.
 * 서버의 JSON 오류 본문(`{error}`)이나 `{message, details, hint, code}` 꼴의 오류는 `Error` 의
 * 인스턴스가 **아니라** 평범한 객체다. 그래서 흔한
 * `err instanceof Error ? err.message : String(err)` 는 서버가 보낸 사유를
 * 통째로 버리고 화면에 `[object Object]` 를 남긴다 — 오류를 표시하는 코드가
 * 오류를 감추는 셈이다.
 *
 * 값이 무엇이든 사람이 읽을 수 있는 문자열을 돌려준다. 아무것도 건질 수 없을
 * 때만 `fallback` 이다.
 */
export function errorMessage(error: unknown, fallback = 'Unknown error'): string {
  const text = extract(error);
  return text ?? fallback;
}

/**
 * 취소로 끝난 실패인지.
 *
 * 취소는 사용자에게 보여 줄 오류가 아니다 — 화면을 떠났거나 요청이 교체된
 * 것뿐이라 "The operation was aborted." 를 표시하면 멀쩡한 화면이 고장 난 것처럼
 * 보인다. 여러 소비자가 요청 하나를 나눠 쓰면 **자기 신호가 아닌** 취소가 날아올
 * 수도 있으므로, 신호를 보는 것과 별개로 오류 쪽에서도 한 번 더 걸러 낸다.
 */
export function isAbortError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const name = (error as {name?: unknown}).name;
  return name === 'AbortError' || name === 'TimeoutError';
}

/** 건질 수 있는 문자열을 찾는다. 없으면 null. */
function extract(error: unknown): string | null {
  if (typeof error === 'string') {
    return nonEmpty(error);
  }

  if (error instanceof Error) {
    // 메시지 없이 던져진 Error 도 있다 (`new Error()`).
    return nonEmpty(error.message);
  }

  if (typeof error === 'object' && error !== null) {
    const record = error as Record<string, unknown>;
    // message: PostgrestError·FunctionsError·Error 유사 객체
    // error:   워커 JSON 응답({error: 'invalid_token'})
    // details/hint: Postgres 가 message 없이 세부만 준 드문 경우
    for (const key of ['message', 'error', 'details', 'hint'] as const) {
      const value = record[key];
      if (typeof value === 'string') {
        const text = nonEmpty(value);
        if (text) {
          return text;
        }
      }
    }
    return null;
  }

  // number·boolean 처럼 문자열로 만들어도 뜻이 남는 값.
  if (error !== null && error !== undefined) {
    return nonEmpty(String(error));
  }

  return null;
}

function nonEmpty(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
