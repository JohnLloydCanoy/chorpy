import { UserRole } from '../types';

export function isGuardianRole(role?: UserRole | null): boolean {
  return role === 'parent' || role === 'co_parent' || role === 'caregiver';
}

export function isParentOrCoParent(role?: UserRole | null): boolean {
  return role === 'parent' || role === 'co_parent';
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case 'parent':
      return 'Parent';
    case 'co_parent':
      return 'Co-Parent';
    case 'caregiver':
      return 'Caregiver';
    case 'child':
    default:
      return 'Child';
  }
}
