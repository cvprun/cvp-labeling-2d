import {useState} from 'react';

import {Check, Copy} from 'lucide-react';

import {Button} from '@/ui/button';
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/ui/tooltip';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';

type ButtonVariant = 'ghost' | 'outline' | 'secondary' | 'default';

interface CopyButtonProps {
  /** Text to copy to the clipboard. */
  value: string;
  /** Tooltip/aria label shown while idle. Defaults to common.copy. */
  label?: string;
  /** Label shown right after copying (tooltip, or button text in labeled mode). */
  copiedLabel?: string;
  /**
   * When set, renders a labeled button showing this text (icon + text) and swaps
   * to a check + copiedLabel on click. When omitted, renders an icon-only button
   * with a tooltip.
   */
  text?: string;
  variant?: ButtonVariant;
  className?: string;
}

/**
 * Copy button with post-click feedback: the icon swaps to a check for ~1.5s.
 * Icon-only mode shows a tooltip (idle → copied); labeled mode swaps its text.
 * Reusable across pages.
 */
export default function CopyButton({
  value,
  label,
  copiedLabel,
  text,
  variant = 'ghost',
  className,
}: CopyButtonProps) {
  const {t} = useEditorI18n();
  const [copied, setCopied] = useState(false);
  // The tooltip is controlled from the first render: Radix warns when `open`
  // flips between undefined and a boolean. Hover/focus arrive through
  // onOpenChange and are merged with the copied state below.
  const [hovered, setHovered] = useState(false);

  const idleLabel = label ?? t('common.copy');
  const doneLabel = copiedLabel ?? t('common.copied');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard permission missing — ignore silently
    }
  };

  const icon = copied ? (
    <Check className="h-3.5 w-3.5 text-green-600 dark:text-green-400" />
  ) : (
    <Copy className="h-3.5 w-3.5" />
  );

  // Labeled mode: text + icon, with the text itself acting as feedback.
  if (text !== undefined) {
    return (
      <Button
        type="button"
        variant={variant}
        size="sm"
        className={className}
        onClick={() => void handleCopy()}
      >
        {icon}
        {copied ? doneLabel : text}
      </Button>
    );
  }

  // Icon-only mode: tooltip carries the label and flips to "copied".
  return (
    <TooltipProvider>
      <Tooltip open={copied || hovered} onOpenChange={setHovered}>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant={variant}
            size="icon"
            aria-label={idleLabel}
            className={cn('h-7 w-7', className)}
            onClick={() => void handleCopy()}
          >
            {icon}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{copied ? doneLabel : idleLabel}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
