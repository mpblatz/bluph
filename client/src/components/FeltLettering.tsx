import { motion } from "framer-motion";
import { modeOf } from "../lib/modes";

interface FeltLetteringProps {
    ruleset: string;
    width: number;
    height: number;
    /** Corner radius of the felt. */
    radius: number;
}

const INSET = 36;

/** House rules printed on the cloth, following the two corners beside your seat. */
export default function FeltLettering({ ruleset, width, height, radius }: FeltLetteringProps) {
    const [left, right] = modeOf(ruleset).felt;
    const r = radius - INSET;
    if (r < 120) return null;
    const bottom = height - INSET;
    const fontSize = Math.min(32, height / 20);
    // Pushed toward your seat, away from the players at the sides.
    const arcs = [
        {
            id: "felt-left",
            offset: "60%",
            text: left,
            d: `M ${INSET} ${height - radius} A ${r} ${r} 0 0 0 ${radius} ${bottom}`,
        },
        {
            id: "felt-right",
            offset: "40%",
            text: right,
            d: `M ${width - radius} ${bottom} A ${r} ${r} 0 0 0 ${width - INSET} ${height - radius}`,
        },
    ];
    return (
        <motion.svg
            aria-hidden="true"
            width={width}
            height={height}
            className="absolute inset-0 pointer-events-none select-none"
            fill="var(--text)"
            // Comes up once the cards are dealt.
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.72 }}
            transition={{ delay: 1.2, duration: 1.8, ease: "easeOut" }}
        >
            {arcs.map((arc) => (
                <g key={arc.id}>
                    <path id={arc.id} d={arc.d} fill="none" />
                    <text fontSize={fontSize} letterSpacing={2} textAnchor="middle">
                        <textPath href={`#${arc.id}`} startOffset={arc.offset}>
                            {arc.text}
                        </textPath>
                    </text>
                </g>
            ))}
        </motion.svg>
    );
}
