import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'memphis-button font-readable inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm sm:text-base cursor-pointer disabled:cursor-not-allowed disabled:opacity-65',
  {
    variants: {
      variant: {
        primary: 'memphis-button--primary px-6 py-3 text-base',
        secondary: 'memphis-button--secondary px-3.5 py-2 text-sm',
        copied: 'memphis-button--copied px-3.5 py-2 text-sm',
      },
    },
    defaultVariants: {
      variant: 'primary',
    },
  }
);

export function Button({ className, variant, type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant }), className)}
      {...props}
    />
  );
}
