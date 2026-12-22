type Timing = { probeId?: string; sentAt?: number; samples?: number[] };
type Attachment = { playerId: string; generation: string; timing?: Timing };
function attachmentOf(socket: WebSocket): Attachment {
  const input: unknown = socket.deserializeAttachment();
  if (
    typeof input !== 'object' ||
    input === null ||
    !('playerId' in input) ||
    typeof input.playerId !== 'string' ||
    !('generation' in input) ||
    typeof input.generation !== 'string'
  )
    throw new Error('Invalid socket attachment');
  const timing: Timing = {};
  if (
    'timing' in input &&
    typeof input.timing === 'object' &&
    input.timing !== null
  ) {
    const value = input.timing;
    if ('probeId' in value && typeof value.probeId === 'string')
      timing.probeId = value.probeId;
    if (
      'sentAt' in value &&
      typeof value.sentAt === 'number' &&
      Number.isSafeInteger(value.sentAt) &&
      value.sentAt >= 0
    )
      timing.sentAt = value.sentAt;
    if ('samples' in value && Array.isArray(value.samples))
      timing.samples = value.samples
        .filter(
          (s: unknown): s is number =>
            typeof s === 'number' &&
            Number.isFinite(s) &&
            s >= 0 &&
            s <= 10_000,
        )
        .slice(-8);
  }
  return { playerId: input.playerId, generation: input.generation, timing };
}
export function probe(socket: WebSocket, at: number): string {
  const attachment = attachmentOf(socket);
  const probeId = crypto.randomUUID();
  socket.serializeAttachment({
    ...attachment,
    timing: { ...attachment.timing, probeId, sentAt: at },
  });
  return probeId;
}
export function observe(socket: WebSocket, probeId: string, at: number): void {
  const attachment = attachmentOf(socket),
    timing = attachment.timing;
  if (!timing || timing.probeId !== probeId || timing.sentAt === undefined)
    return;
  const rttMs = at - timing.sentAt;
  const samples =
    rttMs >= 0 && rttMs <= 10_000
      ? [...(timing.samples ?? []), rttMs].slice(-8)
      : (timing.samples ?? []);
  socket.serializeAttachment({ ...attachment, timing: { samples } });
}
export function estimateGuess(socket: WebSocket, receiptAt: number) {
  const attachment = attachmentOf(socket);
  const samples = attachment.timing?.samples ?? [];
  const oneWayMs = samples.length ? Math.min(...samples) / 2 : 0;
  return {
    tapAt: receiptAt - oneWayMs,
    sceneAt: receiptAt - Math.min(150, oneWayMs),
  };
}
