import { useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";

/** Runs one server action at a time. The message of a failure is kept, for a dialog to show, and
 *  handed to `onError`. */
export function useAction(onError?: (message: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);

  async function run(action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (error) {
      const message = error instanceof ApiError ? error.message_vi : "Không thực hiện được. Vui lòng thử lại.";
      setError(message);
      onError?.(message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run };
}
