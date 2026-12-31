import { STANDARD_SUMMARY, WAUKEGAN_SUMMARY } from "./rules";

/** Each mode is drawn as what you may claim in it: one card, or two of a kind. */
export const MODES = [
    {
        id: "standard",
        label: "Standard",
        summary: STANDARD_SUMMARY,
        felt: ["Standard rules", "Coup at 10 coins"],
        cards: [{ x: 0, rotate: -3 }],
    },
    {
        id: "waukegan",
        label: "Waukegan",
        summary: WAUKEGAN_SUMMARY,
        felt: ["Waukegan rules", "Name your Coup"],
        cards: [
            { x: -17, rotate: -9 },
            { x: 17, rotate: 8 },
        ],
    },
];

export const modeOf = (ruleset: string) => MODES.find((m) => m.id === ruleset) ?? MODES[0];
