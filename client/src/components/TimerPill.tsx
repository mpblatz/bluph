import { useCountdown } from "../hooks/useCountdown";
import type { GameTimer } from "../../../server/shared/types";

interface TimerPillProps {
    timer: GameTimer | null | undefined;
    /** What happens at zero, e.g. "then Income". */
    fallback?: string;
    /** Leaves the fallback to screen readers on small phones, where the row is full. */
    terse?: boolean;
}

export default function TimerPill({ timer, fallback, terse }: TimerPillProps) {
    const seconds = useCountdown(timer);
    if (seconds === null) return null;
    const urgent = seconds <= (timer?.kind === "respond" ? 3 : 5);
    return (
        <span
            className="inline-flex items-center gap-1.5 text-sm whitespace-nowrap"
            style={{ color: "var(--text-muted)" }}
        >
            <span
                role="timer"
                aria-label={`${seconds} seconds left`}
                className="px-2.5 py-0.5 rounded-full tabular-nums"
                style={
                    urgent
                        ? { background: "var(--error)", color: "var(--card-bg)" }
                        : { background: "var(--divider)", color: "var(--text)" }
                }
            >
                {seconds}s
            </span>
            {fallback && <span className={terse ? "snug:sr-only" : undefined}>{fallback}</span>}
        </span>
    );
}
