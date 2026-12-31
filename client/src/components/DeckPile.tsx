import GameCard from "./GameCard";

/** Both piles stay face down: exchanged cards are secret. */
export default function DeckPile({ id, label, count }: { id?: string; label: string; count: number }) {
    return (
        <div id={id} className="flex flex-col items-center gap-1.5">
            <div className="relative" aria-hidden="true">
                {count === 0 && <GameCard empty size="mini" />}
                {Array.from({ length: Math.min(count, 3) }, (_, i) => (
                    <div key={i} className={i === 0 ? "relative" : "absolute"} style={{ top: -i * 2, left: -i * 2 }}>
                        <GameCard faceDown size="mini" />
                    </div>
                ))}
            </div>
            <span className="text-sm">
                {label}: {count}
                <span className="sr-only"> {count === 1 ? "card" : "cards"}</span>
            </span>
        </div>
    );
}
