import {cva} from 'class-variance-authority';

/**
 * 단추 모양의 한곳. 크기와 모양은 app.cvp.run 의 `button.variants.ts` 와 같고, 이 앱(= accounts)
 * 의 이름(`primary` · `danger` · `md`)과 app 에서 옮긴 화면의 이름(`default` · `secondary` · `lg`)을
 * 함께 받는다. `default` 는 `primary`, 크기 `default` 는 `md` 와 같다.
 */
export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        default: 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90',
        secondary:
          'bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80',
        outline:
          'border-input bg-background hover:bg-accent hover:text-accent-foreground border shadow-sm',
        destructive:
          'border-input bg-background text-danger-text hover:bg-accent border shadow-sm',
        // 확인 대화상자의 마지막 단추. 흰 글자가 4.5:1 을 넘도록 토큰보다 한 단계 짙은 빨강을 쓴다.
        danger: 'bg-red-700 text-white shadow-sm hover:bg-red-700/90 dark:bg-red-600',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        md: 'h-8 px-3 py-1.5',
        default: 'h-8 px-3 py-1.5',
        sm: 'h-7 px-2.5 text-xs',
        lg: 'h-9 px-6',
        icon: 'size-8',
      },
    },
    defaultVariants: {variant: 'primary', size: 'md'},
  }
);
