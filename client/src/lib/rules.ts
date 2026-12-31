import type { CardType } from "../../../server/shared/types";

export interface Rule {
    name: string;
    role?: `${CardType}`;
    desc: string;
}

export const EXCHANGE_DESC =
    "Draw 2 cards from the deck, keep as many as you had, discard the rest. Can be challenged.";

export const DISCARD_DESC =
    "Cards that are lost or swapped out go to the discard pile. When the deck runs too low to draw from, the pile is shuffled back in.";

export const STANDARD_SUMMARY = "The classic game: claim one card at a time, and you have to Coup at 10 coins.";

export const WAUKEGAN_SUMMARY =
    "House rules: claim two of the same card for a stronger move. Coups are never forced, but you must name the card, and a miss wastes your coins.";

export const HOW_TO_PLAY = [
    "Each player gets 2 coins and 2 hidden cards, called influence.",
    "On your turn, take an action. You can claim any card, whether you have it or not.",
    "Think someone's lying? Challenge them. Whoever is wrong loses a card.",
    "Lose both cards and you're out. Last one standing wins.",
];

export const STANDARD_ACTIONS: Rule[] = [
    { name: "Income", desc: "Take 1 coin. Cannot be blocked or challenged." },
    { name: "Foreign Aid", desc: "Take 2 coins. Can be blocked by the Duke." },
    {
        name: "Coup",
        desc: "Pay 7 coins to eliminate one of a player's influence cards. Mandatory at 10+ coins.",
    },
    { name: "Tax", role: "duke", desc: "Take 3 coins. Can be challenged." },
    {
        name: "Steal",
        role: "captain",
        desc: "Take 2 coins from another player. Can be blocked by Ambassador or Captain. Can be challenged.",
    },
    {
        name: "Assassinate",
        role: "assassin",
        desc: "Pay 3 coins to eliminate one of a target's influence cards. Can be blocked by Contessa. Can be challenged.",
    },
    { name: "Exchange", role: "ambassador", desc: EXCHANGE_DESC },
    { name: "Block", role: "contessa", desc: "Block an assassination attempt against you. Can be challenged." },
];

export const WAUKEGAN_RULES: Rule[] = [
    { name: "Coin Cap", desc: "Maximum 12 coins. Income and Foreign Aid are blocked at 10+. No forced Coup." },
    {
        name: "Double Claims",
        desc: "On your turn you can claim to have two of the same card for a powered-up effect. If someone challenges you, you have to prove you hold both.",
    },
    { name: "Double Duke", role: "duke", desc: "Take 5 coins instead of 3." },
    { name: "Double Captain", role: "captain", desc: "Steal 3 coins. Cannot be blocked." },
    { name: "Double Ambassador", role: "ambassador", desc: "Draw 3 cards from the deck instead of 2." },
    {
        name: "Double Assassin",
        role: "assassin",
        desc: "The target cannot block with a single Contessa. Requires Double Contessa to block.",
    },
    {
        name: "Double Contessa",
        role: "contessa",
        desc: "Redirect an assassination to another player instead of blocking it outright.",
    },
    {
        name: "Targeted Coup",
        desc: "When you Coup, choose a specific card type to remove. You get a fresh 20 seconds to decide. If the target has it, that card is eliminated. If not, your 7 coins are wasted.",
    },
    {
        name: "Dylan's Gambit",
        role: "contessa",
        desc: "If you bluff a Contessa block against an assassination and are caught, you lose all your influence cards immediately. Instant elimination.",
    },
];
