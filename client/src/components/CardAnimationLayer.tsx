import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { CardAnimation } from "../hooks/useCardAnimations";
import type { CardPilesRef } from "./CardPiles";
import GameCard from "./GameCard";

interface Coords {
    x: number;
    y: number;
}

interface ResolvedAnimation extends CardAnimation {
    from: Coords;
    to: Coords;
}

interface CardAnimationLayerProps {
    animations: CardAnimation[];
    onComplete: (animId: string) => void;
    playerRefs: React.RefObject<Map<string, HTMLDivElement>>;
    cardPilesRef: React.RefObject<CardPilesRef | null>;
}

function getRefCenter(el: HTMLElement | null | undefined): Coords | null {
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export default function CardAnimationLayer({
    animations,
    onComplete,
    playerRefs,
    cardPilesRef,
}: CardAnimationLayerProps) {
    const [resolved, setResolved] = useState<ResolvedAnimation[]>([]);
    const resolvedIdsRef = useRef<Set<string>>(new Set());

    // Resolve animations to pixel coordinates
    useEffect(() => {
        const newResolved: ResolvedAnimation[] = [];

        for (const anim of animations) {
            if (resolvedIdsRef.current.has(anim.id)) continue;

            const fromEl = getElement(anim.fromRef);
            const toEl = getElement(anim.toRef);
            const from = getRefCenter(fromEl);
            const to = getRefCenter(toEl);

            if (from && to) {
                resolvedIdsRef.current.add(anim.id);
                newResolved.push({ ...anim, from, to });
            }
        }

        if (newResolved.length > 0) {
            setResolved((prev) => [...prev, ...newResolved]);
        }
    }, [animations]);

    function getElement(refKey: string): HTMLElement | null | undefined {
        if (refKey === "deck") return cardPilesRef.current?.deckEl;
        if (refKey === "discard") return cardPilesRef.current?.discardEl;
        return playerRefs.current?.get(refKey);
    }

    function handleComplete(animId: string) {
        resolvedIdsRef.current.delete(animId);
        setResolved((prev) => prev.filter((a) => a.id !== animId));
        onComplete(animId);
    }

    // Card dimensions for centering
    const cardW = 64;
    const cardH = 88;

    return (
        <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 50 }}>
            <AnimatePresence>
                {resolved.map((anim) => {
                    const fromX = anim.from.x - cardW / 2;
                    const fromY = anim.from.y - cardH / 2;
                    const toX = anim.to.x - cardW / 2;
                    const toY = anim.to.y - cardH / 2;

                    // Arc offset for card loss (slight upward arc)
                    const midY = anim.type === "lose" ? Math.min(fromY, toY) - 40 : undefined;

                    return (
                        <motion.div
                            key={anim.id}
                            initial={{
                                x: fromX,
                                y: fromY,
                                scale: 0.7,
                                rotate: 0,
                                opacity: 1,
                            }}
                            animate={{
                                x: toX,
                                y: midY !== undefined ? [fromY, midY, toY] : toY,
                                scale: [0.7, 1.1, 1],
                                rotate: anim.type === "deal" ? [0, -8, 4, 0] : 0,
                                opacity: 1,
                            }}
                            exit={{
                                opacity: 0,
                                scale: 0.8,
                                transition: { duration: 0.15 },
                            }}
                            transition={{
                                duration: anim.duration,
                                delay: anim.delay / 1000,
                                ease: "easeInOut",
                            }}
                            onAnimationComplete={() => handleComplete(anim.id)}
                            style={{
                                position: "fixed",
                                width: cardW,
                                height: cardH,
                                zIndex: 100,
                            }}
                        >
                            {anim.flipToFaceUp ? (
                                <FlipCard cardType={anim.cardType} duration={anim.duration} delay={anim.delay / 1000} />
                            ) : (
                                <GameCard
                                    cardType={anim.cardType}
                                    faceDown={anim.faceDown}
                                />
                            )}
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
}

/** Card that flips from face-down to face-up mid-flight */
function FlipCard({
    cardType,
    duration,
    delay,
}: {
    cardType: CardAnimation["cardType"];
    duration: number;
    delay: number;
}) {
    const [flipped, setFlipped] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setFlipped(true), (delay + duration * 0.4) * 1000);
        return () => clearTimeout(timer);
    }, [duration, delay]);

    return (
        <div style={{ perspective: 600, width: "100%", height: "100%" }}>
            <motion.div
                animate={{ rotateY: flipped ? 180 : 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                style={{
                    width: "100%",
                    height: "100%",
                    transformStyle: "preserve-3d",
                    position: "relative",
                }}
            >
                {/* Back (face-down) */}
                <div
                    style={{
                        position: "absolute",
                        width: "100%",
                        height: "100%",
                        backfaceVisibility: "hidden",
                    }}
                >
                    <GameCard faceDown />
                </div>
                {/* Front (face-up) */}
                <div
                    style={{
                        position: "absolute",
                        width: "100%",
                        height: "100%",
                        backfaceVisibility: "hidden",
                        transform: "rotateY(180deg)",
                    }}
                >
                    <GameCard cardType={cardType} />
                </div>
            </motion.div>
        </div>
    );
}
