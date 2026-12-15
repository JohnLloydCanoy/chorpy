import AsyncStorage from '@react-native-async-storage/async-storage';
import { flushPendingPanicAlerts, sendPanicAlert } from '../panicAlertService';
import { supabase } from '../../lib/supabase';
import { sampleCurrentCoordinates } from '../../utils/geofenceUtils';

const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockMemoryStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockMemoryStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockMemoryStore.delete(key);
    }),
  },
}));

const mockSingle = jest.fn();
const mockSelect = jest.fn(() => ({ single: mockSingle }));
const mockInsert = jest.fn(() => ({ select: mockSelect }));
const mockSend = jest.fn(async () => 'ok');
const mockChannel = jest.fn(() => ({ send: mockSend }));
const mockRemoveChannel = jest.fn(async () => 'ok');

jest.mock('../../lib/supabase', () => ({
  supabase: {
    from: jest.fn(() => ({ insert: mockInsert })),
    channel: jest.fn(() => mockChannel()),
    removeChannel: jest.fn(() => mockRemoveChannel()),
  },
}));

jest.mock('../../utils/geofenceUtils', () => ({
  sampleCurrentCoordinates: jest.fn(),
}));

const QUEUE_KEY = '@chorpy/pending_panic_alerts_v1';

const baseParams = {
  householdId: 'hh-1',
  childId: 'child-1',
  childName: 'Maya',
  dialedNumber: '911',
};

describe('panicAlertService offline SOS retry queue', () => {
  beforeEach(() => {
    mockMemoryStore.clear();
    jest.clearAllMocks();
    (sampleCurrentCoordinates as jest.Mock).mockResolvedValue({
      latitude: 14.5995,
      longitude: 120.9842,
      accuracyMeters: 12,
    });
  });

  it('queues payload in AsyncStorage when insert returns an error or rejects', async () => {
    mockSingle.mockResolvedValueOnce({ data: null, error: new Error('Network offline') });

    const first = await sendPanicAlert(baseParams);
    expect(first?.id).toMatch(/^local-/);
    expect(first?.latitude).toBe(14.5995);

    mockSingle.mockRejectedValueOnce(new Error('Timeout'));
    const second = await sendPanicAlert({ ...baseParams, dialedNumber: '+639171234567' });
    expect(second?.id).toMatch(/^local-/);

    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string) as { payload: { dialed_number: string } }[];
    expect(parsed).toHaveLength(2);
    expect(parsed[0].payload.dialed_number).toBe('911');
    expect(parsed[1].payload.dialed_number).toBe('+639171234567');
  });

  it('inserts, broadcasts sos_panic, and leaves queue empty when online', async () => {
    mockSingle.mockResolvedValueOnce({
      data: {
        id: 'alert-1',
        household_id: 'hh-1',
        child_id: 'child-1',
        child_name: 'Maya',
        dialed_number: '911',
        latitude: 14.5995,
        longitude: 120.9842,
        accuracy_meters: 12,
        acknowledged_at: null,
        created_at: '2026-12-15T04:00:00.000Z',
      },
      error: null,
    });

    const result = await sendPanicAlert(baseParams);
    expect(result?.id).toBe('alert-1');
    expect(supabase.from).toHaveBeenCalledWith('panic_alerts');
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'broadcast',
        event: 'sos_panic',
      })
    );
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('flushes queued alerts in FIFO order, broadcasts each, and clears storage', async () => {
    mockSingle
      .mockResolvedValueOnce({ data: null, error: new Error('Offline 1') })
      .mockResolvedValueOnce({ data: null, error: new Error('Offline 2') });

    await sendPanicAlert(baseParams);
    await sendPanicAlert({ ...baseParams, dialedNumber: '+639171234567' });

    mockSingle
      .mockResolvedValueOnce({
        data: { id: 'db-1', ...baseParams, created_at: '2026-12-15T04:01:00.000Z' },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { id: 'db-2', ...baseParams, dialedNumber: '+639171234567', created_at: '2026-12-15T04:02:00.000Z' },
        error: null,
      });

    const flushed = await flushPendingPanicAlerts();
    expect(flushed).toBe(2);
    expect(mockInsert).toHaveBeenCalledTimes(4);
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('preserves remaining queued alerts when flush fails partway through', async () => {
    mockSingle
      .mockResolvedValueOnce({ data: null, error: new Error('Offline 1') })
      .mockResolvedValueOnce({ data: null, error: new Error('Offline 2') });

    await sendPanicAlert(baseParams);
    await sendPanicAlert({ ...baseParams, dialedNumber: '+639171234567' });

    mockSingle
      .mockResolvedValueOnce({
        data: { id: 'db-1', ...baseParams, created_at: '2026-12-15T04:01:00.000Z' },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: new Error('Still flaky') });

    const flushed = await flushPendingPanicAlerts();
    expect(flushed).toBe(1);

    const remainingRaw = await AsyncStorage.getItem(QUEUE_KEY);
    expect(remainingRaw).not.toBeNull();
    const remaining = JSON.parse(remainingRaw as string) as { payload: { dialed_number: string } }[];
    expect(remaining).toHaveLength(1);
    expect(remaining[0].payload.dialed_number).toBe('+639171234567');
  });

  it('coalesces simultaneous flushPendingPanicAlerts calls without duplicate inserts', async () => {
    mockSingle.mockResolvedValueOnce({ data: null, error: new Error('Offline') });
    await sendPanicAlert(baseParams);
    mockInsert.mockClear();

    mockSingle.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                data: { id: 'db-coalesced', ...baseParams, created_at: '2026-12-15T04:03:00.000Z' },
                error: null,
              }),
            20
          )
        )
    );

    const [countA, countB] = await Promise.all([
      flushPendingPanicAlerts(),
      flushPendingPanicAlerts(),
    ]);

    expect(countA).toBe(1);
    expect(countB).toBe(1);
    expect(mockInsert).toHaveBeenCalledTimes(1);
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });
});
