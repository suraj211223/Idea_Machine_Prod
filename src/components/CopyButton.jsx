'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy } from 'lucide-react';
import { Button } from './ui/button';

export function CopyButton({ text, sectionLabel, disabled = false }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'copied' | 'failed'

  useEffect(() => {
    if (status === 'idle') return undefined;
    const timer = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function handleCopy() {
    if (!text || disabled) return;
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  const isCopied = status === 'copied';
  const isFailed = status === 'failed';

  return (
    <Button
      type="button"
      variant={isCopied ? 'copied' : 'secondary'}
      onClick={handleCopy}
      disabled={disabled || !text}
      aria-label={
        isCopied
          ? `${sectionLabel} copied to clipboard`
          : `Copy ${sectionLabel} to clipboard`
      }
    >
      {isCopied ? (
        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : isFailed ? (
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      ) : (
        <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      <span>{isCopied ? 'Copied' : isFailed ? 'Copy failed' : 'Copy'}</span>
    </Button>
  );
}
