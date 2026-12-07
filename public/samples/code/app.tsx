import {useState} from 'react';

interface CounterProps {
  /** Where the count starts. */
  start?: number;
}

export function Counter({start = 0}: CounterProps) {
  const [count, setCount] = useState(start);
  return (
    <button type="button" onClick={() => setCount(n => n + 1)}>
      Clicked {count} {count === 1 ? 'time' : 'times'}
    </button>
  );
}
