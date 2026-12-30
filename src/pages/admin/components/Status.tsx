
export default function Status({
  value,
}: {
  value: string;
}) {
  const normalized = value.toUpperCase();

  const style =
    normalized === 'ACTIVE'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-100'
      : normalized === 'PENDING'
        ? 'bg-amber-50 text-amber-700 ring-amber-100'
        : 'bg-slate-100 text-slate-600 ring-slate-200';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ${style}`}
    >
      {value}
    </span>
  );
}
