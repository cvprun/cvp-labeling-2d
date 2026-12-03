import {type AnchorHTMLAttributes, type ComponentProps} from 'react';

import {Slot} from '@radix-ui/react-slot';
import {type VariantProps} from 'class-variance-authority';

import {buttonVariants} from '~/ui/button.variants';
import {cn} from '~/ui/cn';

/** 카드 아래 · 단추 사이에 홀로 놓이는 글자 링크. 문장 안 링크에는 쓰지 않는다. */
export const textLinkClass =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-sm text-[13px] font-medium underline-offset-4 transition-colors hover:underline focus-visible:ring-1 focus-visible:outline-none';

type Variants = VariantProps<typeof buttonVariants>;

export type ButtonProps = ComponentProps<'button'> &
  Variants & {
    /** 자식 요소(링크 등)에 단추 모양을 입힌다. */
    asChild?: boolean;
  };

/** `type` 을 주지 않으면 `button` 이다. 폼 제출 단추는 `type="submit"` 을 적는다. */
export function Button({
  className,
  variant,
  size,
  type,
  asChild = false,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({variant, size}), className)} {...props} />
    );
  }
  return (
    <button
      type={type ?? 'button'}
      className={cn(buttonVariants({variant, size}), className)}
      {...props}
    />
  );
}

/** 단추 모양의 바깥 링크(다른 앱 · 결제 포털). */
export function ButtonAnchor({
  className,
  variant,
  size,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & Variants) {
  return <a className={cn(buttonVariants({variant, size}), className)} {...props} />;
}
