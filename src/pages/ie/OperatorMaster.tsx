import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  Search, Plus, Pencil, RefreshCw, Users, X, CheckCircle2, XCircle,
  Save, UserRound, FileSpreadsheet, Upload, ArrowLeft, Download,
  AlertCircle, Check, Trash2, ShieldAlert,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useOperators } from '../../hooks/useOperators';
import type { Operator } from '../../hooks/useOperators';

type Scope = { factoryId: string; unitId: string; lineId: string | null };
type Line = { id: string; line_name?: string; line_code?: string; name?: string };
type Props = {
  scope: Scope; lines: Line[]; canCreate: boolean; canEdit: boolean; isBn: boolean;
  isAdmin: boolean;
};
type Field = 'employee_id' | 'card_number' | 'employee_name' | 'designation' | 'joining_date' | 'gender' | 'category';
type ImportRow = {
  employee_id: string; card_number: string; employee_name: string;
  designation: string; joining_date: string | null; gender: string;
  category: string; line_id: string | null;
};
type Mapping = {
  sheet: string; headerRow: number;
  columns: Partial<Record<Field, { index: number; label: string }>>;
};
const emptyForm = {
  employee_id: '', card_number: '', employee_name: '', designation: '',
  joining_date: '', gender: '', category: '', line_id: '',
};
const aliases: Record<Field, string[]> = {
  employee_id: ['id','employeeid','empid','operatorid','workerid','employeecode','empcode'],
  card_number: ['cardnumber','cardno','cardid','cardnum','card'],
  employee_name: ['employeename','empname','name','operatorname','workername'],
  designation: ['designationname','designation','post','position','jobtitle'],
  joining_date: ['joiningdate','joindate','dateofjoining','dateofjoin','doj'],
  gender: ['gender','mf','malefemale','sex'],
  category: ['categoryline','linecategory','category','line','lineno','linenumber','linename','linecode'],
};
const fields = Object.keys(aliases) as Field[];
const labels: Record<Field, string> = {
  employee_id: 'Employee ID', card_number: 'Card Number', employee_name: 'Employee Name',
  designation: 'Designation', joining_date: 'Joining Date', gender: 'Gender', category: 'Category/Line',
};
const normalize = (v: unknown) => String(v ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const clean = (v: unknown) => String(v ?? '').trim();
const getError = (e: unknown) => e instanceof Error ? e.message :
  typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : 'Operation failed.';
const columnName = (index: number) => XLSX.utils.encode_col(index);

function inspectSheet(sheet: XLSX.WorkSheet, sheetName: string): Mapping | null {
  if (!sheet['!ref']) return null;
  const range = XLSX.utils.decode_range(sheet['!ref']);
  const candidates: { mapping: Mapping; score: number; duplicates: string[] }[] = [];
  for (let r = range.s.r; r <= Math.min(range.e.r, 49); r++) {
    const columns: Mapping['columns'] = {};
    const duplicates: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (!cell || cell.v == null) continue;
      const key = normalize(cell.v);
      if (!key) continue;
      const matches = fields.filter(f => aliases[f].includes(key));
      if (matches.length > 1) throw new Error(`Ambiguous alias at ${sheetName} ${columnName(c)}${r + 1}.`);
      const field = matches[0];
      if (!field) continue;
      if (columns[field]) duplicates.push(`${labels[field]} (${columnName(columns[field]!.index)}, ${columnName(c)})`);
      else columns[field] = { index: c, label: clean(cell.v) };
    }
    if (columns.employee_id && columns.employee_name) {
      candidates.push({ mapping: { sheet: sheetName, headerRow: r + 1, columns }, score: Object.keys(columns).length, duplicates });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score || a.mapping.headerRow - b.mapping.headerRow);
  const best = candidates[0];
  if (best.duplicates.length) throw new Error(`Duplicate headers in ${sheetName}, row ${best.mapping.headerRow}: ${best.duplicates.join('; ')}`);
  return best.mapping;
}

function validDate(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 9999 || m < 1 || m > 12 || d < 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function excelDate(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    if (v < 1 || v > 2958465 || Math.floor(v) === 60) return null;
    const p = XLSX.SSF.parse_date_code(v);
    return p ? validDate(p.y, p.m, p.d) : null;
  }
  if (v instanceof Date) return validDate(v.getFullYear(), v.getMonth()+1, v.getDate());
  const s = clean(v);
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  if (m) return validDate(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2}|\d{4})$/);
  if (m) {
    const month = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m[2].toLowerCase()) + 1;
    let year = +m[3];
    if (m[3].length === 2) year += year <= 49 ? 2000 : 1900;
    return validDate(year, month, +m[1]);
  }
  return null;
}
function parseGender(v: unknown): string {
  const s = clean(v).toLowerCase();
  if (!s) return '';
  if (['m','male','man','পুরুষ'].includes(s)) return 'Male';
  if (['f','female','woman','মহিলা','নারী'].includes(s)) return 'Female';
  if (['other','others','o','অন্যান্য'].includes(s)) return 'Other';
  throw new Error(`Unrecognized gender: ${clean(v)}`);
}
function cellValue(sheet: XLSX.WorkSheet, r: number, c?: number): unknown {
  return c === undefined ? '' : sheet[XLSX.utils.encode_cell({ r, c })]?.v ?? '';
}
function identifier(sheet: XLSX.WorkSheet, r: number, c?: number): string {
  if (c === undefined) return '';
  const cell = sheet[XLSX.utils.encode_cell({ r, c })];
  if (!cell || cell.v == null) return '';
  // Preserve Excel zero-padding only when the displayed value is purely numeric.
  if (typeof cell.v === 'number' && /^\d+$/.test(cell.w ?? '')) return cell.w!;
  return clean(cell.v);
}

