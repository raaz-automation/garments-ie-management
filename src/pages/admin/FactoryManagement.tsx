
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Activity,
  Building2,
  CheckSquare,
  CheckCircle2,
  CircleOff,
  AlertTriangle,
  ShieldAlert,
  Info,
  Factory,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabase';

import type {
  Entity,
  FactoryRow,
  Lang,
  LineRow,
  UnitRow,
} from './types';

import {
  cardClass,
  dangerClass,
  inputClass,
  primaryClass,
  secondaryClass,
} from './constants';

import {
  errorText,
  factorySaveError,
  rpcFailure,
  rpcSucceeded,
} from './helpers';

import Status from './components/Status';
import Notice from './components/Notice';

type LineAction = 'activate' | 'deactivate' | 'delete';
type LineResult = { id: string; name: string; code: string; ok: boolean; message: string };
type LineDialog = { mode: LineAction; rows: LineRow[] };

function LineIconButton({label, tone, disabled, onClick, children}: {
  label: string; tone: 'edit' | 'activate' | 'deactivate' | 'delete';
  disabled?: boolean; onClick: () => void; children: import('react').ReactNode;
}) {
  const styles = {
    edit: 'text-slate-500 hover:bg-blue-50 hover:text-blue-600',
    activate: 'text-emerald-600 hover:bg-emerald-50',
    deactivate: 'text-amber-600 hover:bg-amber-50',
    delete: 'text-rose-500 hover:bg-rose-50',
  };
  return <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent transition focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40 ${styles[tone]}`}>{children}</button>;
}


export default function FactoryManagement({
  lang,
  onChanged,
}: {
  lang: Lang;
  onChanged: () => void;
}) {
  const bn = lang === 'bn';
  const t = (en: string, bangla: string) => bn ? bangla : en;

  const [factories, setFactories] = useState<FactoryRow[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [lines, setLines] = useState<LineRow[]>([]);

  const unitRequest = useRef(0);
  const lineRequest = useRef(0);

  const [factoryId, setFactoryId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(false);
  const [unitLoading, setUnitLoading] = useState(false);
  const [lineLoading, setLineLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteSaving, setDeleteSaving] = useState(false);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [entity, setEntity] = useState<Entity>('factory');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [modal, setModal] = useState(false);

  const [bulkCreateModal, setBulkCreateModal] = useState(false);
  const [bulkCreating, setBulkCreating] = useState(false);
  const [bulkNamePrefix, setBulkNamePrefix] = useState('Sewing Line');
  const [bulkCodePrefix, setBulkCodePrefix] = useState('');
  const [bulkStart, setBulkStart] = useState('C');
  const [bulkEnd, setBulkEnd] = useState('U');

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [active, setActive] = useState(true);

  const [selectedLineIds, setSelectedLineIds] = useState<string[]>([]);
  const [lineDialog, setLineDialog] = useState<LineDialog | null>(null);
  const [lineConfirmation, setLineConfirmation] = useState('');
  const [lineRunning, setLineRunning] = useState(false);
  const [lineResults, setLineResults] = useState<LineResult[] | null>(null);
  const [lineActionError, setLineActionError] = useState('');
  const lineLock = useRef(false);


  const selectedFactory = useMemo(
    () => factories.find((item) => item.id === factoryId),
    [factories, factoryId],
  );

  const selectedUnit = useMemo(
    () => units.find((item) => item.id === unitId),
    [units, unitId],
  );

  const loadFactories = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from('factories')
        .select('id,factory_code,factory_name,address,is_active')
        .order('factory_name');

      if (queryError) throw queryError;

      const loaded = (data ?? []) as FactoryRow[];
      setFactories(loaded);

      // Select the first factory only when no factory is selected.
      // Inactive factories remain selectable so they can be reactivated.
      setFactoryId((current) =>
        current && loaded.some((item) => item.id === current)
          ? current
          : loaded[0]?.id ?? '',
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadUnits = useCallback(async (id: string) => {
    const request = ++unitRequest.current;

    if (!id) {
      setUnitLoading(false);
      setUnits([]);
      setUnitId('');
      return;
    }

    setUnitLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from('sewing_units')
        .select('id,factory_id,unit_code,unit_name,is_active')
        .eq('factory_id', id)
        .order('unit_name');

      if (queryError) throw queryError;

      if (request === unitRequest.current) {
        const loaded = (data ?? []) as UnitRow[];
        setUnits(loaded);
        setUnitId((current) =>
          current && loaded.some((item) => item.id === current)
            ? current
            : loaded[0]?.id ?? '',
        );
      }
    } catch (err) {
      if (request === unitRequest.current) setError(errorText(err));
    } finally {
      if (request === unitRequest.current) setUnitLoading(false);
    }
  }, []);

  const loadLines = useCallback(async (id: string) => {
    const request = ++lineRequest.current;

    if (!id) {
      setLineLoading(false);
      setLines([]);
      setSelectedLineIds([]);
      return;
    }

    setLineLoading(true);
    try {
      const { data, error: queryError } = await supabase
        .from('production_lines')
        .select('id,unit_id,line_code,line_name,is_active')
        .eq('unit_id', id)
        .order('line_name');

      if (queryError) throw queryError;

      if (request === lineRequest.current) {
        const loaded = (data ?? []) as LineRow[];
        setLines(loaded);
        setSelectedLineIds((previous) =>
          previous.filter((id) => loaded.some((line) => line.id === id)),
        );
      }
    } catch (err) {
      if (request === lineRequest.current) setError(errorText(err));
    } finally {
      if (request === lineRequest.current) setLineLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFactories();
  }, [loadFactories]);

  useEffect(() => {
    void loadUnits(factoryId);
  }, [factoryId, loadUnits]);

  useEffect(() => {
    void loadLines(unitId);
  }, [unitId, loadLines]);

  const filteredFactories = useMemo(() => {
    const term = search.trim().toLowerCase();
    return factories.filter((row) =>
      `${row.factory_name} ${row.factory_code} ${row.address ?? ''}`
        .toLowerCase()
        .includes(term),
    );
  }, [factories, search]);

  const bulkLetters = useMemo(() => {
    const start = bulkStart.charCodeAt(0);
    const end = bulkEnd.charCodeAt(0);

    if (
      !/^[A-Z]$/.test(bulkStart) ||
      !/^[A-Z]$/.test(bulkEnd) ||
      start > end
    ) return [];

    return Array.from(
      { length: end - start + 1 },
      (_, index) => String.fromCharCode(start + index),
    );
  }, [bulkStart, bulkEnd]);

  const bulkPreview = useMemo(() => {
    return bulkLetters.map((letter) => {
      const lineName = `${bulkNamePrefix.trim()} ${letter}`;
      const lineCode = `${bulkCodePrefix.trim().toUpperCase()}${letter}`;

      const nameMatch = lines.find(
        (line) => line.line_name.trim().toLowerCase() === lineName.toLowerCase(),
      );

      const codeMatch = lines.find(
        (line) => line.line_code.trim().toUpperCase() === lineCode,
      );

      const exact = nameMatch && codeMatch && nameMatch.id === codeMatch.id;

      return {
        letter,
        name: lineName,
        code: lineCode,
        status: exact ? 'exists' : nameMatch || codeMatch ? 'conflict' : 'new',
      };
    });
  }, [bulkLetters, bulkNamePrefix, bulkCodePrefix, lines]);

  const allLinesSelected =
    lines.length > 0 &&
    lines.every((line) => selectedLineIds.includes(line.id));

  function clearMessages() {
    setError('');
    setSuccess('');
  }

  function selectFactory(id: string) {
    if (lineBusy || lineDialog) return;
    setFactoryId(id);
    setUnitId('');
    setUnits([]);
    setLines([]);
    setSelectedLineIds([]);
  }

  function selectUnit(id: string) {
    if (lineBusy || lineDialog) return;
    setUnitId(id);
    setLines([]);
    setSelectedLineIds([]);
  }

  function openForm(
    type: Entity,
    record?: FactoryRow | UnitRow | LineRow,
  ) {
    setEntity(type);
    setEditingId(record?.id ?? null);
    clearMessages();
    setActive(record?.is_active ?? true);
    setAddress('');

    if (type === 'factory' && record) {
      const row = record as FactoryRow;
      setCode(row.factory_code);
      setName(row.factory_name);
      setAddress(row.address ?? '');
    } else if (type === 'unit' && record) {
      const row = record as UnitRow;
      setCode(row.unit_code);
      setName(row.unit_name);
    } else if (type === 'line' && record) {
      const row = record as LineRow;
      setCode(row.line_code);
      setName(row.line_name);
    } else {
      setCode('');
      setName('');
    }

    setModal(true);
  }

  async function refreshCurrentData() {
    await loadFactories();

    if (factoryId) await loadUnits(factoryId);
    if (unitId) await loadLines(unitId);

    onChanged();
  }

  async function save() {
    if (saving) return;

    clearMessages();

    if (!code.trim() || !name.trim()) {
      setError(t('Code and name are required.', 'কোড ও নাম দিতে হবে।'));
      return;
    }

    if (!editingId && entity === 'unit' && !factoryId) {
      setError(t('Select a factory first.', 'আগে Factory নির্বাচন করুন।'));
      return;
    }

    if (!editingId && entity === 'line' && !unitId) {
      setError(t('Select a unit first.', 'আগে Unit নির্বাচন করুন।'));
      return;
    }

    if (
      editingId &&
      active === false &&
      !window.confirm(
        entity === 'factory'
          ? t(
              'Deactivate this factory and all its child units and lines? Existing production and IE history will be preserved.',
              'এই Factory এবং এর অধীনস্থ সব Unit ও Line Deactivate হবে। Production ও IE History অক্ষত থাকবে।',
            )
          : entity === 'unit'
            ? t(
                'Deactivate this unit and all its production lines? Existing history will be preserved.',
                'এই Unit এবং এর সব Production Line Deactivate হবে। History অক্ষত থাকবে।',
              )
            : t(
                'Deactivate this production line? Existing history will be preserved.',
                'এই Production Line Deactivate হবে। History অক্ষত থাকবে।',
              ),
      )
    ) return;

    if (
      editingId &&
      active === true &&
      !window.confirm(
        t(
          `Activate this ${entity}? The system will restore child statuses saved during the previous deactivation, where applicable.`,
          `এই ${entity} Activate করবেন? আগে Deactivate করার সময় সংরক্ষিত Child Status প্রযোজ্য ক্ষেত্রে ফিরিয়ে আনা হবে।`,
        ),
      )
    ) return;

    setSaving(true);

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'manage_factory_structure',
        {
          p_action: editingId ? 'update' : 'create',
          p_entity: entity,
          p_id: editingId,
          p_parent_id:
            entity === 'unit'
              ? factoryId || null
              : entity === 'line'
                ? unitId || null
                : null,
          p_code: code.trim(),
          p_name: name.trim(),
          p_address: entity === 'factory' ? address.trim() || null : null,
          p_is_active: active,
        },
      );

      if (rpcError) throw rpcError;
      if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));

      setModal(false);
      setSuccess(
        editingId
          ? t('Record updated successfully.', 'রেকর্ড সফলভাবে আপডেট হয়েছে।')
          : t('Record created successfully.', 'রেকর্ড সফলভাবে তৈরি হয়েছে।'),
      );

      await refreshCurrentData();
    } catch (err) {
      setError(factorySaveError(err, entity, bn));
    } finally {
      setSaving(false);
    }
  }

  async function toggleRecordStatus(
    type: Entity,
    record: FactoryRow | UnitRow | LineRow,
  ) {
    if (statusSavingId || saving || deleteSaving) return;

    const nextStatus = !record.is_active;
    const label =
      type === 'factory'
        ? (record as FactoryRow).factory_name
        : type === 'unit'
          ? (record as UnitRow).unit_name
          : (record as LineRow).line_name;

    const confirmed = window.confirm(
      nextStatus
        ? t(
            `Activate "${label}"?`,
            `"${label}" Activate করবেন?`,
          )
        : type === 'factory'
          ? t(
              `Deactivate "${label}" and all its child units and lines?`,
              `"${label}" এবং এর অধীনস্থ সব Unit ও Line Deactivate করবেন?`,
            )
          : type === 'unit'
            ? t(
                `Deactivate "${label}" and all its production lines?`,
                `"${label}" এবং এর সব Production Line Deactivate করবেন?`,
              )
            : t(
                `Deactivate "${label}"?`,
                `"${label}" Deactivate করবেন?`,
              ),
    );

    if (!confirmed) return;

    setStatusSavingId(record.id);
    clearMessages();

    try {
      const { data, error: rpcError } = await supabase.rpc(
        'manage_factory_structure',
        {
          p_action: 'update',
          p_entity: type,
          p_id: record.id,
          p_parent_id: null,
          p_code:
            type === 'factory'
              ? (record as FactoryRow).factory_code
              : type === 'unit'
                ? (record as UnitRow).unit_code
                : (record as LineRow).line_code,
          p_name:
            type === 'factory'
              ? (record as FactoryRow).factory_name
              : type === 'unit'
                ? (record as UnitRow).unit_name
                : (record as LineRow).line_name,
          p_address:
            type === 'factory'
              ? (record as FactoryRow).address ?? null
              : null,
          p_is_active: nextStatus,
        },
      );

      if (rpcError) throw rpcError;
      if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));

      setSuccess(
        nextStatus
          ? t('Activated successfully.', 'সফলভাবে Activate হয়েছে।')
          : t('Deactivated successfully. History has been preserved.', 'সফলভাবে Deactivate হয়েছে। History সংরক্ষিত আছে।'),
      );

      await refreshCurrentData();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setStatusSavingId(null);
    }
  }

  async function deleteStructure(
    type: Entity,
    id: string,
    displayName: string,
  ) {
    if (deleteSaving || saving || statusSavingId) return;

    const confirmed = window.confirm(
      t(
        `Permanently delete "${displayName}"?\n\nThis operation will NOT delete child records automatically. If any child or business record is linked, the database will block the deletion. For normal operations, use Deactivate instead.`,
        `"${displayName}" স্থায়ীভাবে Delete করবেন?\n\nএই অপারেশন Child Record নিজে থেকে Delete করবে না। কোনো Child বা Business Record যুক্ত থাকলে Database Delete আটকে দেবে। সাধারণ ব্যবহারের জন্য Deactivate করুন।`,
      ),
    );

    if (!confirmed) return;

    setDeleteSaving(true);
    clearMessages();

    try {
      // Deliberately delete only the selected record.
      // Never delete child records as a side effect.
      const { data, error: rpcError } = await supabase.rpc(
        'delete_factory_structure',
        {
          p_entity: type,
          p_id: id,
        },
      );

      if (rpcError) throw rpcError;
      if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));

      if (type === 'factory' && factoryId === id) {
        setFactoryId('');
        setUnitId('');
        setUnits([]);
        setLines([]);
        setSelectedLineIds([]);
      }

      if (type === 'unit' && unitId === id) {
        setUnitId('');
        setLines([]);
        setSelectedLineIds([]);
      }

      setSuccess(
        t(
          'Record permanently deleted.',
          'রেকর্ড স্থায়ীভাবে Delete হয়েছে।',
        ),
      );

      await loadFactories();

      if (type !== 'factory' && factoryId) {
        await loadUnits(factoryId);
      }

      if (type === 'line' && unitId) {
        await loadLines(unitId);
      }

      onChanged();
    } catch (err) {
      setError(
        t(
          `Delete blocked or failed: ${errorText(err)}. Deactivate is recommended when history or linked records exist.`,
          `Delete করা যায়নি: ${errorText(err)}। History বা Linked Record থাকলে Deactivate করাই নিরাপদ।`,
        ),
      );
    } finally {
      setDeleteSaving(false);
    }
  }

  function toggleLine(id: string) {
    setSelectedLineIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  }

  function toggleAllLines() {
    setSelectedLineIds(
      allLinesSelected ? [] : lines.map((line) => line.id),
    );
  }

  function openBulkCreate() {
    if (!selectedFactory?.is_active || !selectedUnit?.is_active) return;

    clearMessages();
    setBulkNamePrefix('Sewing Line');

    const a = lines.find((line) => /^Sewing Line A$/i.test(line.line_name.trim()));
    const b = lines.find((line) => /^Sewing Line B$/i.test(line.line_name.trim()));

    const aCode = a?.line_code.trim().toUpperCase() ?? '';
    const bCode = b?.line_code.trim().toUpperCase() ?? '';

    const prefix =
      aCode.endsWith('A') &&
      bCode.endsWith('B') &&
      aCode.slice(0, -1) === bCode.slice(0, -1)
        ? aCode.slice(0, -1)
        : '';

    setBulkCodePrefix(prefix);
    setBulkStart('C');
    setBulkEnd('U');
    setBulkCreateModal(true);
  }

  async function createBulkLines() {
    if (
      bulkCreating ||
      !selectedFactory?.is_active ||
      !selectedUnit?.is_active ||
      !unitId
    ) return;

    const targetUnit = unitId;
    const namePrefix = bulkNamePrefix.trim();
    const codePrefix = bulkCodePrefix.trim().toUpperCase();

    if (!namePrefix || !codePrefix || !bulkLetters.length) {
      setError(
        t(
          'Enter valid name prefix, code prefix and A–Z range.',
          'সঠিক নাম Prefix, কোড Prefix এবং A–Z Range দিন।',
        ),
      );
      return;
    }

    setBulkCreating(true);
    clearMessages();

    let created = 0;
    let skipped = 0;
    const failed: string[] = [];

    try {
      const { data: current, error: lookupError } = await supabase
        .from('production_lines')
        .select('id,unit_id,line_code,line_name,is_active')
        .eq('unit_id', targetUnit);

      if (lookupError) throw lookupError;

      const known = [...((current ?? []) as LineRow[])];

      for (const letter of bulkLetters) {
        const lineName = `${namePrefix} ${letter}`;
        const lineCode = `${codePrefix}${letter}`;

        const nameMatch = known.find(
          (line) => line.line_name.trim().toLowerCase() === lineName.toLowerCase(),
        );

        const codeMatch = known.find(
          (line) => line.line_code.trim().toUpperCase() === lineCode,
        );

        if (nameMatch && codeMatch && nameMatch.id === codeMatch.id) {
          skipped++;
          continue;
        }

        if (nameMatch || codeMatch) {
          failed.push(`${lineName} (${lineCode}): ${t('Name/code conflict.', 'নাম বা কোডের দ্বন্দ্ব।')}`);
          continue;
        }

        try {
          const { data, error: rpcError } = await supabase.rpc(
            'manage_factory_structure',
            {
              p_action: 'create',
              p_entity: 'line',
              p_id: null,
              p_parent_id: targetUnit,
              p_code: lineCode,
              p_name: lineName,
              p_address: null,
              p_is_active: true,
            },
          );

          if (rpcError) throw rpcError;
          if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));

          created++;
          known.push({
            id: `created-${letter}`,
            unit_id: targetUnit,
            line_code: lineCode,
            line_name: lineName,
            is_active: true,
          } as LineRow);
        } catch (err) {
          failed.push(`${lineName} (${lineCode}): ${errorText(err)}`);
        }
      }

      await loadLines(targetUnit);
      if (created > 0) onChanged();

      if (failed.length) {
        setError(
          t(
            `Created: ${created}; skipped: ${skipped}; failed: ${failed.length}. ${failed.join(' | ')}`,
            `তৈরি: ${created}; আগে থেকেই আছে: ${skipped}; ব্যর্থ: ${failed.length}। ${failed.join(' | ')}`,
          ),
        );
      } else {
        setSuccess(
          t(
            `Created ${created} lines; ${skipped} already existed.`,
            `${created}টি Line তৈরি হয়েছে; ${skipped}টি আগে থেকেই ছিল।`,
          ),
        );
      }

      setBulkCreateModal(false);
    } catch (err) {
      setError(t(`Bulk create failed: ${errorText(err)}`, `Bulk Create ব্যর্থ: ${errorText(err)}`));
    } finally {
      setBulkCreating(false);
    }
  }

  const entityName =
    entity === 'factory'
      ? t('Factory', 'ফ্যাক্টরি')
      : entity === 'unit'
        ? t('Sewing Unit', 'সেলাই ইউনিট')
        : t('Production Line', 'প্রোডাকশন লাইন');

  const selectedCount = selectedLineIds.length;
  const selectedLines = useMemo(() => lines.filter(row => selectedLineIds.includes(row.id)), [lines, selectedLineIds]);
  const selectedActiveCount = selectedLines.filter(row => row.is_active).length;
  const selectedInactiveCount = selectedLines.length - selectedActiveCount;
  const lineBusy = lineRunning || bulkCreating || deleteSaving || saving || !!statusSavingId;
  const ActionIcon = lineDialog?.mode === 'activate' ? Power : lineDialog?.mode === 'deactivate' ? CircleOff : Trash2;
  const resultSuccess = lineResults?.filter(row => row.ok).length ?? 0;
  const resultFailed = lineResults?.filter(row => !row.ok).length ?? 0;

  function openLineAction(mode: LineAction, rows: LineRow[]) {
    if (lineBusy || lineDialog || !rows.length) return;
    if (mode === 'activate' && (!selectedFactory?.is_active || !selectedUnit?.is_active)) {
      setError(t('Activate the parent factory and unit first.', 'আগে Parent Factory ও Unit Activate করুন।'));
      return;
    }
    const targets = rows.filter(row => mode === 'activate' ? !row.is_active : mode === 'deactivate' ? row.is_active : true);
    if (!targets.length) return;
    clearMessages();
    setLineConfirmation('');
    setLineResults(null);
    setLineActionError('');
    setLineDialog({mode, rows: targets});
  }

  function closeLineAction() {
    if (lineLock.current) return;
    setLineDialog(null);
    setLineConfirmation('');
    setLineResults(null);
    setLineActionError('');
  }

  async function executeLineAction() {
    if (!lineDialog || lineLock.current || lineResults) return;
    const {mode, rows} = lineDialog;
    if (mode === 'delete' && lineConfirmation.trim() !== 'DELETE') return;
    lineLock.current = true;
    setLineRunning(true);
    setLineActionError('');
    const results: LineResult[] = [];
    try {
      if (mode === 'delete') {
        // Each existing server-side RPC authorizes, checks and audits separately.
        for (const row of rows) {
          try {
            const {data, error: rpcError} = await supabase.rpc('delete_factory_structure', {p_entity: 'line', p_id: row.id});
            if (rpcError) throw rpcError;
            if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));
            results.push({id: row.id, name: row.line_name, code: row.line_code, ok: true, message: t('Permanently deleted.', 'স্থায়ীভাবে Delete হয়েছে।')});
          } catch (err) {
            results.push({id: row.id, name: row.line_name, code: row.line_code, ok: false, message: errorText(err)});
          }
        }
      } else {
        try {
          const {data, error: rpcError} = await supabase.rpc('manage_production_lines_status', {p_line_ids: rows.map(row => row.id), p_is_active: mode === 'activate'});
          if (rpcError) throw rpcError;
          if (!rpcSucceeded(data)) throw new Error(rpcFailure(data));
          rows.forEach(row => results.push({id: row.id, name: row.line_name, code: row.line_code, ok: true, message: mode === 'activate' ? t('Activated.', 'Activate হয়েছে।') : t('Deactivated.', 'Deactivate হয়েছে।')}));
        } catch (err) {
          rows.forEach(row => results.push({id: row.id, name: row.line_name, code: row.line_code, ok: false, message: errorText(err)}));
        }
      }
      setLineResults(results);
      const completed = results.filter(row => row.ok).length;
      const successfulIds = new Set(results.filter(row => row.ok).map(row => row.id));
      setSelectedLineIds(previous => previous.filter(id => !successfulIds.has(id)));
      if (completed) {
        try {
          if (unitId) await loadLines(unitId);
          onChanged();
        } catch (err) {
          setLineActionError(t(`Action completed, but refresh failed: ${errorText(err)}`, `অপারেশন হয়েছে, কিন্তু Refresh ব্যর্থ: ${errorText(err)}`));
        }
      }
    } finally {
      lineLock.current = false;
      setLineRunning(false);
    }
  }


  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: t('Total Factories', 'মোট ফ্যাক্টরি'),
            value: loading ? '...' : factories.length,
            icon: Factory,
            style: 'bg-blue-50 text-blue-600',
          },
          {
            label: t('Sewing Units', 'সেলাই ইউনিট'),
            value: unitLoading ? '...' : units.length,
            icon: Building2,
            style: 'bg-violet-50 text-violet-600',
          },
          {
            label: t('Production Lines', 'প্রোডাকশন লাইন'),
            value: lineLoading ? '...' : lines.length,
            icon: Activity,
            style: 'bg-emerald-50 text-emerald-600',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className={`${cardClass} p-5`}>
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.style}`}>
                <Icon size={20} />
              </div>
              <div className="mt-4 text-2xl font-bold text-slate-900">{item.value}</div>
              <div className="mt-1 text-xs text-slate-500">{item.label}</div>
            </div>
          );
        })}
      </div>

      <Notice
        error={error}
        success={success}
        onClose={clearMessages}
      />

      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {t('Factory Directory', 'ফ্যাক্টরি তালিকা')}
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              {t('Manage factories and their operational status.', 'ফ্যাক্টরি ও এর কার্যক্রমের Status পরিচালনা করুন।')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secondaryClass}
              disabled={lineBusy || !!lineDialog}
              onClick={() => void refreshCurrentData()}
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              {t('Refresh', 'রিফ্রেশ')}
            </button>

            <button
              type="button"
              className={primaryClass}
              onClick={() => openForm('factory')}
            >
              <Plus size={15} />
              {t('Add Factory', 'ফ্যাক্টরি যোগ')}
            </button>
          </div>
        </div>

        <div className="p-4">
          <div className="flex max-w-md items-center gap-2 rounded-xl border border-slate-200 px-3">
            <Search size={16} className="text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search factory...', 'ফ্যাক্টরি খুঁজুন...')}
              className="w-full bg-transparent py-3 text-sm outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-4">{t('Factory', 'ফ্যাক্টরি')}</th>
                <th className="p-4">{t('Address', 'ঠিকানা')}</th>
                <th className="p-4">{t('Status', 'স্ট্যাটাস')}</th>
                <th className="p-4 text-right">{t('Actions', 'অ্যাকশন')}</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-sm text-slate-400">
                    {t('Loading...', 'লোড হচ্ছে...')}
                  </td>
                </tr>
              ) : filteredFactories.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-sm text-slate-400">
                    {t('No factories found.', 'কোনো ফ্যাক্টরি পাওয়া যায়নি।')}
                  </td>
                </tr>
              ) : filteredFactories.map((row) => (
                <tr
                  key={row.id}
                  className={factoryId === row.id ? 'bg-blue-50' : 'hover:bg-slate-50'}
                >
                  <td className="p-4">
                    <button
                      type="button"
                      className="text-left"
                      onClick={() => selectFactory(row.id)}
                    >
                      <div className="text-sm font-semibold text-slate-800">{row.factory_name}</div>
                      <div className="mt-1 text-xs text-slate-400">{row.factory_code}</div>
                    </button>
                  </td>

                  <td className="p-4 text-xs text-slate-500">{row.address || '—'}</td>

                  <td className="p-4">
                    <Status value={row.is_active ? 'ACTIVE' : 'INACTIVE'} />
                  </td>

                  <td className="p-4">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className={secondaryClass}
                        aria-label="Edit factory"
                        disabled={lineBusy || !!lineDialog}
                        onClick={() => openForm('factory', row)}
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        type="button"
                        className={secondaryClass}
                        aria-label={row.is_active ? 'Deactivate factory' : 'Activate factory'}
                        disabled={lineBusy || !!lineDialog}
                        onClick={() => void toggleRecordStatus('factory', row)}
                      >
                        {statusSavingId === row.id
                          ? <RefreshCw size={14} className="animate-spin" />
                          : <Power size={14} />}
                      </button>

                      <button
                        type="button"
                        className={dangerClass}
                        aria-label="Permanently delete factory"
                        disabled={lineBusy || !!lineDialog}
                        onClick={() => void deleteStructure(
                          'factory',
                          row.id,
                          `${row.factory_name} (${row.factory_code})`,
                        )}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className={cardClass}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('Sewing Units', 'সেলাই ইউনিট')}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {selectedFactory?.factory_name ?? t('Select a factory', 'ফ্যাক্টরি নির্বাচন করুন')}
                {selectedFactory && !selectedFactory.is_active
                  ? ` · ${t('Inactive factory', 'নিষ্ক্রিয় ফ্যাক্টরি')}`
                  : ''}
              </p>
            </div>

            <button
              type="button"
              className={primaryClass}
              disabled={!selectedFactory?.is_active}
              onClick={() => openForm('unit')}
            >
              <Plus size={14} />
              {t('Add Unit', 'ইউনিট যোগ')}
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {unitLoading ? (
              <p className="p-5 text-xs text-slate-400">{t('Loading...', 'লোড হচ্ছে...')}</p>
            ) : units.length === 0 ? (
              <p className="p-5 text-xs text-slate-400">{t('No units found.', 'কোনো ইউনিট পাওয়া যায়নি।')}</p>
            ) : units.map((row) => (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-3 p-4 ${unitId === row.id ? 'bg-blue-50' : ''}`}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => selectUnit(row.id)}
                >
                  <div className="text-sm font-semibold text-slate-800">{row.unit_name}</div>
                  <div className="mt-1 text-xs text-slate-400">{row.unit_code}</div>
                </button>

                <Status value={row.is_active ? 'ACTIVE' : 'INACTIVE'} />

                <button
                  type="button"
                  className={secondaryClass}
                  aria-label="Edit unit"
                  disabled={lineBusy || !!lineDialog}
                  onClick={() => openForm('unit', row)}
                >
                  <Pencil size={14} />
                </button>

                <button
                  type="button"
                  className={secondaryClass}
                  aria-label={row.is_active ? 'Deactivate unit' : 'Activate unit'}
                  disabled={lineBusy || !!lineDialog}
                  onClick={() => void toggleRecordStatus('unit', row)}
                >
                  {statusSavingId === row.id
                    ? <RefreshCw size={14} className="animate-spin" />
                    : <Power size={14} />}
                </button>

                <button
                  type="button"
                  className={dangerClass}
                  aria-label="Permanently delete unit"
                  disabled={lineBusy || !!lineDialog}
                  onClick={() => void deleteStructure(
                    'unit',
                    row.id,
                    `${row.unit_name} (${row.unit_code})`,
                  )}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className={cardClass}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t('Production Lines', 'প্রোডাকশন লাইন')}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {selectedUnit?.unit_name ?? t('Select a unit', 'ইউনিট নির্বাচন করুন')}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryClass}
                disabled={!selectedFactory?.is_active || !selectedUnit?.is_active || lineLoading || lineBusy || !!lineDialog}
                onClick={openBulkCreate}
              >
                <Plus size={14} />
                {t('Bulk Create', 'একসঙ্গে তৈরি')}
              </button>

              <button
                type="button"
                className={primaryClass}
                disabled={!selectedFactory?.is_active || !selectedUnit?.is_active || lineBusy || !!lineDialog}
                onClick={() => openForm('line')}
              >
                <Plus size={14} />
                {t('Add Line', 'লাইন যোগ')}
              </button>
            </div>
          </div>

          <div className="border-b border-slate-100 bg-slate-50/60 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={toggleAllLines} disabled={lineBusy || !!lineDialog || lineLoading || !lines.length}
                className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs font-semibold text-slate-600 hover:text-blue-700 disabled:opacity-40">
                {allLinesSelected ? <CheckSquare size={19} className="text-blue-600"/> : <Square size={19}/>}
                {allLinesSelected ? t('Deselect All','সব বাদ দিন') : t('Select All','সব নির্বাচন করুন')}
              </button>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${selectedCount ? 'bg-blue-100 text-blue-700' : 'bg-slate-200/60 text-slate-500'}`}>{selectedCount} {t('selected','টি নির্বাচিত')} / {lines.length}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" title={t('Activate selected inactive lines','নির্বাচিত Inactive Line Activate করুন')}
                disabled={!selectedInactiveCount || lineBusy || !!lineDialog || !selectedFactory?.is_active || !selectedUnit?.is_active}
                onClick={() => openLineAction('activate', selectedLines)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-1 py-3 text-emerald-700 transition hover:border-emerald-400 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-40">
                <Power size={19}/><span className="text-[11px] font-semibold">{t('Activate','Activate')}</span><span className="text-[10px] opacity-75">{selectedInactiveCount} {t('eligible','প্রযোজ্য')}</span>
              </button>
              <button type="button" title={t('Deactivate selected active lines','নির্বাচিত Active Line Deactivate করুন')}
                disabled={!selectedActiveCount || lineBusy || !!lineDialog}
                onClick={() => openLineAction('deactivate', selectedLines)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-1 py-3 text-amber-700 transition hover:border-amber-400 hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-40">
                <CircleOff size={19}/><span className="text-[11px] font-semibold">{t('Deactivate','Deactivate')}</span><span className="text-[10px] opacity-75">{selectedActiveCount} {t('eligible','প্রযোজ্য')}</span>
              </button>
              <button type="button" title={t('Permanently delete selected lines','নির্বাচিত Line স্থায়ীভাবে Delete করুন')}
                disabled={!selectedCount || lineBusy || !!lineDialog}
                onClick={() => openLineAction('delete', selectedLines)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-1 py-3 text-rose-700 transition hover:border-rose-400 hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-40">
                <Trash2 size={19}/><span className="text-[11px] font-semibold">{t('Delete','Delete')}</span><span className="text-[10px] opacity-75">{selectedCount} {t('selected','নির্বাচিত')}</span>
              </button>
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {lineLoading ? <p className="p-5 text-xs text-slate-400">{t('Loading...','লোড হচ্ছে...')}</p> : !lines.length ? <p className="p-5 text-xs text-slate-400">{t('No lines found.','কোনো লাইন পাওয়া যায়নি।')}</p> : lines.map(row => (
              <div key={row.id} className={`flex flex-wrap items-center gap-2 px-3 py-3 transition sm:flex-nowrap sm:px-4 ${selectedLineIds.includes(row.id) ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}>
                <input type="checkbox" checked={selectedLineIds.includes(row.id)} disabled={lineBusy || !!lineDialog} onChange={() => toggleLine(row.id)} aria-label={`Select ${row.line_name}`} className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-blue-600"/>
                <div className="min-w-0 flex-1"><div className="break-words text-sm font-semibold text-slate-800">{row.line_name}</div><div className="mt-1 text-xs text-slate-400">{row.line_code}</div></div>
                <Status value={row.is_active ? 'ACTIVE' : 'INACTIVE'}/>
                <div className="ml-auto flex shrink-0 items-center gap-0.5">
                  <LineIconButton label={t('Edit line','Line সম্পাদনা')} tone="edit" disabled={lineBusy || !!lineDialog} onClick={() => openForm('line',row)}><Pencil size={16}/></LineIconButton>
                  <LineIconButton label={row.is_active ? t('Deactivate line','Line Deactivate') : t('Activate line','Line Activate')} tone={row.is_active ? 'deactivate' : 'activate'} disabled={lineBusy || !!lineDialog || (!row.is_active && (!selectedFactory?.is_active || !selectedUnit?.is_active))} onClick={() => openLineAction(row.is_active ? 'deactivate' : 'activate',[row])}>{row.is_active ? <CircleOff size={16}/> : <Power size={16}/>}</LineIconButton>
                  <LineIconButton label={t('Permanently delete line','Line স্থায়ীভাবে Delete')} tone="delete" disabled={lineBusy || !!lineDialog} onClick={() => openLineAction('delete',[row])}><Trash2 size={16}/></LineIconButton>
                </div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-400">
            {t(
              'Use Activate/Deactivate for normal operations. Permanent Delete is only for records without linked data.',
              'সাধারণ ব্যবহারে Activate/Deactivate করুন। Linked Data না থাকলেই শুধু Permanent Delete ব্যবহার করুন।',
            )}
          </div>
        </section>
      </div>

      {lineDialog && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="line-action-title" className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className={`flex items-start gap-3 border-b p-5 ${lineDialog.mode === 'delete' ? 'border-rose-100 bg-rose-50' : lineDialog.mode === 'deactivate' ? 'border-amber-100 bg-amber-50' : 'border-emerald-100 bg-emerald-50'}`}>
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${lineDialog.mode === 'delete' ? 'bg-rose-100 text-rose-600' : lineDialog.mode === 'deactivate' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}><ActionIcon size={23}/></div>
              <div className="min-w-0 flex-1">
                <h3 id="line-action-title" className="font-bold text-slate-900">{lineDialog.mode === 'delete' ? t('Permanent Delete','স্থায়ীভাবে Delete') : lineDialog.mode === 'activate' ? t('Activate Production Lines','Production Line Activate') : t('Deactivate Production Lines','Production Line Deactivate')}</h3>
                <p className="mt-1 text-xs text-slate-600">{selectedUnit?.unit_name} · {lineDialog.rows.length} {t('target lines','টি Line')}</p>
              </div>
              <button type="button" aria-label="Close" title={t('Close','বন্ধ')} disabled={lineRunning} onClick={closeLineAction} className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 disabled:opacity-40"><X size={20}/></button>
            </div>
            <div className="space-y-4 p-5">
              {lineResults ? <>
                <div aria-live="polite" className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><div className="flex items-center gap-2 text-xs font-semibold text-emerald-700"><CheckCircle2 size={16}/>{t('Successful','সফল')}</div><div className="mt-1 text-2xl font-bold text-emerald-800">{resultSuccess}</div></div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3"><div className="flex items-center gap-2 text-xs font-semibold text-rose-700"><ShieldAlert size={16}/>{t('Failed / Blocked','ব্যর্থ / আটকে গেছে')}</div><div className="mt-1 text-2xl font-bold text-rose-800">{resultFailed}</div></div>
                </div>
                <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                  {lineResults.map(item => <div key={item.id} className="flex items-start gap-2 border-b border-slate-100 p-3 last:border-0">
                    {item.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600"/> : <AlertTriangle size={17} className="mt-0.5 shrink-0 text-rose-600"/>}
                    <div className="min-w-0"><p className="break-words text-xs font-semibold text-slate-800">{item.name} ({item.code})</p><p className={`mt-1 break-words text-xs leading-5 ${item.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{item.message}</p></div>
                  </div>)}
                </div>
                {lineDialog.mode === 'delete' && resultFailed > 0 && <p className="text-xs leading-5 text-slate-500">{t('Linked records may block deletion. Deactivate blocked lines to preserve history. Review the reason before retrying.','Linked Record থাকলে Delete আটকে যেতে পারে। History রাখতে ব্যর্থ Line Deactivate করুন। আবার চেষ্টা করার আগে কারণ দেখুন।')}</p>}
              </> : <>
                <div className={`flex gap-2 rounded-xl border p-3 text-xs leading-5 ${lineDialog.mode === 'delete' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-blue-100 bg-blue-50 text-blue-800'}`}>
                  {lineDialog.mode === 'delete' ? <AlertTriangle size={18} className="shrink-0"/> : <Info size={18} className="shrink-0"/>}
                  <p>{lineDialog.mode === 'delete' ? t('This cannot be undone. Each line is checked separately by the database. Linked records can block deletion; other lines may still be deleted. Linked records are not automatically removed.','এটি ফেরানো যাবে না। Database প্রতিটি Line আলাদাভাবে যাচাই করবে। Linked Record থাকলে Delete আটকে যাবে, অন্য Line Delete হতে পারে। Linked Record স্বয়ংক্রিয়ভাবে Delete হবে না।') : t('Only eligible lines will be updated. Production and IE history will not be deleted.','শুধু প্রযোজ্য Line-এর Status পরিবর্তন হবে। Production ও IE History Delete হবে না।')}</p>
                </div>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200">
                  {lineDialog.rows.map(row => <div key={row.id} className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5 text-xs last:border-0"><div className="min-w-0"><span className="font-semibold text-slate-800">{row.line_name}</span><span className="ml-2 text-slate-400">{row.line_code}</span></div><Status value={row.is_active ? 'ACTIVE' : 'INACTIVE'}/></div>)}
                </div>
                {lineDialog.mode === 'delete' && <label className="block text-xs font-semibold text-slate-700">{t('Type DELETE to confirm','নিশ্চিত করতে DELETE লিখুন')}<input autoComplete="off" value={lineConfirmation} disabled={lineRunning} onChange={event => setLineConfirmation(event.target.value)} placeholder="DELETE" className="mt-2 w-full rounded-xl border border-rose-200 px-3 py-2.5 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100 disabled:opacity-50"/></label>}
                {lineRunning && <p role="status" className="flex items-center gap-2 text-xs text-slate-600"><RefreshCw size={15} className="animate-spin"/>{t('Processing, please wait…','প্রক্রিয়া চলছে, অপেক্ষা করুন…')}</p>}
              </>}
              {lineActionError && <p role="alert" className="break-words text-xs text-rose-600">{lineActionError}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 p-4">
              <button type="button" disabled={lineRunning} onClick={closeLineAction} className={secondaryClass}>{lineResults ? t('Done','শেষ') : t('Cancel','বাতিল')}</button>
              {!lineResults && <button type="button" disabled={lineRunning || (lineDialog.mode === 'delete' && lineConfirmation.trim() !== 'DELETE')} onClick={() => void executeLineAction()} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 ${lineDialog.mode === 'delete' ? 'bg-rose-600 hover:bg-rose-700' : lineDialog.mode === 'deactivate' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                {lineRunning ? <RefreshCw size={15} className="animate-spin"/> : <ActionIcon size={15}/>}
                {lineDialog.mode === 'delete' ? t('Delete permanently','স্থায়ীভাবে Delete') : lineDialog.mode === 'activate' ? t('Confirm activation','Activate নিশ্চিত করুন') : t('Confirm deactivation','Deactivate নিশ্চিত করুন')}
              </button>}
            </div>
          </div>
        </div>
      )}

      {bulkCreateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="bulk-line-title" className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h3 id="bulk-line-title" className="font-bold text-slate-900">
                  {t('Bulk Create Production Lines', 'একসঙ্গে Production Line তৈরি')}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {selectedFactory?.factory_name} / {selectedUnit?.unit_name}
                </p>
              </div>
              <button
                type="button"
                disabled={bulkCreating}
                onClick={() => setBulkCreateModal(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form
              className="space-y-4 p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void createBulkLines();
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600">
                  {t('Name prefix', 'নামের Prefix')} *
                  <input
                    required
                    disabled={bulkCreating}
                    value={bulkNamePrefix}
                    onChange={(event) => setBulkNamePrefix(event.target.value)}
                    className={`${inputClass} mt-2`}
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-600">
                  {t('Code prefix', 'কোডের Prefix')} *
                  <input
                    required
                    disabled={bulkCreating}
                    value={bulkCodePrefix}
                    onChange={(event) => setBulkCodePrefix(event.target.value.toUpperCase())}
                    className={`${inputClass} mt-2`}
                  />
                </label>

                <label className="block text-xs font-semibold text-slate-600">
                  {t('Start letter', 'শুরুর অক্ষর')}
                  <select
                    disabled={bulkCreating}
                    value={bulkStart}
                    onChange={(event) => setBulkStart(event.target.value)}
                    className={`${inputClass} mt-2`}
                  >
                    {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => (
                      <option key={letter} value={letter}>{letter}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-slate-600">
                  {t('End letter', 'শেষের অক্ষর')}
                  <select
                    disabled={bulkCreating}
                    value={bulkEnd}
                    onChange={(event) => setBulkEnd(event.target.value)}
                    className={`${inputClass} mt-2`}
                  >
                    {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => (
                      <option key={letter} value={letter}>{letter}</option>
                    ))}
                  </select>
                </label>
              </div>

              <p className="text-xs text-slate-500">
                {t(
                  'Matching lines are skipped. Name/code conflicts are not overwritten.',
                  'একই Line থাকলে বাদ যাবে। নাম বা কোডের দ্বন্দ্ব হলে পরিবর্তন করা হবে না।',
                )}
              </p>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200">
                {bulkPreview.map((item) => (
                  <div key={item.letter} className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-xs last:border-0">
                    <span>{item.name} <span className="text-slate-400">({item.code})</span></span>
                    <span className={
                      item.status === 'new'
                        ? 'text-emerald-600'
                        : item.status === 'conflict'
                          ? 'text-red-600'
                          : 'text-slate-500'
                    }>
                      {item.status === 'new'
                        ? t('New', 'নতুন')
                        : item.status === 'exists'
                          ? t('Exists', 'আছে')
                          : t('Conflict', 'দ্বন্দ্ব')}
                    </span>
                  </div>
                ))}
              </div>

              {!bulkLetters.length && (
                <p className="text-xs text-red-600">
                  {t('Start letter must not be after end letter.', 'শুরুর অক্ষর শেষের অক্ষরের পরে হতে পারবে না।')}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={bulkCreating}
                  className={secondaryClass}
                  onClick={() => setBulkCreateModal(false)}
                >
                  {t('Cancel', 'বাতিল')}
                </button>

                <button
                  type="submit"
                  disabled={
                    bulkCreating ||
                    !bulkLetters.length ||
                    !bulkNamePrefix.trim() ||
                    !bulkCodePrefix.trim()
                  }
                  className={primaryClass}
                >
                  {bulkCreating && <RefreshCw size={14} className="animate-spin" />}
                  {bulkCreating
                    ? t('Creating...', 'তৈরি হচ্ছে...')
                    : `${t('Create', 'তৈরি')} ${bulkPreview.filter((item) => item.status === 'new').length} ${t('Lines', 'টি Line')}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="factory-dialog-title"
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <h3 id="factory-dialog-title" className="font-bold text-slate-900">
                {editingId ? t('Edit', 'সম্পাদনা') : t('Create', 'তৈরি করুন')}
                {' — '}
                {entityName}
              </h3>

              <button
                type="button"
                disabled={saving}
                onClick={() => setModal(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form
              className="space-y-4 p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <label className="block text-xs font-semibold text-slate-600">
                {t('Code', 'কোড')} *
                <input
                  required
                  disabled={saving}
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  className={`${inputClass} mt-2`}
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                {t('Name', 'নাম')} *
                <input
                  required
                  disabled={saving}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={`${inputClass} mt-2`}
                />
              </label>

              {entity === 'factory' && (
                <label className="block text-xs font-semibold text-slate-600">
                  {t('Address', 'ঠিকানা')}
                  <textarea
                    rows={3}
                    disabled={saving}
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                    className={`${inputClass} mt-2`}
                  />
                </label>
              )}

              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={active}
                  disabled={saving}
                  onChange={(event) => setActive(event.target.checked)}
                  className="accent-blue-600"
                />
                {t('Active', 'সক্রিয়')}
              </label>

              {editingId && (
                <div className={`rounded-xl border p-3 text-xs leading-5 ${
                  active
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}>
                  <strong>
                    {active
                      ? t('Activation', 'Activate')
                      : t('Deactivation', 'Deactivate')}
                  </strong>
                  <p className="mt-1">
                    {entity === 'factory'
                      ? t(
                          'Factory status changes are managed by the database. Deactivation affects child units and lines; saved history remains.',
                          'Factory Status Database পরিচালনা করবে। Deactivate করলে Child Unit ও Line প্রভাবিত হবে; History থাকবে।',
                        )
                      : entity === 'unit'
                        ? t(
                            'Unit status changes also affect its production lines. Saved history remains.',
                            'Unit Status পরিবর্তনে এর Production Line-গুলোও প্রভাবিত হবে। History থাকবে।',
                          )
                        : t(
                            'Only this production line status will change. Existing history remains.',
                            'শুধু এই Production Line-এর Status পরিবর্তন হবে। History থাকবে।',
                          )}
                  </p>
                </div>
              )}

              {error && (
                <p role="alert" className="text-xs text-red-600">{error}</p>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  className={secondaryClass}
                  onClick={() => setModal(false)}
                >
                  {t('Cancel', 'বাতিল')}
                </button>

                <button type="submit" disabled={saving} className={primaryClass}>
                  {saving && <RefreshCw size={14} className="animate-spin" />}
                  {saving ? t('Saving...', 'সেভ হচ্ছে...') : t('Save', 'সেভ')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
