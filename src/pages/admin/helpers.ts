
import type { Entity, PageId } from './types';
import { pages, storageKey } from './constants';

export function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;

  if (
    error &&
    typeof error === 'object' &&
    'message' in error
  ) {
    return String(error.message);
  }

  return 'An unexpected error occurred.';
}

export function factorySaveError(
  error: unknown,
  entity: Entity,
  bn: boolean,
): string {
  const raw = errorText(error);

  const detail =
    error && typeof error === 'object'
      ? [
          'code' in error ? String(error.code) : '',
          'details' in error ? String(error.details) : '',
          'hint' in error ? String(error.hint) : '',
        ].join(' ')
      : '';

  const combined = `${raw} ${detail}`.toLowerCase();

  const duplicate =
    combined.includes('23505') ||
    combined.includes('duplicate key') ||
    combined.includes('unique constraint') ||
    combined.includes('already exists') ||
    combined.includes('already in use');

  if (!duplicate) return raw;

  if (entity === 'factory') {
    return bn
      ? 'এই Factory Code ইতিমধ্যে আছে। অন্য Code ব্যবহার করুন।'
      : 'This Factory Code already exists. Please use another code.';
  }

  if (entity === 'unit') {
    return bn
      ? 'এই Factory-তে Unit Code ইতিমধ্যে আছে। অন্য Code ব্যবহার করুন।'
      : 'This Unit Code already exists in this factory. Please use another code.';
  }

  return bn
    ? 'এই Unit-এ Line Code ইতিমধ্যে আছে। অন্য Code ব্যবহার করুন।'
    : 'This Line Code already exists in this unit. Please use another code.';
}

export function rpcSucceeded(data: unknown): boolean {
  const value = Array.isArray(data) ? data[0] : data;

  if (value === null || value === undefined) {
    return true;
  }

  if (value === true) return true;
  if (value === false) return false;

  if (
    value &&
    typeof value === 'object' &&
    'success' in value
  ) {
    return value.success === true;
  }

  return false;
}

export function rpcFailure(data: unknown): string {
  const value = Array.isArray(data) ? data[0] : data;

  if (
    value &&
    typeof value === 'object' &&
    'message' in value
  ) {
    return String(value.message);
  }

  return 'The server did not confirm the operation.';
}

export function getInitialPage(): PageId {
  try {
    const saved = localStorage.getItem(storageKey);
    const matched = pages.find((page) => page.id === saved);

    return matched?.id ?? 'overview';
  } catch {
    return 'overview';
  }
}
