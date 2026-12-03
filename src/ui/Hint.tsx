import {type ReactElement, type ReactNode} from 'react';

import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/ui/tooltip';

interface HintProps {
  /**
   * 말풍선 문구. 비었으면(`undefined`·`null`·`''`·`false`) 툴팁 없이 children 만
   * 그린다 — `title={collapsed ? label : undefined}` 처럼 조건부로 붙던 자리를
   * 그대로 옮겨 올 수 있다.
   */
  label?: ReactNode;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** 기본 300ms. 화면 전체에서 이 값을 바꿀 이유는 거의 없다. */
  delayDuration?: number;
  /** 말풍선에 붙일 클래스. 줄바꿈을 살리려면 `whitespace-pre-line`. */
  className?: string;
  /** 트리거가 될 단일 엘리먼트. ref 를 받는 것이어야 한다(DOM 태그·`Button` 등). */
  children: ReactElement;
}

/**
 * hover 설명 하나를 다는 공통 래퍼.
 *
 * 네이티브 `title` 대신 쓰는 표준 수단이다([컴포넌트 규칙]의 "툴팁" 절). 직접
 * `Tooltip`/`TooltipTrigger` 를 조립해도 되지만, 한 자리에 하나씩 붙이는 대부분의
 * 경우는 이쪽이 짧고 무엇보다 **Provider 를 빠뜨릴 수 없다** — Radix 는 조상에
 * Provider 가 없으면 렌더에서 던지고, 그 사고는 그 컴포넌트를 홀로 렌더하는 단위
 * 테스트에서야 드러난다.
 *
 * DOM 은 늘어나지 않는다. Provider·Root·Trigger(asChild) 전부 엘리먼트를 그리지
 * 않으므로, 감싸도 flex/grid 자식 관계가 그대로 유지된다.
 *
 * 비활성(disabled) 버튼은 포인터 이벤트를 받지 않으므로 말풍선이 나타나지 않는다. 이름은
 * `aria-label` 로 남긴다.
 */
export default function Hint({
  label,
  side,
  align,
  delayDuration = 300,
  className,
  children,
}: HintProps) {
  if (label === undefined || label === null || label === '' || label === false) {
    return children;
  }
  return (
    <TooltipProvider delayDuration={delayDuration}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side} align={align} className={className}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
