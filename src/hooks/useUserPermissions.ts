
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

export type PermissionScope = {
  factoryId: string;
  unitId?: string | null;
  lineId?: string | null;
};

export type UserPermission = {
  id: string;
  user_id: string;
  factory_id: string;
  unit_id: string | null;
  line_id: string | null;
  module_key: string;
  action_key: string;
  is_active: boolean;
  expires_at: string | null;
};

export type FactoryOption = {
  id: string;
  factory_code: string;
  factory_name: string;
};

export type UnitOption = {
  id: string;
  factory_id: string;
  unit_code: string;
  unit_name: string;
};

export type LineOption = {
  id: string;
  unit_id: string;
  line_code: string;
  line_name: string;
};

type PermissionState = {
  permissions: UserPermission[];
  factories: FactoryOption[];
  units: UnitOption[];
  lines: LineOption[];
  loading: boolean;
  error: string | null;
};

const PERMISSION_COLUMNS =
  'id, user_id, factory_id, unit_id, line_id, module_key, action_key, is_active, expires_at';

export function useUserPermissions(userId: string | null | undefined) {
  const [state, setState] = useState<PermissionState>({
    permissions: [],
    factories: [],
    units: [],
    lines: [],
    loading: true,
    error: null,
  });

  const loadPermissions = useCallback(async () => {
    if (!userId) {
      setState({
        permissions: [],
        factories: [],
        units: [],
        lines: [],
        loading: false,
        error: null,
      });
      return;
    }

    setState(previous => ({
      ...previous,
      permissions: [],
      factories: [],
      units: [],
      lines: [],
      loading: true,
      error: null,
    }));

    try {
      const { data: permissionData, error: permissionError } =
        await supabase
          .from('user_permissions')
          .select(PERMISSION_COLUMNS)
          .eq('user_id', userId)
          .eq('is_active', true);

      if (permissionError) throw permissionError;

      const now = Date.now();

      const activePermissions = (
        (permissionData ?? []) as UserPermission[]
      ).filter(permission => {
        if (!permission.is_active) return false;
        if (!permission.expires_at) return true;

        const expiry = new Date(permission.expires_at).getTime();

        return Number.isFinite(expiry) && expiry > now;
      });

      if (activePermissions.length === 0) {
        setState({
          permissions: [],
          factories: [],
          units: [],
          lines: [],
          loading: false,
          error: null,
        });
        return;
      }

      // Directory reads are additionally restricted by Supabase RLS.
      const [
        { data: factoryData, error: factoryError },
        { data: unitData, error: unitError },
        { data: lineData, error: lineError },
      ] = await Promise.all([
        supabase
          .from('factories')
          .select('id, factory_code, factory_name')
          .eq('is_active', true),

        supabase
          .from('sewing_units')
          .select('id, factory_id, unit_code, unit_name')
          .eq('is_active', true),

        supabase
          .from('production_lines')
          .select('id, unit_id, line_code, line_name')
          .eq('is_active', true),
      ]);

      if (factoryError) throw factoryError;
      if (unitError) throw unitError;
      if (lineError) throw lineError;

      const allFactories = (factoryData ?? []) as FactoryOption[];
      const allUnits = (unitData ?? []) as UnitOption[];
      const allLines = (lineData ?? []) as LineOption[];

      const unitById = new Map(
        allUnits.map(unit => [unit.id, unit]),
      );

      // A factory is visible only if the user has a grant for it.
      const allowedFactories = allFactories.filter(factory =>
        activePermissions.some(
          permission => permission.factory_id === factory.id,
        ),
      );

      // Factory-wide grants include all visible child units.
      // Unit-level grants include only the specifically granted unit.
      const allowedUnits = allUnits.filter(unit =>
        activePermissions.some(permission =>
          permission.factory_id === unit.factory_id &&
          (
            permission.unit_id === null ||
            permission.unit_id === unit.id
          ),
        ),
      );

      // Factory-wide, unit-wide and exact-line grants are respected.
      const allowedLines = allLines.filter(line => {
        const unit = unitById.get(line.unit_id);

        if (!unit) return false;

        return activePermissions.some(permission => {
          if (permission.factory_id !== unit.factory_id) {
            return false;
          }

          if (permission.unit_id === null) {
            return true;
          }

          if (permission.unit_id !== unit.id) {
            return false;
          }

          if (permission.line_id === null) {
            return true;
          }

          return permission.line_id === line.id;
        });
      });

      setState({
        permissions: activePermissions,
        factories: allowedFactories,
        units: allowedUnits,
        lines: allowedLines,
        loading: false,
        error: null,
      });
    } catch (error) {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Unable to load permissions and authorized scope directory.';

      // Default deny: clear every previous grant and directory record.
      setState({
        permissions: [],
        factories: [],
        units: [],
        lines: [],
        loading: false,
        error: message,
      });
    }
  }, [userId]);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!userId) {
        setState({
          permissions: [],
          factories: [],
          units: [],
          lines: [],
          loading: false,
          error: null,
        });
        return;
      }

      setState({
        permissions: [],
        factories: [],
        units: [],
        lines: [],
        loading: true,
        error: null,
      });

      try {
        const { data: permissionData, error: permissionError } =
          await supabase
            .from('user_permissions')
            .select(PERMISSION_COLUMNS)
            .eq('user_id', userId)
            .eq('is_active', true);

        if (permissionError) throw permissionError;
        if (cancelled) return;

        const now = Date.now();

        const activePermissions = (
          (permissionData ?? []) as UserPermission[]
        ).filter(permission => {
          if (!permission.is_active) return false;
          if (!permission.expires_at) return true;

          const expiry = new Date(permission.expires_at).getTime();

          return Number.isFinite(expiry) && expiry > now;
        });

        if (activePermissions.length === 0) {
          if (!cancelled) {
            setState({
              permissions: [],
              factories: [],
              units: [],
              lines: [],
              loading: false,
              error: null,
            });
          }
          return;
        }

        const [
          { data: factoryData, error: factoryError },
          { data: unitData, error: unitError },
          { data: lineData, error: lineError },
        ] = await Promise.all([
          supabase
            .from('factories')
            .select('id, factory_code, factory_name')
            .eq('is_active', true),

          supabase
            .from('sewing_units')
            .select('id, factory_id, unit_code, unit_name')
            .eq('is_active', true),

          supabase
            .from('production_lines')
            .select('id, unit_id, line_code, line_name')
            .eq('is_active', true),
        ]);

        if (factoryError) throw factoryError;
        if (unitError) throw unitError;
        if (lineError) throw lineError;
        if (cancelled) return;

        const allFactories = (factoryData ?? []) as FactoryOption[];
        const allUnits = (unitData ?? []) as UnitOption[];
        const allLines = (lineData ?? []) as LineOption[];

        const unitById = new Map(
          allUnits.map(unit => [unit.id, unit]),
        );

        const allowedFactories = allFactories.filter(factory =>
          activePermissions.some(
            permission => permission.factory_id === factory.id,
          ),
        );

        const allowedUnits = allUnits.filter(unit =>
          activePermissions.some(permission =>
            permission.factory_id === unit.factory_id &&
            (
              permission.unit_id === null ||
              permission.unit_id === unit.id
            ),
          ),
        );

        const allowedLines = allLines.filter(line => {
          const unit = unitById.get(line.unit_id);

          if (!unit) return false;

          return activePermissions.some(permission => {
            if (permission.factory_id !== unit.factory_id) {
              return false;
            }

            if (permission.unit_id === null) return true;
            if (permission.unit_id !== unit.id) return false;
            if (permission.line_id === null) return true;

            return permission.line_id === line.id;
          });
        });

        setState({
          permissions: activePermissions,
          factories: allowedFactories,
          units: allowedUnits,
          lines: allowedLines,
          loading: false,
          error: null,
        });
      } catch (error) {
        if (cancelled) return;

        const message =
          typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          typeof error.message === 'string'
            ? error.message
            : 'Unable to load permissions and authorized scope directory.';

        setState({
          permissions: [],
          factories: [],
          units: [],
          lines: [],
          loading: false,
          error: message,
        });
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const hasPermission = useCallback(
    (
      moduleKey: string,
      actionKey: string,
      scope?: PermissionScope,
    ): boolean => {
      if (state.loading || state.error || !userId) return false;

      return state.permissions.some(permission => {
        if (
          permission.module_key !== moduleKey ||
          permission.action_key !== actionKey
        ) {
          return false;
        }

        if (!scope) return true;

        if (permission.factory_id !== scope.factoryId) {
          return false;
        }

        // Factory-wide grant.
        if (permission.unit_id === null) {
          return true;
        }

        // A unit-specific grant requires that exact unit.
        if (
          !scope.unitId ||
          permission.unit_id !== scope.unitId
        ) {
          return false;
        }

        // Unit-wide grant.
        if (permission.line_id === null) {
          return true;
        }

        // Line-specific grant requires that exact line.
        return Boolean(
          scope.lineId &&
          permission.line_id === scope.lineId,
        );
      });
    },
    [
      state.permissions,
      state.loading,
      state.error,
      userId,
    ],
  );

  const modules = useMemo(() => {
    const keys = new Set<string>();

    if (!state.loading && !state.error) {
      for (const permission of state.permissions) {
        if (permission.action_key === 'view') {
          keys.add(permission.module_key);
        }
      }
    }

    return keys;
  }, [state.permissions, state.loading, state.error]);

  return {
    permissions: state.permissions,
    factories: state.factories,
    units: state.units,
    lines: state.lines,
    loading: state.loading,
    error: state.error,
    hasPermission,
    modules,
    refresh: loadPermissions,
  };
}
