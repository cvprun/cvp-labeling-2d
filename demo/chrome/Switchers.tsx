import {type SVGProps} from 'react';

import {Languages, Monitor, Moon, Sun} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {setTheme, THEMES, useTheme, type Theme} from '~/chrome/theme';
import {SUPPORTED_LANGUAGES} from '~/i18n';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/ui/select';

const THEME_ICONS: Record<Theme, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

// 언어 이름은 그 언어로 적는다. 지금 언어를 못 읽는 사람도 자기 언어를 찾는다.
const LANGUAGE_LABELS: Record<(typeof SUPPORTED_LANGUAGES)[number], string> = {
  ko: '한국어',
  en: 'English',
};

// labeling.cvp.run 의 ThemeSwitcher · LanguageSwitcher 와 같은 네모 단추. 아이콘만 보이고 화살표는 숨긴다.
const TRIGGER_CLASS =
  'size-8 cursor-pointer justify-center px-0 shadow-none [&>svg:last-child]:hidden';

/** 위 띠 오른쪽의 아이콘 단추와 같은 모양(저장소 링크). */
export const ICON_LINK_CLASS =
  'inline-flex size-8 items-center justify-center rounded-md border border-input text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none';

export function LanguageSwitcher() {
  const {t, i18n} = useTranslation();
  return (
    <Select
      value={i18n.resolvedLanguage ?? 'en'}
      onValueChange={value => void i18n.changeLanguage(value)}
    >
      <SelectTrigger aria-label={t('topbar.language')} className={TRIGGER_CLASS}>
        <SelectValue>
          <Languages className="size-4" aria-hidden="true" />
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {SUPPORTED_LANGUAGES.map(lng => (
          <SelectItem key={lng} value={lng}>
            {LANGUAGE_LABELS[lng]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ThemeSwitcher() {
  const {t} = useTranslation();
  const theme = useTheme();
  const Icon = THEME_ICONS[theme];
  return (
    <Select value={theme} onValueChange={value => setTheme(value as Theme)}>
      <SelectTrigger aria-label={t('topbar.theme')} className={TRIGGER_CLASS}>
        <SelectValue>
          <Icon className="size-4" aria-hidden="true" />
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {THEMES.map(value => {
          const ItemIcon = THEME_ICONS[value];
          return (
            <SelectItem key={value} value={value}>
              <span className="flex items-center gap-2">
                <ItemIcon className="size-4" aria-hidden="true" />
                {t(`theme.${value}`)}
              </span>
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}

/**
 * GitHub 마크(Octicons `mark-github`, MIT). lucide-react 1.x 는 상표 아이콘을 싣지 않아 이것만 따로 둔다. 크기와
 * 색은 lucide 아이콘처럼 `className` 과 `currentColor` 를 따른다.
 */
export function GitHubIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z" />
    </svg>
  );
}
