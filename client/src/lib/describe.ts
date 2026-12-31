import { ActionType, type CardType, type GameAction } from "../../../server/shared/types";

/** Turns a player id into the name this viewer should read: "you" for themself. */
export type NameOf = (id?: string) => string;

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const possessive = (name: string) => (name === "you" ? "your" : `${name}'s`);

export function coinText(coins: number) {
    return `${coins} ${coins === 1 ? "coin" : "coins"}`;
}

/** "the Duke", or "two Dukes" for a double claim. */
export const claimed = (card: CardType | string, isDouble?: boolean) =>
    isDouble ? `two ${capitalize(card)}s` : `the ${capitalize(card)}`;

/** What a claimed action does, ready to follow "to": "steal 2 coins from you". */
export function effectOf(action: GameAction, nameOf: NameOf): string {
    const target = nameOf(action.targetId);
    switch (action.type) {
        case ActionType.TAX:
            return `take ${action.isDouble ? 5 : 3} coins`;
        case ActionType.STEAL:
            return `steal ${action.isDouble ? 3 : 2} coins from ${target}`;
        case ActionType.ASSASSINATE:
            return `assassinate one of ${possessive(target)} cards`;
        case ActionType.EXCHANGE:
            return "swap cards with the deck";
        default:
            return "take 2 coins";
    }
}

/** Part of a player's own story: what they did, and whether they were telling the truth when challenged. */
export function isMoveOf(action: GameAction, playerId: string): boolean {
    switch (action.type) {
        case ActionType.DECK_RESHUFFLED:
            return false;
        case ActionType.CHALLENGE_SUCCESS:
        case ActionType.CHALLENGE_FAIL:
        case ActionType.BLOCK_CHALLENGE_SUCCESS:
        case ActionType.BLOCK_CHALLENGE_FAIL:
            return action.playerId === playerId || action.targetId === playerId;
        default:
            return action.playerId === playerId;
    }
}

/** One plain sentence for something that already happened. */
export function describe(action: GameAction, nameOf: NameOf): string {
    const actor = capitalize(nameOf(action.playerId));
    const target = nameOf(action.targetId);
    const card = claimed(action.cardClaimed ?? "", action.isDouble);
    switch (action.type) {
        case ActionType.INCOME:
            return action.timedOut
                ? `${actor} ran out of time and took Income (+1 coin).`
                : `${actor} took Income (+1 coin).`;
        case ActionType.FOREIGN_AID:
            return `${actor} asked for Foreign Aid (+2 coins).`;
        case ActionType.COUP:
            if (!action.coupTargetCard) return `${actor} launched a Coup on ${target}.`;
            return `${actor} launched a Coup on ${target}, naming the ${capitalize(action.coupTargetCard)}: ${
                action.hit ? "a hit." : "a miss."
            }`;
        case ActionType.TAX:
        case ActionType.STEAL:
        case ActionType.ASSASSINATE:
        case ActionType.EXCHANGE:
            return `${actor} claimed ${card} to ${effectOf(action, nameOf)}.`;
        case ActionType.BLOCK:
            return `${actor} blocked.`;
        case ActionType.CHALLENGE_SUCCESS:
        case ActionType.BLOCK_CHALLENGE_SUCCESS:
            return `${actor} called ${possessive(target)} bluff: ${
                target === "you" ? "you" : "they"
            } didn't have ${card}.`;
        case ActionType.CHALLENGE_FAIL:
        case ActionType.BLOCK_CHALLENGE_FAIL:
            return `${actor} challenged ${target} and got it wrong: ${target} had ${card}.`;
        case ActionType.BLOCK_DECLARED:
            return action.redirectTargetId
                ? `${actor} claimed ${card} to send the assassination to ${nameOf(action.redirectTargetId)}.`
                : `${actor} claimed ${card} to block ${target}.`;
        case ActionType.CARD_LOST:
            return `${actor} ${action.timedOut ? "ran out of time and lost" : "lost"} the ${capitalize(
                action.cardRevealed ?? "card",
            )}.`;
        case ActionType.PLAYER_ELIMINATED:
            return `${actor} got knocked out.`;
        case ActionType.TURN_SKIPPED:
            return `${actor} ran out of time and missed a turn.`;
        case ActionType.PLAYER_LEFT:
            return `${actor} left the game.`;
        case ActionType.DECK_RESHUFFLED:
            return "The discard pile was shuffled back into the deck.";
    }
}
