'use client';

import { AlertTriangle, Loader2, RotateCw } from 'lucide-react';
import { CopyButton } from './CopyButton';
import { Button } from './ui/button';

const BAND_CLASSES = {
  pink: 'memphis-band--pink',
  teal: 'memphis-band--teal',
  yellow: 'memphis-band--yellow',
};

export function ResultSection({
  id,
  heading,
  sourceBadge,
  band = 'pink',
  status, // 'idle' | 'loading' | 'success' | 'error'
  emptyMessage,
  error,
  copyText,
  copyLabel,
  onRetry,
  retryLabel,
  children,
}) {
  const bandClass = BAND_CLASSES[band] ?? BAND_CLASSES.pink;
  const hasContent = status === 'success' && Boolean(copyText);

  return (
    <section
      aria-labelledby={id}
      className="memphis-card--compact flex min-w-0 flex-col overflow-hidden"
    >
      <div
        className={`${bandClass} flex flex-wrap items-center justify-between gap-3 border-b-[3px] border-[#111111] px-4 py-3 sm:px-5`}
      >
        <div className="min-w-0">
          <h2
            id={id}
            className="font-display text-lg sm:text-xl font-black uppercase tracking-tight"
          >
            {heading}
          </h2>
          <p className="font-readable text-xs font-semibold text-[#111111]">
            {sourceBadge}
          </p>
        </div>

        <CopyButton
          text={copyText}
          sectionLabel={copyLabel}
          disabled={!hasContent}
        />
      </div>

      <div className="font-readable flex-1 bg-[#FFFEF7] p-4 sm:p-5">
        {status === 'loading' ? (
          <div className="space-y-3" role="status" aria-label={`Loading ${heading}`}>
            <div className="flex items-center gap-2 text-sm font-bold text-[#111111]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Generating…</span>
            </div>
            <div className="h-4 w-4/5 rounded border-2 border-[#111111]/20 bg-[#111111]/10" />
            <div className="h-4 w-3/5 rounded border-2 border-[#111111]/20 bg-[#111111]/10" />
          </div>
        ) : status === 'error' ? (
          <div
            role="alert"
            className="border-2 border-[#111111] bg-[#FF6B6B]/25 p-4"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-[#111111]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#111111]">
                    {heading} Failed
                  </p>
                  <p className="mt-1 break-words text-sm text-[#111111]">
                    {error?.message || 'This provider could not complete the request.'}
                  </p>
                </div>
                {onRetry ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={onRetry}
                  >
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    <span>{retryLabel}</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : status === 'success' ? (
          children
        ) : (
          <p className="text-sm leading-relaxed text-[#333333]">
            {emptyMessage}
          </p>
        )}
      </div>
    </section>
  );
}
