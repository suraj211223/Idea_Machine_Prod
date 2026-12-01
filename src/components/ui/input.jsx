import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'memphis-field font-readable w-full px-4 py-3 text-base placeholder:text-[#555555]',
        className
      )}
      {...props}
    />
  );
});
