import {type ComponentPropsWithoutRef, type ElementRef, forwardRef} from 'react';

import * as TooltipPrimitive from '@radix-ui/react-tooltip';

import {cn} from '@/ui/cn';

const TooltipProvider = TooltipPrimitive.Provider;

const Tooltip = TooltipPrimitive.Root;

const TooltipTrigger = TooltipPrimitive.Trigger;

interface TooltipContentProps extends ComponentPropsWithoutRef<
  typeof TooltipPrimitive.Content
> {
  /**
   * 꼬리 달린 말풍선으로 그린다(기본). 바탕을 바꿔 설명 카드로 쓰는 자리
   * (`bg-popover` + `border` + 자체 그림자)는 `false` 로 끈다 — 꼬리는 기본
   * 바탕색으로 칠해지므로, 바탕을 바꾸면 꼬리만 다른 색으로 남는다.
   */
  bubble?: boolean;
}

/**
 * 말풍선 모양:
 *
 * - 꼬리는 12px 정사각형을 45° 돌린 것이다. Radix 는 꼬리 높이를 `sideOffset` 에
 *   더하므로 기본값 2 에서 말풍선은 트리거로부터 14px, 꼬리 끝은 약 8px 떨어진다.
 * - 그림자는 `box-shadow` 가 아니라 `filter: drop-shadow` 다. 꼬리까지 한 덩어리로
 *   드리우기 위해서다. `filter` 가 꼬리의 기준 상자가 되므로 `overflow-hidden` 을 두면
 *   꼬리가 잘린다.
 * - `arrowPadding` 은 꼬리가 둥근 모서리(10px) 위에 걸리지 않게 한다.
 * - 등장 효과는 `@starting-style`(`starting:`)로 낸다. 닫힐 때는 바로 사라진다.
 */
const TooltipContent = forwardRef<
  ElementRef<typeof TooltipPrimitive.Content>,
  TooltipContentProps
>(
  (
    {className, sideOffset, arrowPadding = 10, bubble = true, children, ...props},
    ref
  ) => (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        ref={ref}
        sideOffset={sideOffset ?? (bubble ? 2 : 4)}
        arrowPadding={arrowPadding}
        className={cn(
          'z-50 origin-(--radix-tooltip-content-transform-origin) bg-primary text-xs text-primary-foreground transition-[opacity,scale,translate] duration-150 ease-out starting:scale-95 starting:opacity-0 data-[side=bottom]:starting:-translate-y-1 data-[side=left]:starting:translate-x-1 data-[side=right]:starting:-translate-x-1 data-[side=top]:starting:translate-y-1 motion-reduce:transition-none',
          bubble
            ? 'rounded-xl px-3 py-2 [filter:drop-shadow(0_2px_3px_rgb(0_0_0/0.1))_drop-shadow(0_12px_24px_rgb(0_0_0/0.24))] dark:[filter:drop-shadow(0_2px_3px_rgb(0_0_0/0.5))_drop-shadow(0_12px_28px_rgb(0_0_0/0.7))]'
            : 'overflow-hidden rounded-md px-3 py-1.5',
          className
        )}
        {...props}
      >
        {children}
        {bubble && (
          <TooltipPrimitive.Arrow className="size-3 translate-y-[calc(-50%_-_1px)] rotate-45 rounded-[3px] bg-primary fill-primary" />
        )}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
);
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export {Tooltip, TooltipTrigger, TooltipContent, TooltipProvider};
