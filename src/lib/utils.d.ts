import type { ClassValue } from 'clsx';

export declare function cn(...inputs: ClassValue[]): string;
export declare const isBrowser: boolean;
export declare const noop: () => void;

export type WithElementRef<T, E extends HTMLElement = HTMLElement> = T & {
  ref?: (element: E | null) => void;
};

export type WithoutChild<T> = Omit<T, 'child'>;
export type WithoutChildren<T> = Omit<T, 'children'>;
export type WithoutChildrenOrChild<T> = Omit<T, 'child' | 'children'>;
