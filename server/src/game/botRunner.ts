import { ActionType, ResponseType } from "../../shared/types.js";
import { BotDecision, decide } from "./botBrain.js";
import { Game } from "./Game.js";

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Slow enough to follow, and people get the first chance to challenge or block. */
function thinkingMs(game: Game, decision: BotDecision): number {
    switch (decision.kind) {
        case "act": {
            // Let a lost card finish turning over in the middle of the table (2.6s) first.
            const last = game.actionHistory[game.actionHistory.length - 1]?.type;
            const cardJustLost = last === ActionType.CARD_LOST || last === ActionType.PLAYER_ELIMINATED;
            return cardJustLost ? between(3600, 4600) : between(2000, 3200);
        }
        case "answer":
        case "answer-block":
            return decision.response === ResponseType.ALLOW ? between(900, 2200) : between(3000, 4500);
        default:
            return between(1500, 2500);
    }
}

export function carryOut(game: Game, botId: string, d: BotDecision): { success: boolean; error?: string } {
    switch (d.kind) {
        case "act":
            return game.declareAction(botId, d.action, d.targetId, d.isDouble, d.coupCard);
        case "answer":
            return game.answerClaim(botId, d.response, d.card, d.isDouble, d.redirectTargetId);
        case "answer-block":
            return game.answerBlock(botId, d.response);
        case "lose":
            return game.loseCard(botId, d.cardId);
        case "exchange":
            return game.performExchange(botId, d.keep);
    }
}

/** Per game: the wait each bot has already started thinking about. */
const thinking = new WeakMap<Game, Map<string, string>>();

/** Call after every change, once the timer is synced. Bots stop whenever the clock does, so they never play to an empty room. */
export function runBots(game: Game, onActed: () => void): void {
    const wait = game.timerKey;
    if (!wait) {
        thinking.delete(game);
        return;
    }
    const busy = thinking.get(game) ?? new Map<string, string>();
    thinking.set(game, busy);
    for (const bot of game.players) {
        if (!bot.isBot || busy.get(bot.id) === wait) continue;
        const decision = decide(game.getGameState(bot.id), bot.id);
        if (!decision) continue;
        busy.set(bot.id, wait);
        setTimeout(
            () => {
                // The moment may have passed: someone challenged, time ran out, or everyone left.
                if (game.timerKey !== wait || thinking.get(game) !== busy) return;
                const result = carryOut(game, bot.id, decision);
                if (result.success) onActed();
                else console.error(`${bot.name} (AI) couldn't move, so the clock will decide:`, result.error);
            },
            thinkingMs(game, decision),
        );
    }
}
