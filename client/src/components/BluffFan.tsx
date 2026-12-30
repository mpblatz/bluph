import { useEffect, useRef, useState, type MouseEvent } from "react";
import { motion } from "framer-motion";
import GameCard from "./GameCard";
import { CardType } from "../../../server/shared/types";

const FAN = [
    { rotate: -16, y: 22 },
    { rotate: -8, y: 5 },
    { rotate: 0, y: 0 },
    { rotate: 8, y: 5 },
    { rotate: 16, y: 22 },
];

// Neighbours sit this far apart, as a share of card width, so every name stays readable.
const FAN_SPREAD = 0.82;
const ROUNDS = 3;

interface Turn {
    slot: number;
    claim: CardType;
}

interface Hand {
    cards: CardType[];
    turns: Turn[];
}

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

function shuffle<T>(items: T[]): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function dealHand(): Hand {
    const cards = shuffle(Object.values(CardType));
    const slots = shuffle(cards.map((_, i) => i)).slice(0, ROUNDS);
    const turns = slots.map((slot, round) => {
        // A lie never names a role that's already face up: that would give it away.
        const seen = slots.slice(0, round).map((s) => cards[s]);
        const lies = cards.filter((c) => c !== cards[slot] && !seen.includes(c));
        return { slot, claim: Math.random() < 0.5 ? cards[slot] : pick(lies) };
    });
    return { cards, turns };
}

const roleName = (card: CardType) => card[0].toUpperCase() + card.slice(1);

function verdict(calledBluff: boolean, claim: CardType, actual: CardType): string {
    const role = roleName(actual);
    if (claim === actual) return calledBluff ? `Wrong. It really was the ${role}.` : `Good read. It was the ${role}.`;
    return calledBluff ? `Caught! It was the ${role}.` : `Fooled you. It was the ${role}.`;
}

/** The hero: a fan of cards that lies to you. Call three bluffs, then deal again. */
export default function BluffFan() {
    const [hand, setHand] = useState(dealHand);
    const [round, setRound] = useState(0);
    const [calledBluff, setCalledBluff] = useState<boolean | null>(null);
    const [score, setScore] = useState(0);
    // Cards land face up, so you see the five roles, then turn over.
    const [showing, setShowing] = useState(true);
    const actionRef = useRef<HTMLButtonElement>(null);
    const moveFocus = useRef(false);

    useEffect(() => {
        if (!showing) return;
        const timer = setTimeout(() => setShowing(false), 1700);
        return () => clearTimeout(timer);
    }, [showing]);

    // The button just pressed is replaced, so keep keyboard focus in the bubble.
    useEffect(() => {
        if (moveFocus.current && actionRef.current) {
            actionRef.current.focus();
            moveFocus.current = false;
        }
    });

    const finished = round === ROUNDS;
    const turn = finished ? null : hand.turns[round];
    const answered = calledBluff !== null;

    const answer = (called: boolean) => {
        if (!turn) return;
        const lying = turn.claim !== hand.cards[turn.slot];
        if (called === lying) setScore((s) => s + 1);
        setCalledBluff(called);
        moveFocus.current = true;
    };

    const advance = (e: MouseEvent) => {
        // Ignore the second half of a double-click on the previous button.
        if (e.detail > 1) return;
        moveFocus.current = true;
        setCalledBluff(null);
        if (finished) {
            setHand(dealHand());
            setRound(0);
            setScore(0);
            setShowing(true);
        } else {
            setRound((r) => r + 1);
        }
    };

    const isFaceUp = (slot: number) => {
        if (showing || finished) return true;
        const at = hand.turns.findIndex((t) => t.slot === slot);
        return at !== -1 && (at < round || (at === round && answered));
    };

    const line = !turn
        ? `${score} of ${ROUNDS}. Friends lie better.`
        : answered
          ? verdict(calledBluff, turn.claim, hand.cards[turn.slot])
          : `“I'm the ${roleName(turn.claim)}.”`;

    const buttonClass = "min-h-11 px-4 rounded-lg text-sm whitespace-nowrap";

    return (
        <section aria-label="Practice round" className="w-full flex flex-col items-center">
            {/* Speech bubble. Its height is reserved so nothing below it moves. */}
            <div className="relative w-full max-w-lg min-h-28 sm:min-h-16 flex items-end justify-center mb-8">
                {!showing && (
                    <motion.div
                        className="relative isolate w-full rounded-2xl px-4 sm:pl-5 sm:pr-2.5 py-2.5 flex flex-col sm:flex-row items-center justify-between gap-x-4 gap-y-2 shadow-lg"
                        style={{ background: "var(--card-bg)", color: "var(--text)" }}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    >
                        <p aria-live="polite" className="text-lg leading-snug text-center sm:text-left">
                            {line}
                        </p>
                        <div className="flex gap-2 shrink-0">
                            {turn && !answered ? (
                                <>
                                    <button
                                        key="call"
                                        ref={actionRef}
                                        type="button"
                                        onClick={() => answer(true)}
                                        className={buttonClass}
                                        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
                                    >
                                        Call bluff
                                    </button>
                                    <button
                                        key="believe"
                                        type="button"
                                        onClick={() => answer(false)}
                                        className={buttonClass}
                                        style={{ background: "var(--divider)" }}
                                    >
                                        Believe it
                                    </button>
                                </>
                            ) : (
                                <button
                                    key="next"
                                    ref={actionRef}
                                    type="button"
                                    onClick={advance}
                                    className={buttonClass}
                                    style={{ background: "var(--divider)" }}
                                >
                                    {finished ? "Deal again" : round === ROUNDS - 1 ? "See how you did" : "Next card"}
                                </button>
                            )}
                        </div>
                        {turn && (
                            <span
                                aria-hidden="true"
                                className="absolute -z-10 -bottom-1.5 w-4 h-4 -ml-2 rotate-45 rounded-[3px] transition-[left] duration-300"
                                style={{
                                    background: "var(--card-bg)",
                                    left: `calc(50% + ${(turn.slot - 2) * FAN_SPREAD} * min(7rem, 20vw))`,
                                }}
                            />
                        )}
                    </motion.div>
                )}
            </div>

            <div className="grid justify-items-center" aria-hidden="true">
                {FAN.map((place, i) => {
                    const speaking = !showing && turn?.slot === i;
                    return (
                        <motion.div
                            key={i}
                            className="[grid-area:1/1] relative"
                            style={{ zIndex: speaking ? 10 : i, perspective: 900 }}
                            initial={{ opacity: 0, scale: 0.3, rotate: 0, x: "0%", y: 40 }}
                            animate={{
                                opacity: 1,
                                scale: speaking ? 1.08 : 1,
                                rotate: speaking ? place.rotate / 2 : place.rotate,
                                x: `${(i - 2) * FAN_SPREAD * 100}%`,
                                y: speaking ? place.y - 14 : place.y,
                            }}
                            transition={{ delay: showing ? i * 0.07 : 0, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        >
                            <motion.div
                                className="relative transform-3d"
                                initial={false}
                                animate={{ rotateY: isFaceUp(i) ? 0 : 180 }}
                                transition={{ duration: 0.5, ease: [0.65, 0, 0.35, 1] }}
                            >
                                <GameCard cardType={hand.cards[i]} size="hero" className="backface-hidden" />
                                <GameCard
                                    faceDown
                                    size="hero"
                                    className="absolute inset-0 backface-hidden rotate-y-180"
                                />
                            </motion.div>
                        </motion.div>
                    );
                })}
            </div>
        </section>
    );
}
