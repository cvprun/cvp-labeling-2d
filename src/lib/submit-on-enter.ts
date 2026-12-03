import type {KeyboardEvent} from 'react';

interface SubmitOnEnterOptions {
  /**
   * 지금은 제출할 수 없는 상태(필수값 미입력·전송 중). 키를 처리하지 않고 흘려보낸다 —
   * preventDefault 도 하지 않으므로 폼의 기본 동작이 있으면 그대로 실행된다.
   */
  disabled?: boolean;
}

/**
 * IME 조합 중의 Enter 는 글자를 확정하는 키다. 이것을 제출로 삼으면 한글·일본어·
 * 중국어 사용자가 마지막 글자를 확정하는 순간 폼이 제출된다.
 *
 * `isComposing` 은 조합 중인 keydown 에 true 지만, 조합을 끝내는 Enter 의 keydown 을
 * 브라우저마다 다르게 준다 — Safari/구형 엔진은 `isComposing=false` 에 legacy
 * `keyCode=229` 만 남기므로 둘 다 본다.
 */
function isComposing(event: KeyboardEvent<HTMLElement>): boolean {
  const native = event.nativeEvent;
  return native.isComposing || native.keyCode === 229;
}

/**
 * 한 줄 입력란(이름·제목)에서 Enter 를 제출 버튼 클릭과 같게 만든다.
 *
 * ```tsx
 * <Input
 *   onKeyDown={event => submitOnEnter(event, handleSave, {disabled: !canSave})}
 * />
 * ```
 *
 * Shift·Alt 를 누른 Enter 는 넘긴다 — 조합 키를 붙였다는 것은 줄바꿈이든 무엇이든
 * 제출이 아닌 다른 것을 노렸다는 뜻이다.
 *
 * 핸들러를 만들어 주는 대신 이벤트를 직접 받는 이유: 핸들러 팩토리는 렌더 중에
 * 불리므로, 제출 함수가 ref 를 읽으면 `react-hooks/refs` 가 (옳게) 막는다.
 */
export function submitOnEnter(
  event: KeyboardEvent<HTMLElement>,
  onSubmit?: () => void,
  options: SubmitOnEnterOptions = {}
): void {
  if (event.key !== 'Enter' || event.shiftKey || event.altKey) {
    return;
  }
  if (isComposing(event) || options.disabled || !onSubmit) {
    return;
  }
  event.preventDefault();
  onSubmit();
}

/**
 * 여러 줄 입력란(설명·본문)에서 Ctrl/⌘+Enter 를 제출로 만든다.
 *
 * ```tsx
 * <Textarea
 *   onKeyDown={event => submitOnModEnter(event, handleSave, {disabled: !canSave})}
 * />
 * ```
 *
 * 맨 Enter 를 쓰지 않는 이유: 여러 줄 입력란에서 Enter 는 줄바꿈이다. 그것을 뺏으면
 * 설명에 줄을 나눌 방법이 사라진다.
 */
export function submitOnModEnter(
  event: KeyboardEvent<HTMLElement>,
  onSubmit?: () => void,
  options: SubmitOnEnterOptions = {}
): void {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) {
    return;
  }
  if (isComposing(event) || options.disabled || !onSubmit) {
    return;
  }
  event.preventDefault();
  onSubmit();
}
