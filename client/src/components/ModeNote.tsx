import { CardType } from "../../../server/shared/types";
import { modeOf } from "../lib/modes";
import GameCard from "./GameCard";

/** Tells a guest which rules the host picked, with the same cards the host picked them by. */
export default function ModeNote({ ruleset }: { ruleset: string }) {
    const mode = modeOf(ruleset);
    return (
        <div className="flex items-center gap-4">
            <div className="grid justify-items-center shrink-0 w-16" aria-hidden="true">
                {mode.cards.map((place, i) => (
                    <div
                        key={i}
                        className="[grid-area:1/1]"
                        style={{ transform: `translateX(${place.x * 0.6}px) rotate(${place.rotate}deg)` }}
                    >
                        <GameCard cardType={CardType.DUKE} size="mini" />
                    </div>
                ))}
            </div>
            <div className="min-w-0">
                <h2>{mode.label} rules</h2>
                <p className="text-sm leading-snug" style={{ color: "var(--text-muted)" }}>
                    {mode.summary}
                </p>
            </div>
        </div>
    );
}
