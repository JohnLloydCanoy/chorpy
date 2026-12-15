let serverOffsetMs = 0;

export function calibrateServerClock(
  serverNowIso?: string | null,
  localNowMs: number = Date.now()
): number {
  if (!serverNowIso) return serverOffsetMs;
  const serverMs = Date.parse(serverNowIso);
  if (Number.isNaN(serverMs)) return serverOffsetMs;
  serverOffsetMs = serverMs - localNowMs;
  return serverOffsetMs;
}

export function getServerClockOffsetMs(): number {
  return serverOffsetMs;
}

export function getServerNowMs(localNowMs: number = Date.now()): number {
  return localNowMs + serverOffsetMs;
}

export function resetServerClockOffset(): void {
  serverOffsetMs = 0;
}
