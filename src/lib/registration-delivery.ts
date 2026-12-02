export type DeliveryPhase = 'packing' | 'closing' | 'waiting' | 'sending';

export const deliveryMotion = {compact: 1900, morph: 760, crease: 1000, insert: 800, closing: 780, sending: 1720};
export function deliveryGatherTime(_sections: number) {
  const {compact, morph, crease, insert} = deliveryMotion;
  return compact + morph + crease + insert;
}

function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason ?? new DOMException('Aborted', 'AbortError')); };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, {once: true});
  });
}

// Send immediately, but only show the departure after the server accepts the form.
export async function registrationDelivery<T>(
  send: () => Promise<T>,
  onPhase: (phase: DeliveryPhase) => void,
  signal: AbortSignal,
  reducedMotion: boolean,
  sections = 5,
): Promise<T> {
  const operation = new AbortController();
  // Forward cancellation without AbortSignal.any (missing on older Safari).
  const abort = () => operation.abort(signal.reason);
  signal.addEventListener('abort', abort, {once: true});
  if (signal.aborted) abort();
  const active = operation.signal;
  try {
    checkAbort(active);
    onPhase('packing');
    const packed = pause(reducedMotion ? 0 : deliveryGatherTime(sections), active).then(async () => {
      checkAbort(active);
      onPhase('waiting');
    });
    const [result] = await Promise.all([Promise.resolve().then(send), packed]);
    checkAbort(active);
    onPhase('closing');
    if (!reducedMotion) await pause(deliveryMotion.closing, active);
    checkAbort(active);
    onPhase('sending');
    if (!reducedMotion) await pause(deliveryMotion.sending, active);
    checkAbort(active);
    return result;
  } finally {
    signal.removeEventListener('abort', abort);
    operation.abort();
  }
}
