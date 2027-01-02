import { useCallback, useEffect, useRef, useState } from 'react';
import { staleFirst } from '../lib/staleFirst';

export interface Loaded<T> {
  /** 마지막으로 성공한 값. 다시 불러오는 동안에도 그대로 둔다(목록이 깜빡이지 않게). */
  data: T | undefined;
  /** 마지막 불러오기의 오류(describeError 로 보여 준다). 성공하면 null. */
  error: unknown;
  loading: boolean;
  reload(): Promise<void>;
}

/**
 * 화면이 열릴 때 한 번 불러오고, 쓰기 뒤에는 reload(). `load` 는 useCallback 으로 고정해서 넘긴다.
 * `peek`(이것도 고정해서 넘긴다)을 주면 이 기기에 남아 있는 지난 값을 먼저 보여 주고, `load` 가 끝나면 그 값으로 바꾼다.
 * 지난 값을 보여 주는 동안에도 loading 은 true 다. `load` 가 실패하면 error 와 함께 지난 값은 그대로 둔다.
 * 지난 값은 이 `load` 의 서버 값을 아직 한 번도 받지 못한 동안에만 쓴다: 서버 값을 본 뒤의 reload() 가 옛 사본으로 화면을 덮지 않게.
 */
export function useLoader<T>(load: () => Promise<T>, peek?: () => Promise<T | undefined>): Loaded<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // 서버 값을 마지막으로 받은 load
  const freshFor = useRef<unknown>(null);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const v = await staleFirst(load, freshFor.current === load ? undefined : peek, (old) => { if (my === seq.current) setData(old); });
      if (my === seq.current) { freshFor.current = load; setData(v); setError(null); }
    } catch (e) {
      if (my === seq.current) setError(e);
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [load, peek]);

  useEffect(() => {
    void reload();
    return () => { seq.current++; };
  }, [reload]);

  return { data, error, loading, reload };
}
