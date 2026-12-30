
import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import { supabase } from '../lib/supabase';

export type Operator = {
  id: string;
  factory_id: string;
  unit_id: string;
  line_id: string | null;
  employee_id: string;
  card_number: string | null;
  employee_name: string;
  designation: string | null;
  joining_date: string | null;
  gender: string | null;
  category: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type OperatorInput = {
  employee_id: string;
  employee_name: string;
  card_number?: string | null;
  designation?: string | null;
  joining_date?: string | null;
  gender?: string | null;
  category?: string | null;
  line_id?: string | null;
};

export type OperatorImportResult = {
  inserted: number;
  updated: number;
  failed: number;
  errors: string[];
};

export type OperatorDeleteResult = {
  success: boolean;
  [key: string]: unknown;
};

type Scope = {
  factoryId: string;
  unitId: string;
  lineId: string | null;
};

const COLUMNS =
  'id, factory_id, unit_id, line_id, employee_id, card_number, employee_name, designation, joining_date, gender, category, is_active, created_at, updated_at';

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Unable to complete the request.';
}

function cleanText(
  value?: string | null,
): string | null {
  return value?.trim() || null;
}

function parseDeleteResult(
  data: unknown,
): OperatorDeleteResult {
  if (
    typeof data !== 'object' ||
    data === null ||
    Array.isArray(data)
  ) {
    throw new Error(
      'Delete operation returned an invalid response.',
    );
  }

  const result = data as Record<string, unknown>;

  if (result.success !== true) {
    throw new Error(
      typeof result.message === 'string'
        ? result.message
        : 'Operator deletion was not successful.',
    );
  }

  return result as OperatorDeleteResult;
}

