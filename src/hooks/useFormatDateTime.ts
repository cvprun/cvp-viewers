import {formatClock, formatDate} from '@/lib/datetime';

/**
 * pane 이 쓰는 날짜 · 시각 표시(`lib/datetime.ts`). files.cvp.run 의 같은 이름 훅과 모양을 맞춰 pane 과 그
 * 시험을 그대로 옮겼다. 사용자 설정이 없으므로 상태가 없다.
 */
export function useFormatDateTime() {
  return {formatDate, formatClock};
}
