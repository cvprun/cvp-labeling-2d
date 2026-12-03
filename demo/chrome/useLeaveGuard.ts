import {useEffect} from 'react';

/** 내보내지 않은 작업이 있으면 탭을 닫거나 새로 고칠 때 브라우저가 한 번 묻는다. */
export function useLeaveGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [active]);
}
