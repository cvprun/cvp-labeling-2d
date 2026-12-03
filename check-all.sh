#!/usr/bin/env bash
#
# 저장소 전체 점검기. 형식 · 린트 · 빌드(데모 · 라이브러리) · 패키지 · Storybook · 시험 · E2E 를 정해진
# 순서로 실행하고 결과를 표로 보고한다. CI(.github/workflows/ci.yml)와 같은 단계다.
#
#   ./check-all.sh                     # 모든 단계
#   ./check-all.sh --list              # 단계 목록
#   ./check-all.sh --from test         # test 부터
#   ./check-all.sh --skip e2e,storybook
#   ./check-all.sh -k                  # 실패해도 계속
#
# 시험 단계는 출력에 콘솔 블록(`stderr |` · `stdout |`)이나 미처리 오류가 있으면 실패로 본다.

ROOT_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" || exit; pwd)
cd "$ROOT_DIR" || exit 1

STEPS=(
    "install|install|의존성 설치(CI 이거나 node_modules 가 없을 때)|./npm ci --no-audit --no-fund"
    "format|plain|Prettier 검사(고치지 않음)|./run format:check"
    "lint|plain|ESLint(경고도 실패)|./lint"
    "build|plain|타입 검사와 데모 앱 빌드(dist/)|./build"
    "pack|plain|라이브러리 빌드(dist-lib/)와 패키지 점검|./run pack:check"
    "storybook|plain|Storybook 빌드|./run storybook:build"
    "test|vitest|라이브러리 · 데모 시험|./test run"
    "e2e|plain|Playwright E2E(dist/ 를 wrangler pages dev 로 띄운다)|./e2e"
)

BLOCK_PATTERN='^(stdout|stderr) \| '
ERROR_PATTERN='uncaught|unhandled (error|rejection)'

usage() {
    echo "사용법: $(basename "$0") [--list] [--from STEP] [--skip STEP[,STEP]] [-k|--keep-going]"
}

list_steps() {
    local entry name kind desc cmd
    for entry in "${STEPS[@]}"; do
        IFS='|' read -r name kind desc cmd <<< "$entry"
        printf '  %-10s %s\n' "$name" "$desc"
        printf '  %-10s $ %s\n' "" "$cmd"
    done
}

step_index() {
    local i
    for i in "${!STEPS[@]}"; do
        if [ "${STEPS[$i]%%|*}" = "$1" ]; then
            echo "$i"
            return 0
        fi
    done
    return 1
}

FROM_INDEX=0
SKIPS=()
KEEP_GOING=0

add_skips() {
    local name names
    IFS=',' read -r -a names <<< "$1"
    for name in "${names[@]}"; do
        if ! step_index "$name" > /dev/null; then
            echo "없는 단계입니다: $name (--list 로 목록을 본다)" 1>&2
            exit 1
        fi
        SKIPS+=("$name")
    done
}

while [ $# -gt 0 ]; do
    case "$1" in
        --list) list_steps; exit 0 ;;
        --from)
            FROM_INDEX=$(step_index "${2:-}") || { echo "없는 단계입니다: ${2:-}" 1>&2; exit 1; }
            shift 2 ;;
        --skip) add_skips "${2:-}"; shift 2 ;;
        --skip=*) add_skips "${1#--skip=}"; shift ;;
        -k|--keep-going) KEEP_GOING=1; shift ;;
        --help|-h) usage; exit 0 ;;
        *) echo "알 수 없는 옵션입니다: $1" 1>&2; usage 1>&2; exit 1 ;;
    esac
done

is_skipped() {
    local name
    for name in "${SKIPS[@]}"; do
        [ "$name" = "$1" ] && return 0
    done
    return 1
}

format_secs() {
    if [ "$1" -ge 60 ]; then
        printf '%dm%02ds' $(($1 / 60)) $(($1 % 60))
    else
        printf '%ds' "$1"
    fi
}

LOG_DIR=$(mktemp -d "${TMPDIR:-/tmp}/cvp-labeling-check.XXXXXX")
RESULTS=()
FAILED=0
START_ALL=$(date +%s)

for i in "${!STEPS[@]}"; do
    IFS='|' read -r name kind desc cmd <<< "${STEPS[$i]}"
    log="$LOG_DIR/$(printf '%02d' "$i")-$name.log"
    if [ "$i" -lt "$FROM_INDEX" ] || is_skipped "$name"; then
        RESULTS+=("$(printf '  %-10s %6s  건너뜀' "$name" '')")
        continue
    fi
    if [ "$kind" = install ] && [ -z "${CI:-}" ] && [ -d node_modules ]; then
        RESULTS+=("$(printf '  %-10s %6s  건너뜀  CI 가 아니고 node_modules 가 있음' "$name" '')")
        continue
    fi
    echo "== $name: $desc"
    echo "\$ $cmd"
    started=$(date +%s)
    if [ "$kind" = vitest ]; then
        env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 bash -c "$cmd" 2>&1 | tee "$log"
    else
        bash -c "$cmd" 2>&1 | tee "$log"
    fi
    code=${PIPESTATUS[0]}
    secs=$(format_secs $(($(date +%s) - started)))
    status=통과
    if [ "$code" -ne 0 ]; then
        status="실패(종료 코드 $code)"
    elif [ "$kind" = vitest ] && grep -qE "$BLOCK_PATTERN" "$log"; then
        status="실패(콘솔 블록 $(grep -cE "$BLOCK_PATTERN" "$log")개)"
    elif [ "$kind" = vitest ] && grep -qiE "$ERROR_PATTERN" "$log"; then
        status='실패(미처리 오류)'
    fi
    RESULTS+=("$(printf '  %-10s %6s  %s' "$name" "$secs" "$status")")
    if [ "$status" != 통과 ]; then
        FAILED=1
        [ "$KEEP_GOING" -eq 1 ] || break
    fi
done

echo ""
echo "== 결과"
printf '%s\n' "${RESULTS[@]}"
echo ""
echo "로그: $LOG_DIR"
echo "전체 시간: $(format_secs $(($(date +%s) - START_ALL)))"
if [ "$FAILED" -ne 0 ]; then
    echo "실패한 단계가 있습니다."
    exit 1
fi
echo "모든 단계를 통과했습니다."
