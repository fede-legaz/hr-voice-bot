import { useEffect, useState } from 'react';

/** Lo que se está escribiendo, recién cuando la persona para un momento: así no se busca letra por letra. */
export function useSettled(text: string, ms = 350): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), ms);
    return () => clearTimeout(timer);
  }, [text, ms]);
  return settled;
}
