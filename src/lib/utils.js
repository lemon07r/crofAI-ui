import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const isBrowser = typeof window !== 'undefined';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const noop = () => {};
