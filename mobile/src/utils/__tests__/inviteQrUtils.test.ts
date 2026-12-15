import { buildInviteQrPayload, parseInviteQrPayload } from '../inviteQrUtils';

describe('inviteQrUtils', () => {
  it('builds and parses child invite QR payloads', () => {
    const uri = buildInviteQrPayload({ type: 'child', pin: '123456' });
    expect(uri).toBe('chorpy://join?type=child&pin=123456');
    expect(parseInviteQrPayload(uri)).toEqual({
      pin: '123456',
      type: 'child',
      role: undefined,
    });
  });

  it('builds and parses guardian invite QR payloads with role', () => {
    const uri = buildInviteQrPayload({ type: 'guardian', pin: '654321', role: 'caregiver' });
    expect(uri).toBe('chorpy://join?type=guardian&pin=654321&role=caregiver');
    expect(parseInviteQrPayload(uri)).toEqual({
      pin: '654321',
      type: 'guardian',
      role: 'caregiver',
    });
  });

  it('accepts raw 6-digit PIN strings and rejects invalid payloads', () => {
    expect(parseInviteQrPayload('  482910 ')).toEqual({ pin: '482910' });
    expect(parseInviteQrPayload('https://example.com/?pin=123456')).toBeNull();
    expect(parseInviteQrPayload('chorpy://join?type=child&pin=123')).toBeNull();
  });
});
