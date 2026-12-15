import { buildScreenTimeSegmentsFromUsage } from '../screenTimeUtils';

describe('screenTimeUtils buildScreenTimeSegmentsFromUsage', () => {
  it('groups top 4 apps, aggregates overflow into Other Apps, and sums to 100%', () => {
    const segments = buildScreenTimeSegmentsFromUsage(10, 120, [
      { packageName: 'com.youtube', label: 'YouTube', minutes: 40 },
      { packageName: 'com.roblox', label: 'Roblox', minutes: 30 },
      { packageName: 'com.tiktok', label: 'TikTok', minutes: 20 },
      { packageName: 'com.spotify', label: 'Spotify', minutes: 10 },
      { packageName: 'com.chrome', label: 'Chrome', minutes: 8 },
      { packageName: 'com.calc', label: 'Calculator', minutes: 2 },
    ]);

    expect(segments.map((s) => s.label)).toEqual([
      'Chorpy & Wellbeing',
      'YouTube',
      'Roblox',
      'TikTok',
      'Spotify',
      'Other Apps',
    ]);
    const other = segments.find((s) => s.id === 'other-apps');
    expect(other?.minutes).toBe(20);
    const totalPct = segments.reduce((sum, s) => sum + s.percentage, 0);
    expect(totalPct).toBe(100);
  });

  it('falls back to Monitored Apps when no per-app breakdown is available', () => {
    const segments = buildScreenTimeSegmentsFromUsage(15, 45, []);
    expect(segments.map((s) => s.id)).toEqual(['chorpy-wellbeing', 'monitored-apps']);
    expect(segments[1].minutes).toBe(45);
  });

  it('returns an empty array when total usage is zero', () => {
    expect(buildScreenTimeSegmentsFromUsage(0, 0, [])).toEqual([]);
  });
});
