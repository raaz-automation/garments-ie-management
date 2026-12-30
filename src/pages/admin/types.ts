
export type Props = {
  onSignOut: () => void;
};

export type Lang = 'en' | 'bn';
export type Entity = 'factory' | 'unit' | 'line';

export type PageId =
  | 'overview'
  | 'factories'
  | 'users'
  | 'approvals'
  | 'admins'
  | 'permissions'
  | 'audit'
  | 'settings';

export type Summary = {
  total_factories: number;
  total_users: number;
  pending_users: number;
  active_admins: number;
};

export type FactoryRow = {
  id: string;
  factory_code: string;
  factory_name: string;
  address: string | null;
  is_active: boolean;
};

export type UnitRow = {
  id: string;
  factory_id: string;
  unit_code: string;
  unit_name: string;
  is_active: boolean;
};

export type LineRow = {
  id: string;
  unit_id: string;
  line_code: string;
  line_name: string;
  is_active: boolean;
};

export type UserRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: string;
  account_status: string;
  preferred_language: string;
  created_at: string;
};