export default function OperatorMaster({ scope, lines, canCreate, canEdit, isBn, isAdmin }: Props) {
  const { operators, loading, saving, error, refresh, createOperator, updateOperator,
    setOperatorStatus, importOperators, deleteOperator, bulkDeleteOperators,
    deleteOperatorsByLine, deleteAllOperatorsByFactory } = useOperators(scope);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Operator | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState('');
  const [importMode, setImportMode] = useState(false);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [importSummary, setImportSummary] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{
    mode: 'single' | 'bulk' | 'line' | 'factory';
    operatorId?: string;
    lineId?: string;
    ids?: string[];
  } | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleteLineId, setDeleteLineId] = useState('');
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = (en: string, bn: string) => isBn ? bn : en;

  const filteredOperators = useMemo(() => {
    const v = search.trim().toLowerCase();
    return !v ? operators : operators.filter(o =>
      [o.employee_id,o.card_number,o.employee_name,o.designation].some(x => x?.toLowerCase().includes(v)));
  }, [operators, search]);

  const openCreate = () => {
    setEditing(null); setForm({ ...emptyForm, line_id: scope.lineId ?? '' });
    setMessage(''); setShowForm(true);
  };
  const openEdit = (o: Operator) => {
    setEditing(o);
    setForm({ employee_id:o.employee_id, card_number:o.card_number ?? '', employee_name:o.employee_name,
      designation:o.designation ?? '', joining_date:o.joining_date ?? '', gender:o.gender ?? '',
      category:o.category ?? '', line_id:o.line_id ?? '' });
    setMessage(''); setShowForm(true);
  };
  const closeForm = () => { setShowForm(false); setEditing(null); setForm(emptyForm); };
  const changeField = (field: keyof typeof emptyForm, value: string) =>
    setForm(p => ({ ...p, [field]: value }));
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault(); setMessage('');
    if (!form.employee_id.trim() || !form.employee_name.trim()) {
      setMessage(t('Employee ID and Employee Name are required.','Employee ID এবং Employee Name আবশ্যক।')); return;
    }
    const payload = { employee_id:form.employee_id.trim(), card_number:form.card_number.trim() || null,
      employee_name:form.employee_name.trim(), designation:form.designation.trim() || null,
      joining_date:form.joining_date || null, gender:form.gender || null,
      category:form.category.trim() || null, line_id:form.line_id || null };
    try {
      if (editing) await updateOperator(editing.id, payload);
      else await createOperator(payload);
      closeForm(); await refresh();
      setMessage(t('Operator saved successfully.','Operator সফলভাবে সংরক্ষণ হয়েছে।'));
    } catch (e) { setMessage(getError(e)); }
  };
  const toggleStatus = async (o: Operator) => {
    if (!window.confirm(o.is_active ? t('Deactivate this operator?','Operator নিষ্ক্রিয় করবেন?') : t('Activate this operator?','Operator সক্রিয় করবেন?'))) return;
    try { await setOperatorStatus(o.id,!o.is_active); await refresh(); }
    catch (e) { setMessage(getError(e)); }
  };

  const visibleIds = filteredOperators.map(o => o.id);
  const allVisibleSelected = visibleIds.length > 0 &&
    visibleIds.every(id => selectedIds.includes(id));

  const toggleSelected = (id: string) => {
    setSelectedIds(current => current.includes(id)
      ? current.filter(value => value !== id)
      : [...current, id]);
  };

  const toggleSelectVisible = () => {
    setSelectedIds(current => allVisibleSelected
      ? current.filter(id => !visibleIds.includes(id))
      : [...new Set([...current, ...visibleIds])]);
  };

  const openDeleteConfirmation = (target: NonNullable<typeof deleteTarget>) => {
    setDeleteTarget(target);
    setDeleteConfirmation('');
    setDeleteError('');
  };

  const executeDelete = async () => {
    if (!deleteTarget || deleteConfirmation !== 'DELETE' || saving) return;
    setDeleteError('');
    try {
      let result;
      if (deleteTarget.mode === 'single' && deleteTarget.operatorId) {
        result = await deleteOperator(deleteTarget.operatorId);
      } else if (deleteTarget.mode === 'bulk' && deleteTarget.ids) {
        result = await bulkDeleteOperators(deleteTarget.ids);
      } else if (deleteTarget.mode === 'line' && deleteTarget.lineId) {
        result = await deleteOperatorsByLine(deleteTarget.lineId);
      } else if (deleteTarget.mode === 'factory') {
        result = await deleteAllOperatorsByFactory(scope.factoryId);
      } else {
        throw new Error('Invalid delete request.');
      }

      const count = typeof result.deleted_count === 'number'
        ? result.deleted_count
        : typeof result.deletedCount === 'number'
          ? result.deletedCount
          : 0;
      const cascade = result.cascade_counts && typeof result.cascade_counts === 'object'
        ? JSON.stringify(result.cascade_counts)
        : '';
      setDeleteMessage(t(
        `Deletion completed. ${count} operator(s) deleted.${cascade ? ` Related records: ${cascade}` : ''}`,
        `ডিলিট সম্পন্ন। ${count} জন Operator ডিলিট হয়েছে।${cascade ? ` সংশ্লিষ্ট রেকর্ড: ${cascade}` : ''}`
      ));
      setSelectedIds([]);
      setDeleteTarget(null);
      setDeleteConfirmation('');
      await refresh();
    } catch (e) {
      setDeleteError(getError(e));
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name); setImportRows([]); setImportErrors([]);
    setImportSummary(''); setMapping(null);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type:'array', cellDates:false });
      const candidates = wb.SheetNames.map(name => inspectSheet(wb.Sheets[name],name))
        .filter((m): m is Mapping => m !== null)
        .sort((a,b) => Object.keys(b.columns).length - Object.keys(a.columns).length);
      if (!candidates.length) throw new Error('ID and Employee Name headers were not found within the first 50 rows of any worksheet.');
      if (candidates.length > 1 && Object.keys(candidates[0].columns).length === Object.keys(candidates[1].columns).length)
        throw new Error('Multiple worksheets have equally matching headers. Keep only the intended worksheet or remove duplicate header tables.');
      const selected = candidates[0];
      const sheet = wb.Sheets[selected.sheet];
      const range = XLSX.utils.decode_range(sheet['!ref']!);
      const idx = (f: Field) => selected.columns[f]?.index;
      const valid: ImportRow[] = [];
      const errors: string[] = [];
      const seen = new Set<string>();
      for (let r = selected.headerRow; r <= range.e.r; r++) {
        const employee_id = identifier(sheet,r,idx('employee_id'));
        const employee_name = clean(cellValue(sheet,r,idx('employee_name')));
        if (!employee_id && !employee_name) continue;
        if (!employee_id || !employee_name) {
          errors.push(`Row ${r+1}: Employee ID or Employee Name is missing.`); continue;
        }
        if (seen.has(employee_id)) {
          errors.push(`Row ${r+1}: Duplicate Employee ID ${employee_id} in Excel.`); continue;
        }
        seen.add(employee_id);
        try {
          const rawDate = cellValue(sheet,r,idx('joining_date'));
          const joining_date = excelDate(rawDate);
          if (rawDate !== '' && rawDate != null && !joining_date) throw new Error(`Invalid Joining Date: ${clean(rawDate)}`);
          valid.push({ employee_id, employee_name,
            card_number:identifier(sheet,r,idx('card_number')),
            designation:clean(cellValue(sheet,r,idx('designation'))),
            joining_date, gender:parseGender(cellValue(sheet,r,idx('gender'))),
            category:clean(cellValue(sheet,r,idx('category'))), line_id:scope.lineId });
        } catch (e) { errors.push(`Row ${r+1}: ${getError(e)}`); }
      }
      setMapping(selected); setImportRows(valid); setImportErrors(errors);
    } catch (e) { setImportErrors([getError(e)]); }
    finally { event.target.value = ''; }
  };

  const confirmImport = async () => {
    // The existing hook does not distinguish create-only from update-only batches.
    if (!canCreate || !canEdit || !importRows.length || saving) return;
    try {
      const payload = importRows.map(r => ({
        employee_id:r.employee_id, employee_name:r.employee_name,
        card_number:r.card_number || null, designation:r.designation || null,
        joining_date:r.joining_date, gender:r.gender || null,
        category:r.category || null, line_id:r.line_id,
      }));
      const result = await importOperators(payload);
      setImportSummary(t(
        `Import result: ${result.inserted} inserted, ${result.updated} updated, ${result.failed} failed.`,
        `Import ফলাফল: ${result.inserted}টি নতুন, ${result.updated}টি আপডেট, ${result.failed}টি ব্যর্থ।`));
      setImportErrors(p => [...p,...result.errors]);
      setImportRows([]); await refresh();
    } catch (e) { setImportSummary(getError(e)); }
  };
  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['ID','Card Number','Employee Name','Designation Name','Joining Date','Gender','Category/Line'],
      ['1001','C-1001','Example Operator','Sewing Operator','2025-01-15','Female','P'],
    ]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Operators');
    XLSX.writeFile(wb,'operator_import_template.xlsx');
  };
  const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';
  const labelClass = 'mb-1.5 block text-xs font-semibold text-slate-600';
  const btn = 'flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50';
  const primary = 'flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';

  if (importMode) return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Back" onClick={() => setImportMode(false)} className={btn}><ArrowLeft size={18}/></button>
          <div><h2 className="text-xl font-bold text-slate-800">{t('Import Operators from Excel','Excel থেকে Operator Import')}</h2>
          <p className="text-xs text-slate-500">{t('Upload, review and import operator records.','ফাইল আপলোড করে যাচাই করে Import করুন।')}</p></div>
        </div>
        <button type="button" onClick={downloadTemplate} className={btn}><Download size={16}/>{t('Download Template','Template ডাউনলোড')}</button>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-slate-800">{t('Select Excel File','Excel ফাইল নির্বাচন করুন')}</h3>
        <p className="mt-1 text-xs text-slate-500">.xlsx / .xls · {t('All worksheets scanned; first 50 rows per sheet.','সব Worksheet-এর প্রথম ৫০ Row পরীক্ষা হবে।')}</p>
        <input ref={fileRef} type="file" accept=".xlsx,.xls" onChange={handleFile} className="hidden"/>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={saving} className={`${primary} mt-4`}><Upload size={16}/>{t('Choose Excel File','Excel ফাইল নির্বাচন')}</button>
        {fileName && <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-700"><FileSpreadsheet size={15} className="mr-2 inline"/>{fileName}</p>}
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        <div className="flex items-start gap-2"><AlertCircle size={18}/><div>
          <p className="font-semibold">{t('Import mapping','Import Mapping')}</p>
          <p className="mt-1">{t('Headers are matched by name, not position. Excel Line/Category is saved in Category; Production Line is not inferred. Religion is ignored.','Header নাম অনুযায়ী শনাক্ত হবে। Excel Line/Category, Category-তে সংরক্ষিত হবে; Production Line অনুমান করা হবে না। Religion বাদ যাবে।')}</p>
          <p className="mt-1">{t('Both Create and Edit permissions are required for this mixed import.','এই Import-এর জন্য Create এবং Edit দুটো Permission প্রয়োজন।')}</p>
        </div></div>
      </div>
      {mapping && <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-bold text-slate-800">{t('Detected Excel mapping','শনাক্ত করা Excel Mapping')}</h3>
        <p className="mt-1 text-sm text-slate-500">Worksheet: {mapping.sheet} · Header row: {mapping.headerRow} · Data starts: {mapping.headerRow+1}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(f => <div key={f} className="rounded-lg bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-700">{labels[f]}</p>
            <p className="mt-1 text-slate-500">{mapping.columns[f] ? `${mapping.columns[f]!.label} (Column ${columnName(mapping.columns[f]!.index)})` : t('Not found','পাওয়া যায়নি')}</p>
          </div>)}
        </div>
      </div>}
      {importRows.length > 0 && <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div><h3 className="font-bold text-slate-800">{t('Import Preview','Import Preview')}</h3>
          <p className="mt-1 text-xs text-slate-500">{importRows.length} {t('valid rows ready','টি বৈধ Row প্রস্তুত')}</p></div>
          <button type="button" onClick={() => void confirmImport()} disabled={saving || !canCreate || !canEdit} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            <Check size={16}/>{saving ? t('Importing...','Import হচ্ছে...') : t('Confirm Import','Import নিশ্চিত করুন')}
          </button>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>{fields.map(f => <th key={f} className="px-4 py-3">{labels[f]}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{importRows.slice(0,100).map(r =>
            <tr key={r.employee_id}>{fields.map(f => <td key={f} className="px-4 py-3">{r[f] || '—'}</td>)}</tr>)}</tbody>
        </table></div>
        {importRows.length > 100 && <p className="p-4 text-xs text-slate-500">{t('First 100 rows shown.','প্রথম ১০০টি Row দেখানো হচ্ছে।')}</p>}
      </div>}
      {importErrors.length > 0 && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
        <h3 className="font-semibold">{t('Rows requiring attention','যেসব Row-তে সমস্যা আছে')} ({importErrors.length})</h3>
        <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs">{importErrors.map((e,i) => <li key={i}>{e}</li>)}</ul>
      </div>}
      {importSummary && <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-medium text-slate-700">{importSummary}</div>}
    </div>
  );

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2"><div className="rounded-xl bg-blue-50 p-2.5 text-blue-600"><Users size={21}/></div>
        <div><h2 className="text-xl font-bold text-slate-800">{t('Operator Master','অপারেটর মাস্টার')}</h2>
        <p className="text-xs text-slate-500">{t('Manage operator information and employment status','অপারেটরের তথ্য ও কর্মসংস্থানের অবস্থা পরিচালনা')}</p></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void refresh()} disabled={loading} className={btn}><RefreshCw size={16} className={loading ? 'animate-spin' : ''}/>{t('Refresh','রিফ্রেশ')}</button>
        {canCreate && <button type="button" onClick={() => { setImportMode(true); setImportRows([]); setImportErrors([]); setImportSummary(''); setFileName(''); setMapping(null); }} className={btn}><FileSpreadsheet size={17}/>{t('Excel Import','Excel Import')}</button>}
        {canCreate && <button type="button" onClick={openCreate} className={primary}><Plus size={17}/>{t('Add Operator','অপারেটর যোগ করুন')}</button>}
      </div>
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {[
        [t('Total Operators','মোট অপারেটর'),operators.length,'text-slate-800'],
        [t('Active Operators','সক্রিয় অপারেটর'),operators.filter(o => o.is_active).length,'text-emerald-600'],
        [t('Inactive Operators','নিষ্ক্রিয় অপারেটর'),operators.filter(o => !o.is_active).length,'text-rose-600'],
      ].map(([label,count,color]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs font-medium text-slate-500">{label}</p><p className={`mt-2 text-2xl font-bold ${color}`}>{count}</p></div>)}
    </div>
    {showForm && <div className="overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
        <div className="flex items-center gap-2"><UserRound size={18} className="text-blue-600"/><h3 className="font-bold text-slate-800">{editing ? t('Edit Operator','অপারেটর সম্পাদনা') : t('New Operator','নতুন অপারেটর')}</h3></div>
        <button type="button" aria-label="Close" onClick={closeForm}><X size={19}/></button>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {([
            ['employee_id',t('Employee ID *','Employee ID *')],
            ['employee_name',t('Employee Name *','Employee Name *')],
            ['card_number',t('Card Number','কার্ড নম্বর')],
            ['designation',t('Designation','পদবি')],
            ['joining_date',t('Joining Date','যোগদানের তারিখ')],
          ] as const).map(([field,label]) => <div key={field}><label className={labelClass}>{label}</label>
            <input type={field === 'joining_date' ? 'date' : 'text'} className={inputClass} value={form[field]} onChange={e => changeField(field,e.target.value)} required={field === 'employee_id' || field === 'employee_name'}/></div>)}
          <div><label className={labelClass}>{t('Gender','লিঙ্গ')}</label><select className={inputClass} value={form.gender} onChange={e => changeField('gender',e.target.value)}>
            <option value="">{t('Select','নির্বাচন করুন')}</option><option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option></select></div>
          <div><label className={labelClass}>{t('Category','ক্যাটাগরি')}</label><input className={inputClass} value={form.category} onChange={e => changeField('category',e.target.value)}/></div>
          <div><label className={labelClass}>{t('Production Line','প্রোডাকশন লাইন')}</label><select className={inputClass} value={form.line_id} onChange={e => changeField('line_id',e.target.value)} disabled={scope.lineId !== null}>
            <option value="">{t('No Line','লাইন নির্ধারিত নয়')}</option>{lines.map(l => <option key={l.id} value={l.id}>{l.line_name || l.line_code || l.name || l.id}</option>)}</select></div>
        </div>
        {message && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{message}</p>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={closeForm} className={btn}>{t('Cancel','বাতিল')}</button>
          <button type="submit" disabled={saving} className={primary}><Save size={16}/>{saving ? t('Saving...','সংরক্ষণ হচ্ছে...') : t('Save Operator','সংরক্ষণ করুন')}</button>
        </div>
      </form>
    </div>}
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <div className="relative min-w-[220px] flex-1"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
        <input className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500" placeholder={t('Search by ID, name, card or designation...','ID, নাম, কার্ড বা পদবি দিয়ে খুঁজুন...')} value={search} onChange={e => setSearch(e.target.value)}/></div>
      <span className="text-xs font-medium text-slate-500">{filteredOperators.length} {t('records found','টি রেকর্ড পাওয়া গেছে')}</span>
    </div>
    {isAdmin && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-100 bg-rose-50/60 p-3">
      <div className="mr-auto flex items-center gap-2 text-sm font-semibold text-rose-800">
        <ShieldAlert size={17}/>
        {t('Administrator delete tools','Administrator Delete Tools')}
      </div>
      <span className="text-xs text-slate-600">{selectedIds.length} {t('selected','টি নির্বাচিত')}</span>
      <button type="button" disabled={saving || selectedIds.length === 0}
        onClick={() => openDeleteConfirmation({ mode:'bulk', ids:selectedIds })}
        className="flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40">
        <Trash2 size={14}/>{t('Delete Selected','নির্বাচিতগুলো ডিলিট')}
      </button>
      <select value={deleteLineId} onChange={e => setDeleteLineId(e.target.value)}
        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
        <option value="">{t('Select line to delete','ডিলিটের জন্য Line নির্বাচন')}</option>
        {lines.map(line => <option key={line.id} value={line.id}>{line.line_name || line.line_code || line.name || line.id}</option>)}
      </select>
      <button type="button" disabled={saving || !deleteLineId}
        onClick={() => openDeleteConfirmation({ mode:'line', lineId:deleteLineId })}
        className="flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-40">
        <Trash2 size={14}/>{t('Delete Line Operators','Line-এর Operator ডিলিট')}
      </button>
      <button type="button" disabled={saving}
        onClick={() => openDeleteConfirmation({ mode:'factory' })}
        className="flex items-center gap-2 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-40">
        <Trash2 size={14}/>{t('Delete All Factory Operators','Factory-এর সব Operator ডিলিট')}
      </button>
    </div>}
    {deleteMessage && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{deleteMessage}</div>}
    {deleteError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{deleteError}</div>}
    {deleteTarget && isAdmin && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="operator-delete-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-rose-100 p-3 text-rose-700"><ShieldAlert size={22}/></div>
          <div className="min-w-0 flex-1">
            <h3 id="operator-delete-title" className="text-lg font-bold text-slate-900">{t('Permanent Operator Deletion','স্থায়ীভাবে Operator Delete')}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {deleteTarget.mode === 'single' && t('This operator and all related records will be permanently deleted.','এই Operator এবং তার সব সংশ্লিষ্ট রেকর্ড স্থায়ীভাবে ডিলিট হবে।')}
              {deleteTarget.mode === 'bulk' && t(`${deleteTarget.ids?.length ?? 0} selected operators and their related records will be permanently deleted.`,`${deleteTarget.ids?.length ?? 0} জন নির্বাচিত Operator এবং তাদের সংশ্লিষ্ট রেকর্ড স্থায়ীভাবে ডিলিট হবে।`)}
              {deleteTarget.mode === 'line' && t('All operators assigned to the selected production line will be permanently deleted.','নির্বাচিত Production Line-এর সব Operator স্থায়ীভাবে ডিলিট হবে।')}
              {deleteTarget.mode === 'factory' && t('ALL operators in this factory, across its units and lines, will be permanently deleted.','এই Factory-এর সব Unit ও Line-এর সকল Operator স্থায়ীভাবে ডিলিট হবে।')}
            </p>
          </div>
        </div>
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          {t('This action cannot be undone. Related skill, assignment and production records are also removed by database cascade rules.','এই কাজ ফেরত নেওয়া যাবে না। Database cascade অনুযায়ী সংশ্লিষ্ট Skill, Assignment এবং Production Record-ও মুছে যাবে।')}
        </div>
        <label className="mt-5 block text-sm font-semibold text-slate-700">
          {t('Type DELETE to confirm','নিশ্চিত করতে DELETE লিখুন')}
          <input value={deleteConfirmation} onChange={e => setDeleteConfirmation(e.target.value)}
            autoComplete="off" className={`${inputClass} mt-2`} placeholder="DELETE"/>
        </label>
        {deleteError && <p className="mt-3 text-sm text-rose-700">{deleteError}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={() => { setDeleteTarget(null); setDeleteConfirmation(''); setDeleteError(''); }} className={btn}>{t('Cancel','বাতিল')}</button>
          <button type="button" disabled={saving || deleteConfirmation !== 'DELETE'} onClick={() => void executeDelete()}
            className="flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40">
            <Trash2 size={15}/>{saving ? t('Deleting...','ডিলিট হচ্ছে...') : t('Permanently Delete','স্থায়ীভাবে ডিলিট')}
          </button>
        </div>
      </div>
    </div>}
    {(error || (message && !showForm)) && <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{error || message}</div>}
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="overflow-x-auto">
      <table className="w-full min-w-[850px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>
          {isAdmin && <th className="w-10 px-3 py-3"><input aria-label={t('Select all visible operators','দেখানো সব Operator নির্বাচন')} type="checkbox" checked={allVisibleSelected} onChange={toggleSelectVisible} disabled={loading || visibleIds.length === 0} className="h-4 w-4 rounded border-slate-300"/></th>}
          {[t('Employee','কর্মী'),t('Card No.','কার্ড নম্বর'),t('Designation','পদবি'),t('Line','লাইন'),t('Status','অবস্থা')].map(h => <th key={h} className="px-4 py-3">{h}</th>)}
          {(canEdit || canCreate || isAdmin) && <th className="px-4 py-3 text-right">{t('Actions','কার্যক্রম')}</th>}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {loading || filteredOperators.length === 0 ? <tr><td colSpan={isAdmin ? 7 : 6} className="px-4 py-12 text-center text-slate-500">{loading ? t('Loading operators...','অপারেটর লোড হচ্ছে...') : t('No operators found','কোনো অপারেটর পাওয়া যায়নি')}</td></tr> :
            filteredOperators.map(o => {
              const line = lines.find(l => l.id === o.line_id);
              return <tr key={o.id} className="hover:bg-slate-50/70">
                {isAdmin && <td className="px-3 py-3"><input aria-label={`${t('Select','নির্বাচন')} ${o.employee_name}`} type="checkbox" checked={selectedIds.includes(o.id)} onChange={() => toggleSelected(o.id)} className="h-4 w-4 rounded border-slate-300"/></td>}
                <td className="px-4 py-3"><p className="font-semibold text-slate-800">{o.employee_name}</p><p className="mt-0.5 text-xs text-slate-500">ID: {o.employee_id}</p></td>
                <td className="px-4 py-3 text-slate-600">{o.card_number || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{o.designation || '—'}</td>
                <td className="px-4 py-3 text-slate-600">{line?.line_name || line?.line_code || line?.name || '—'}</td>
                <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${o.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                  {o.is_active ? <CheckCircle2 size={13}/> : <XCircle size={13}/>}
                  {o.is_active ? t('Active','সক্রিয়') : t('Inactive','নিষ্ক্রিয়')}</span></td>
                {(canEdit || canCreate || isAdmin) && <td className="px-4 py-3"><div className="flex justify-end gap-2">
                  {canEdit && <button type="button" onClick={() => openEdit(o)} title={t('Edit','সম্পাদনা')} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-blue-50"><Pencil size={15}/></button>}
                  {canEdit && <button type="button" onClick={() => void toggleStatus(o)} title={o.is_active ? t('Deactivate','নিষ্ক্রিয় করুন') : t('Activate','সক্রিয় করুন')} className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50">{o.is_active ? <XCircle size={15}/> : <CheckCircle2 size={15}/>}</button>}
                  {isAdmin && <button type="button" onClick={() => openDeleteConfirmation({ mode:'single', operatorId:o.id })} title={t('Permanently delete','স্থায়ীভাবে ডিলিট')} className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={15}/></button>}
                </div></td>}
              </tr>;
            })}
        </tbody>
      </table>
    </div></div>
  </div>;
}
