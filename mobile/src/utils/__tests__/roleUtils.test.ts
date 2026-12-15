import { getRoleDisplayLabel, isGuardianRole, isParentOrCoParent } from '../roleUtils';

describe('roleUtils', () => {
  it('identifies guardian roles (parent, co_parent, caregiver)', () => {
    expect(isGuardianRole('parent')).toBe(true);
    expect(isGuardianRole('co_parent')).toBe(true);
    expect(isGuardianRole('caregiver')).toBe(true);
    expect(isGuardianRole('child')).toBe(false);
    expect(isGuardianRole(null)).toBe(false);
    expect(isGuardianRole(undefined)).toBe(false);
  });

  it('restricts parent/co_parent management checks from caregiver and child', () => {
    expect(isParentOrCoParent('parent')).toBe(true);
    expect(isParentOrCoParent('co_parent')).toBe(true);
    expect(isParentOrCoParent('caregiver')).toBe(false);
    expect(isParentOrCoParent('child')).toBe(false);
    expect(isParentOrCoParent(null)).toBe(false);
  });

  it('returns human-readable labels for all 4 roles', () => {
    expect(getRoleDisplayLabel('parent')).toBe('Parent');
    expect(getRoleDisplayLabel('co_parent')).toBe('Co-Parent');
    expect(getRoleDisplayLabel('caregiver')).toBe('Caregiver');
    expect(getRoleDisplayLabel('child')).toBe('Child');
  });
});
