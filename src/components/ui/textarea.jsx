import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'memphis-field font-readable w-full resize-y px-4 py-3 text-base placeholder:text-[#555555]',
        className
      )}
      {...props}
    />
  );
});
