import { useId } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CardType } from "../../../server/shared/types";
import { MODES } from "../lib/modes";
import GameCard from "./GameCard";

interface ModePickerProps {
    value: string;
    onChange: (mode: string) => void;
    legend: string;
}

/** Pick a mode by turning its cards over. */
export default function ModePicker({ value, onChange, legend }: ModePickerProps) {
    const name = useId();
    const still = useReducedMotion();
    return (
        <fieldset>
            <legend className="text-sm">{legend}</legend>
            <div className="grid grid-cols-2">
                {MODES.map((mode) => {
                    const picked = value === mode.id;
                    return (
                        <label
                            key={mode.id}
                            className="group relative flex flex-col items-center gap-2 pt-5 snug:pt-3 pb-1 snug:pb-0 rounded-xl cursor-pointer has-focus-visible:outline-2 -outline-offset-2"
                            style={{ color: picked ? "var(--text)" : "var(--text-muted)" }}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={mode.id}
                                checked={picked}
                                onChange={() => onChange(mode.id)}
                                className="sr-only"
                            />
                            <span className="grid justify-items-center" aria-hidden="true">
                                {mode.cards.map((place, i) => (
                                    <motion.span
                                        key={i}
                                        className="[grid-area:1/1] block"
                                        style={{ perspective: 600 }}
                                        initial={false}
                                        animate={{ x: place.x, y: picked ? -6 : 2, rotate: place.rotate }}
                                        transition={{ duration: still ? 0 : 0.35, ease: [0.16, 1, 0.3, 1] }}
                                    >
                                        <motion.span
                                            className="relative block transform-3d"
                                            initial={false}
                                            animate={{ rotateY: picked ? 0 : 180 }}
                                            transition={{
                                                duration: still ? 0 : 0.45,
                                                delay: still ? 0 : i * 0.08,
                                                ease: [0.65, 0, 0.35, 1],
                                            }}
                                        >
                                            <GameCard cardType={CardType.DUKE} className="backface-hidden" />
                                            <GameCard
                                                faceDown
                                                className="absolute inset-0 backface-hidden rotate-y-180 group-hover:brightness-150"
                                            />
                                        </motion.span>
                                    </motion.span>
                                ))}
                            </span>
                            {mode.label}
                        </label>
                    );
                })}
            </div>
            {/* Both summaries hold their space, so switching never moves the button below. */}
            <div
                className="grid mt-2 text-sm leading-relaxed text-center text-balance"
                style={{ color: "var(--text-muted)" }}
            >
                {MODES.map((mode) => (
                    <p key={mode.id} className={`[grid-area:1/1] ${value === mode.id ? "" : "invisible"}`}>
                        {mode.summary}
                    </p>
                ))}
            </div>
        </fieldset>
    );
}
