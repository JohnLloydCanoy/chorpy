export type InviteType = 'child' | 'guardian';
export type GuardianInviteRole = 'co_parent' | 'caregiver';

export interface ParsedInviteQr {
  pin: string;
  type?: InviteType;
  role?: GuardianInviteRole;
}

export function buildInviteQrPayload(params: {
  type: InviteType;
  pin: string;
  role?: GuardianInviteRole;
}): string {
  const cleanPin = params.pin.trim();
  const roleParam = params.type === 'guardian' && params.role ? `&role=${params.role}` : '';
  return `chorpy://join?type=${params.type}&pin=${cleanPin}${roleParam}`;
}

export function parseInviteQrPayload(raw: string): ParsedInviteQr | null {
  const trimmed = raw.trim();
  if (/^\d{6}$/.test(trimmed)) {
    return { pin: trimmed };
  }
  if (!trimmed.toLowerCase().startsWith('chorpy://join')) {
    return null;
  }

  const queryIndex = trimmed.indexOf('?');
  if (queryIndex === -1) return null;
  const query = trimmed.slice(queryIndex + 1);
  const params = new URLSearchParams(query);
  const pin = (params.get('pin') || '').trim();
  if (!/^\d{6}$/.test(pin)) return null;

  const rawType = params.get('type');
  const type: InviteType | undefined =
    rawType === 'child' || rawType === 'guardian' ? rawType : undefined;
  const rawRole = params.get('role');
  const role: GuardianInviteRole | undefined =
    rawRole === 'co_parent' || rawRole === 'caregiver' ? rawRole : undefined;

  return { pin, type, role };
}
