import { clsx, type ClassValue } from 'clsx';

/**
 * Conditional className joining, for ad-hoc conditions.
 *
 * Replaces the template-literal ternaries that had crept into seven components.
 */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
