import {
  calibrateServerClock,
  getServerClockOffsetMs,
  getServerNowMs,
  resetServerClockOffset,
} from '../serverClock';

describe('serverClock', () => {
  beforeEach(() => {
    resetServerClockOffset();
  });

  it('calibrates positive and negative device clock drift', () => {
    const localBehindMs = Date.parse('2026-12-15T10:00:00.000Z');
    const serverIso = '2026-12-15T12:00:00.000Z';

    const offset = calibrateServerClock(serverIso, localBehindMs);
    expect(offset).toBe(2 * 60 * 60 * 1000);
    expect(getServerClockOffsetMs()).toBe(2 * 60 * 60 * 1000);
    expect(getServerNowMs(localBehindMs)).toBe(Date.parse(serverIso));

    const localAheadMs = Date.parse('2026-12-15T13:30:00.000Z');
    calibrateServerClock(serverIso, localAheadMs);
    expect(getServerClockOffsetMs()).toBe(-90 * 60 * 1000);
    expect(getServerNowMs(localAheadMs)).toBe(Date.parse(serverIso));
  });

  it('ignores invalid server timestamps and resets cleanly', () => {
    calibrateServerClock('2026-12-15T12:00:00.000Z', Date.parse('2026-12-15T11:00:00.000Z'));
    expect(calibrateServerClock('not-a-date', 0)).toBe(60 * 60 * 1000);

    resetServerClockOffset();
    expect(getServerClockOffsetMs()).toBe(0);
    expect(getServerNowMs(5000)).toBe(5000);
  });
});
