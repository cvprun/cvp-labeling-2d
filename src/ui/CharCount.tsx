import {FieldDescription} from '@/ui/field';
import {cn} from '@/ui/cn';

interface CharCountProps {
  /** 세어서 보여줄 입력값. */
  value?: string;
  /**
   * 상한. 입력란의 maxLength와, 그 값을 강제하는 DB CHECK와 같아야 한다.
   * 기본값을 둘 수 없으므로 필수 — 상한마다 값이 다르다.
   */
  max: number;
  /** 입력란이 aria-describedby로 가리킬 id. */
  id?: string;
  className?: string;
}

/**
 * 입력란에 남은 여유를 `현재/최대`로 보여주는 힌트. 입력란 바로 아래에 두고
 * 입력란의 aria-describedby로 묶어 쓴다.
 *
 * 코드포인트로 센다 — String.length는 UTF-16 단위라 이모지를 2로 세지만, 상한을
 * 정하는 postgres char_length()는 문자 단위다. 둘이 어긋나면 이모지를 치는
 * 사용자에게 상한이 절반으로 보인다.
 *
 * aria-live를 쓰지 않는다. 상한은 입력란의 maxLength가 이미 막으므로 끼어들 만큼
 * 급한 정보가 없고, 낱자마다 읽어주면 타이핑을 방해한다.
 */
export default function CharCount({value = '', max, id, className}: CharCountProps) {
  return (
    <FieldDescription
      id={id}
      className={cn('shrink-0 text-right text-xs tabular-nums', className)}
    >
      {Array.from(value).length}/{max}
    </FieldDescription>
  );
}
