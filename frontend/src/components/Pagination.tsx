import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface PaginationProps {
  readonly page: number;
  readonly size: number;
  readonly total: number;
  readonly onChange: (page: number) => void;
  readonly className?: string;
}

function buildPageNumbers(current: number, totalPages: number): readonly (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

export const Pagination: React.FC<Readonly<PaginationProps>> = ({
  page,
  size,
  total,
  onChange,
  className = '',
}) => {
  const totalPages = Math.max(1, Math.ceil(total / size));
  if (total === 0 || totalPages <= 1) return null;

  const items = buildPageNumbers(page, totalPages);

  return (
    <nav
      aria-label="分页导航"
      className={`mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6 ${className}`}
    >
      <div className="font-mono text-xs text-muted tabular-nums">
        共 <span className="text-ink-secondary">{total}</span> 项 · 第{' '}
        <span className="text-accent">{page}</span> / {totalPages} 页
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="上一页"
          className="glass-pill inline-flex h-9 cursor-pointer items-center gap-1 rounded-full px-3.5 text-xs text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>上一页</span>
        </button>

        <div className="flex items-center gap-1">
          {items.map((item, idx) =>
            item === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="inline-flex h-9 w-7 items-center justify-center font-mono text-xs text-muted"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onChange(item)}
                aria-current={item === page ? 'page' : undefined}
                className={`inline-flex h-9 min-w-9 cursor-pointer items-center justify-center rounded-full px-2.5 font-mono text-xs tabular-nums transition-colors ${
                  item === page
                    ? 'bg-accent font-medium text-on-accent shadow-[0_6px_18px_-4px_var(--sg-halo-warm)]'
                    : 'glass-pill text-ink-secondary hover:border-accent/45 hover:text-ink'
                }`}
              >
                {item}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          aria-label="下一页"
          className="glass-pill inline-flex h-9 cursor-pointer items-center gap-1 rounded-full px-3.5 text-xs text-ink-secondary transition-colors hover:border-accent/45 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>下一页</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
};