export function useOperators(scope?: Scope) {
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ==========================================
  // LOAD OPERATORS
  // ==========================================

  const loadOperators = useCallback(async () => {
    if (!scope?.factoryId || !scope.unitId) {
      setOperators([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from('operators')
        .select(COLUMNS)
        .eq('factory_id', scope.factoryId)
        .eq('unit_id', scope.unitId)
        .order('employee_id', {
          ascending: true,
        });

      if (scope.lineId) {
        query = query.eq('line_id', scope.lineId);
      }

      const {
        data,
        error: queryError,
      } = await query;

      if (queryError) {
        throw queryError;
      }

      setOperators((data ?? []) as Operator[]);
    } catch (err) {
      setOperators([]);
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    scope?.factoryId,
    scope?.unitId,
    scope?.lineId,
  ]);

  useEffect(() => {
    void loadOperators();
  }, [loadOperators]);

  // ==========================================
  // CREATE OPERATOR
  // ==========================================

  const createOperator = async (
    input: OperatorInput,
  ) => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    if (
      !input.employee_id.trim() ||
      !input.employee_name.trim()
    ) {
      throw new Error(
        'Employee ID and Employee Name are required.',
      );
    }

    setSaving(true);

    try {
      const { error: insertError } =
        await supabase
          .from('operators')
          .insert({
            factory_id: scope.factoryId,
            unit_id: scope.unitId,
            line_id:
              input.line_id ??
              scope.lineId ??
              null,
            employee_id:
              input.employee_id.trim(),
            employee_name:
              input.employee_name.trim(),
            card_number:
              cleanText(input.card_number),
            designation:
              cleanText(input.designation),
            joining_date:
              input.joining_date || null,
            gender:
              cleanText(input.gender),
            category:
              cleanText(input.category),
          });

      if (insertError) {
        throw new Error(
          getErrorMessage(insertError),
        );
      }

      await loadOperators();

      return {
        success: true,
        error: null,
      };
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // UPDATE OPERATOR
  // ==========================================

  const updateOperator = async (
    id: string,
    input: OperatorInput,
  ) => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    if (
      !input.employee_id.trim() ||
      !input.employee_name.trim()
    ) {
      throw new Error(
        'Employee ID and Employee Name are required.',
      );
    }

    setSaving(true);

    try {
      let query = supabase
        .from('operators')
        .update({
          employee_id:
            input.employee_id.trim(),
          employee_name:
            input.employee_name.trim(),
          card_number:
            cleanText(input.card_number),
          designation:
            cleanText(input.designation),
          joining_date:
            input.joining_date || null,
          gender:
            cleanText(input.gender),
          category:
            cleanText(input.category),
          line_id:
            input.line_id ?? null,
        })
        .eq('id', id)
        .eq('factory_id', scope.factoryId)
        .eq('unit_id', scope.unitId);

      if (scope.lineId) {
        query = query.eq(
          'line_id',
          scope.lineId,
        );
      }

      const {
        data,
        error: updateError,
      } = await query
        .select(COLUMNS)
        .maybeSingle();

      if (updateError) {
        throw new Error(
          getErrorMessage(updateError),
        );
      }

      if (!data) {
        throw new Error(
          'Update denied or operator is not accessible.',
        );
      }

      await loadOperators();

      return {
        success: true,
        error: null,
      };
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // ACTIVATE / DEACTIVATE OPERATOR
  // ==========================================

  const setOperatorStatus = async (
    id: string,
    isActive: boolean,
  ) => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    setSaving(true);

    try {
      let query = supabase
        .from('operators')
        .update({
          is_active: isActive,
        })
        .eq('id', id)
        .eq('factory_id', scope.factoryId)
        .eq('unit_id', scope.unitId);

      if (scope.lineId) {
        query = query.eq(
          'line_id',
          scope.lineId,
        );
      }

      const {
        data,
        error: updateError,
      } = await query
        .select(COLUMNS)
        .maybeSingle();

      if (updateError) {
        throw new Error(
          getErrorMessage(updateError),
        );
      }

      if (!data) {
        throw new Error(
          'Status update denied or operator is not accessible.',
        );
      }

      await loadOperators();

      return {
        success: true,
        error: null,
      };
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // EXCEL IMPORT
  // INSERT NEW + UPDATE EXISTING
  // ==========================================

  const importOperators = async (
    rows: OperatorInput[],
  ): Promise<OperatorImportResult> => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    const result: OperatorImportResult = {
      inserted: 0,
      updated: 0,
      failed: 0,
      errors: [],
    };

    if (rows.length === 0) {
      return result;
    }

    setSaving(true);

    try {
      const ids = [
        ...new Set(
          rows
            .map(row =>
              row.employee_id.trim(),
            )
            .filter(Boolean),
        ),
      ];

      const existingById =
        new Map<string, Operator>();

      const batchSize = 100;

      // STEP 1: FIND EXISTING OPERATORS

      for (
        let start = 0;
        start < ids.length;
        start += batchSize
      ) {
        const batch = ids.slice(
          start,
          start + batchSize,
        );

        const {
          data: existing,
          error: lookupError,
        } = await supabase
          .from('operators')
          .select(COLUMNS)
          .eq(
            'factory_id',
            scope.factoryId,
          )
          .in('employee_id', batch);

        if (lookupError) {
          throw new Error(
            getErrorMessage(lookupError),
          );
        }

        for (
          const operator of existing ?? []
        ) {
          existingById.set(
            operator.employee_id,
            operator as Operator,
          );
        }
      }

      const seen = new Set<string>();

      // STEP 2: VALIDATE EACH ROW

      for (
        let index = 0;
        index < rows.length;
        index += 1
      ) {
        const row = rows[index];

        const employeeId =
          row.employee_id.trim();

        const employeeName =
          row.employee_name.trim();

        const rowLabel =
          `Import row ${index + 1}`;

        if (
          !employeeId ||
          !employeeName
        ) {
          result.failed += 1;

          result.errors.push(
            `${rowLabel}: Employee ID and Employee Name are required.`,
          );

          continue;
        }

        if (seen.has(employeeId)) {
          result.failed += 1;

          result.errors.push(
            `${rowLabel}: Duplicate Employee ID ${employeeId} in Excel.`,
          );

          continue;
        }

        seen.add(employeeId);

        try {
          const previous =
            existingById.get(employeeId);

          // STEP 3: PREPARE PAYLOAD

          const payload = {
            employee_name: employeeName,
            card_number:
              cleanText(row.card_number) ??
              previous?.card_number ??
              null,
            designation:
              cleanText(row.designation) ??
              previous?.designation ??
              null,
            joining_date:
              row.joining_date ||
              previous?.joining_date ||
              null,
            gender:
              cleanText(row.gender) ??
              previous?.gender ??
              null,
            category:
              cleanText(row.category) ??
              previous?.category ??
              null,
          };

          if (previous) {
            // STEP 4A: UPDATE EXISTING

            const {
              data: updatedOperator,
              error: updateError,
            } = await supabase
              .from('operators')
              .update(payload)
              .eq('id', previous.id)
              .eq(
                'factory_id',
                scope.factoryId,
              )
              .eq(
                'unit_id',
                previous.unit_id,
              )
              .select(COLUMNS)
              .maybeSingle();

            if (updateError) {
              throw new Error(
                getErrorMessage(updateError),
              );
            }

            if (!updatedOperator) {
              throw new Error(
                'Update denied or operator is not accessible.',
              );
            }

            existingById.set(
              employeeId,
              updatedOperator as Operator,
            );

            result.updated += 1;
          } else {
            // STEP 4B: INSERT NEW

            const {
              data: insertedOperator,
              error: insertError,
            } = await supabase
              .from('operators')
              .insert({
                factory_id:
                  scope.factoryId,
                unit_id:
                  scope.unitId,
                line_id:
                  row.line_id ?? null,
                employee_id:
                  employeeId,
                ...payload,
              })
              .select(COLUMNS)
              .single();

            if (insertError) {
              throw new Error(
                getErrorMessage(insertError),
              );
            }

            if (!insertedOperator) {
              throw new Error(
                'Insert completed without an accessible operator record.',
              );
            }

            existingById.set(
              employeeId,
              insertedOperator as Operator,
            );

            result.inserted += 1;
          }
        } catch (err) {
          result.failed += 1;

          result.errors.push(
            `${rowLabel} (${employeeId}): ${getErrorMessage(err)}`,
          );
        }
      }

      // STEP 5: REFRESH

      await loadOperators();

      return result;
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // DELETE SINGLE OPERATOR
  // ACTIVE ADMIN ONLY - SERVER VERIFIED
  // ==========================================

  const deleteOperator = async (
    operatorId: string,
  ): Promise<OperatorDeleteResult> => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    if (!operatorId) {
      throw new Error(
        'Select a valid operator.',
      );
    }

    const operator = operators.find(
      item => item.id === operatorId,
    );

    if (!operator) {
      throw new Error(
        'Operator is not available in the current scope. Refresh the list.',
      );
    }

    setSaving(true);

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          'delete_operator',
          {
            p_operator_id: operatorId,
          },
        );

      if (rpcError) {
        throw new Error(
          getErrorMessage(rpcError),
        );
      }

      const result =
        parseDeleteResult(data);

      await loadOperators();

      return result;
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // BULK DELETE SELECTED OPERATORS
  // MAXIMUM 500 IDS PER REQUEST
  // ACTIVE ADMIN ONLY - SERVER VERIFIED
  // ==========================================

  const bulkDeleteOperators = async (
    operatorIds: string[],
  ): Promise<OperatorDeleteResult> => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    const uniqueIds = [
      ...new Set(operatorIds.filter(Boolean)),
    ];

    if (uniqueIds.length === 0) {
      throw new Error(
        'Select at least one operator.',
      );
    }

    if (uniqueIds.length > 500) {
      throw new Error(
        'Bulk deletion is limited to 500 operators per request.',
      );
    }

    const availableIds = new Set(
      operators.map(operator => operator.id),
    );

    const inaccessibleIds = uniqueIds.filter(
      id => !availableIds.has(id),
    );

    if (inaccessibleIds.length > 0) {
      throw new Error(
        'Some selected operators are not available in the current scope. Refresh the list.',
      );
    }

    setSaving(true);

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          'bulk_delete_operators',
          {
            p_operator_ids: uniqueIds,
          },
        );

      if (rpcError) {
        throw new Error(
          getErrorMessage(rpcError),
        );
      }

      const result =
        parseDeleteResult(data);

      await loadOperators();

      return result;
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // DELETE ALL OPERATORS OF A LINE
  // ACTIVE ADMIN ONLY - SERVER VERIFIED
  // ==========================================

  const deleteOperatorsByLine = async (
    lineId: string,
  ): Promise<OperatorDeleteResult> => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    if (!lineId) {
      throw new Error(
        'Select a valid production line.',
      );
    }

    if (
      scope.lineId &&
      scope.lineId !== lineId
    ) {
      throw new Error(
        'You cannot delete operators outside the selected line scope.',
      );
    }

    setSaving(true);

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          'delete_operators_by_line',
          {
            p_line_id: lineId,
          },
        );

      if (rpcError) {
        throw new Error(
          getErrorMessage(rpcError),
        );
      }

      const result =
        parseDeleteResult(data);

      await loadOperators();

      return result;
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // DELETE ALL OPERATORS OF A FACTORY
  // ACTIVE ADMIN ONLY - SERVER VERIFIED
  // ==========================================

  const deleteAllOperatorsByFactory = async (
    factoryId: string,
  ): Promise<OperatorDeleteResult> => {
    if (!scope?.factoryId || !scope.unitId) {
      throw new Error(
        'Select Factory and Unit first.',
      );
    }

    if (factoryId !== scope.factoryId) {
      throw new Error(
        'Factory does not match the current scope.',
      );
    }

    setSaving(true);

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          'delete_all_operators_by_factory',
          {
            p_factory_id: factoryId,
          },
        );

      if (rpcError) {
        throw new Error(
          getErrorMessage(rpcError),
        );
      }

      const result =
        parseDeleteResult(data);

      await loadOperators();

      return result;
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // RETURN HOOK API
  // ==========================================

  return {
    operators,
    loading,
    saving,
    error,

    refresh: loadOperators,

    createOperator,
    updateOperator,
    setOperatorStatus,
    importOperators,

    // Secure Delete API
    deleteOperator,
    bulkDeleteOperators,
    deleteOperatorsByLine,
    deleteAllOperatorsByFactory,
  };
}
