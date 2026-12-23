import { useRef, useState } from "react";

import { ApiError } from "@/lib/api/client";

/** Runs one server action at a time and keeps the message to show when it fails. */
export function useAction() {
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
      setError(error instanceof ApiError ? error.message_vi : "Không thực hiện được. Vui lòng thử lại.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run };
}
