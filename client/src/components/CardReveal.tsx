import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ActionType, type CardType, type GameAction } from "../../../server/shared/types";
import { describe, type NameOf } from "../lib/describe";
import GameCard from "./GameCard";

const SHOW_MS = 2600;
/** The clock is running for this player, so give their choices back sooner. */
const SHOW_MS_WHEN_NEEDED = 1700;

interface CardRevealProps {
    history: GameAction[];
    nameOf: NameOf;
    /** This player has a decision waiting underneath. */
    needsMe: boolean;
    /** The middle of the table, which steps aside during a reveal. */
    children: ReactNode;
}

/** The moment a card is lost, it turns over in the middle of the table for everyone to see. */
export default function CardReveal({ history, nameOf, needsMe, children }: CardRevealProps) {
    const lost = history.filter((a) => a.type === ActionType.CARD_LOST);
    const seen = useRef(lost.length);
    const [shown, setShown] = useState<GameAction[]>([]);

    useEffect(() => {
        // Two at most, so coming back after a while away doesn't replay the whole game.
        const fresh = lost.slice(seen.current).slice(-2);
        seen.current = lost.length;
        if (fresh.length > 0) setShown(fresh);
    }, [lost.length]);

    useEffect(() => {
        if (shown.length === 0) return;
        const timeout = setTimeout(() => setShown([]), needsMe ? SHOW_MS_WHEN_NEEDED : SHOW_MS);
        return () => clearTimeout(timeout);
    }, [shown, needsMe]);

    return (
        <div className="relative max-w-full">
            <div className={shown.length > 0 ? "invisible" : undefined}>{children}</div>
            <AnimatePresence>
                {shown.length > 0 && (
                    // The table's live region already says this out loud.
                    <motion.div
                        key={shown[0].id}
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-max max-w-[min(80vw,30rem)] z-30 flex flex-col items-center gap-3 pointer-events-none"
                        initial={{ opacity: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.2 } }}
                    >
                        <div className="flex gap-3" style={{ perspective: 800 }}>
                            {shown.map((action) => (
                                <motion.div
                                    key={action.id}
                                    className="grid transform-3d"
                                    initial={{ rotateY: 180, y: 30, scale: 0.8 }}
                                    animate={{ rotateY: 0, y: 0, scale: 1 }}
                                    transition={{ duration: 0.8, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
                                >
                                    <GameCard
                                        cardType={action.cardRevealed as CardType}
                                        size="hero"
                                        className="[grid-area:1/1] backface-hidden"
                                    />
                                    <GameCard
                                        faceDown
                                        size="hero"
                                        className="[grid-area:1/1] backface-hidden rotate-y-180"
                                    />
                                </motion.div>
                            ))}
                        </div>
                        <p className="panel px-4 py-2 rounded-xl text-center shadow-lg">
                            {shown.map((action) => describe(action, nameOf)).join(" ")}
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
