/** scripts/package-info.mjs 의 타입(설정 파일이 TypeScript 로 가져온다). */
import type {Alias} from 'vite';

export interface PackageInfo {
  name: string;
  version: string;
  /** 진입점 이름 → src/ 의 파일 경로. */
  entries: Record<string, string>;
  externals: string[];
  devPort: number;
  previewPort: number;
}

export function packageInfo(root: string): PackageInfo;
export function isExternal(id: string, externals: readonly string[]): boolean;
export function packageAliases(root: string): Alias[];
