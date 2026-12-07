import {useState} from 'react';

import {ChevronDown, ChevronRight} from 'lucide-react';

export interface JsonNodeProps {
  /** 부모 안에서의 키. 최상위면 null. */
  name: string | null;
  value: unknown;
  depth: number;
  defaultOpen?: boolean;
}

/** 한 번에 펼쳐 그리는 자식 수. 큰 배열이 화면을 멈추지 않게 한다. */
const PAGE_SIZE = 100;

function summarize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.length}]`;
  }
  return `{${Object.keys(value as object).length}}`;
}

function Leaf({value}: {value: unknown}) {
  if (typeof value === 'string') {
    return <span className="text-emerald-600 dark:text-emerald-400">"{value}"</span>;
  }
  if (typeof value === 'number') {
    return <span className="text-sky-600 dark:text-sky-400">{value}</span>;
  }
  if (typeof value === 'boolean') {
    return (
      <span className="text-violet-600 dark:text-violet-400">{String(value)}</span>
    );
  }
  return <span className="text-muted-foreground">null</span>;
}

/** JSON 트리의 한 마디. 객체·배열이면 접었다 펼 수 있다. */
export default function JsonNode({name, value, depth, defaultOpen}: JsonNodeProps) {
  const [open, setOpen] = useState(defaultOpen ?? depth < 2);
  const [shown, setShown] = useState(PAGE_SIZE);

  const isBranch = value !== null && typeof value === 'object';

  if (!isBranch) {
    return (
      <div className="flex gap-2 py-0.5" style={{paddingLeft: depth * 14}}>
        {name !== null && <span className="text-muted-foreground">{name}:</span>}
        <Leaf value={value} />
      </div>
    );
  }

  const entries = Array.isArray(value)
    ? value.map((item, i) => [String(i), item] as const)
    : Object.entries(value as Record<string, unknown>);
  const visible = entries.slice(0, shown);
  const Icon = open ? ChevronDown : ChevronRight;

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-expanded={open}
        className="flex w-full items-center gap-1 py-0.5 text-left hover:bg-muted/50"
        style={{paddingLeft: depth * 14}}
      >
        <Icon className="h-3 w-3 flex-shrink-0 text-muted-foreground" />
        {name !== null && <span className="text-muted-foreground">{name}:</span>}
        <span className="text-muted-foreground">{summarize(value)}</span>
      </button>

      {open && (
        <div>
          {visible.map(([key, child]) => (
            <JsonNode key={key} name={key} value={child} depth={depth + 1} />
          ))}
          {entries.length > shown && (
            <button
              type="button"
              onClick={() => setShown(prev => prev + PAGE_SIZE)}
              className="py-0.5 text-xs text-muted-foreground underline"
              style={{marginLeft: (depth + 1) * 14}}
            >
              … {entries.length - shown}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
