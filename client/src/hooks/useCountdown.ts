import { useEffect, useState } from "react";
import type { GameTimer } from "../../../server/shared/types";

/** Whole seconds left. Counts down from what the server sent, so a wrong device clock doesn't matter. */
export function useCountdown(timer: GameTimer | null | undefined): number | null {
    const [seconds, setSeconds] = useState<number | null>(null);

    useEffect(() => {
        if (!timer) {
            setSeconds(null);
            return;
        }
        const endsAt = performance.now() + timer.remainingMs;
        const update = () => setSeconds(Math.max(0, Math.ceil((endsAt - performance.now()) / 1000)));
        update();
        const interval = setInterval(update, 250);
        return () => clearInterval(interval);
    }, [timer]);

    return timer ? seconds : null;
}
