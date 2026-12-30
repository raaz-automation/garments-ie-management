
import { X } from 'lucide-react';

export default function Notice({
  error,
  success,
  onClose,
}: {
  error: string;
  success: string;
  onClose: () => void;
}) {
  if (!error && !success) return null;

  return (
    <div
      role={error ? 'alert' : 'status'}
      className={
        error
          ? 'flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700'
          : 'flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-700'
      }
    >
      <span className="break-words leading-5">
        {error || success}
      </span>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close message"
        className="rounded-md p-1 hover:bg-black/5"
      >
        <X size={16} />
      </button>
    </div>
  );
}
