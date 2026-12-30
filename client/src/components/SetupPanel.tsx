import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import GameCard from "./GameCard";
import TableLayout from "./TableLayout";

const EASE = [0.16, 1, 0.3, 1] as const;

/** Wordmark, a hand of face-down cards, and the panel they're tucked behind. */
export default function SetupPanel({ cards, children }: { cards: number; children: ReactNode }) {
    // Six cards have to fit behind the panel, so a bigger hand sits tighter.
    const spread = cards > 4 ? 38 : 56;
    return (
        <TableLayout>
            <div className="flex-1 w-full max-w-sm flex flex-col items-center justify-center py-6">
                <Link to="/" aria-label="bluph home" className="text-6xl leading-none tracking-tight px-2 rounded-lg">
                    bluph
                </Link>

                <div className="mt-6 h-20 grid justify-items-center" aria-hidden="true">
                    <AnimatePresence>
                        {Array.from({ length: cards }, (_, i) => {
                            const fromCenter = i - (cards - 1) / 2;
                            return (
                                <motion.div
                                    key={i}
                                    className="[grid-area:1/1]"
                                    initial={{ opacity: 0, x: `${fromCenter * spread}%`, y: 70, rotate: 0 }}
                                    animate={{
                                        opacity: 1,
                                        x: `${fromCenter * spread}%`,
                                        y: Math.abs(fromCenter) * 6,
                                        rotate: fromCenter * 7,
                                    }}
                                    exit={{ opacity: 0, y: 70 }}
                                    transition={{ duration: 0.5, delay: i * 0.05, ease: EASE }}
                                >
                                    <GameCard faceDown size="hero" />
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </div>

                <div
                    className="relative z-10 w-full rounded-2xl p-5 flex flex-col gap-4 shadow-xl"
                    style={{ background: "var(--card-bg)" }}
                >
                    {children}
                </div>
            </div>
        </TableLayout>
    );
}
