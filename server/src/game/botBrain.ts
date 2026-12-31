import {
    ActionType,
    Card,
    CardType,
    GamePhase,
    GameState,
    PlayerState,
    ResponseType,
    Ruleset,
} from "../../shared/types.js";

export type BotDecision =
    | { kind: "act"; action: ActionType; targetId?: string; isDouble?: boolean; coupCard?: CardType }
    | { kind: "answer"; response: ResponseType; card?: CardType; isDouble?: boolean; redirectTargetId?: string }
    | { kind: "answer-block"; response: ResponseType }
    | { kind: "lose"; cardId: string }
    | { kind: "exchange"; keep: string[] };

type Random = () => number;

const CARD_VALUE: Record<CardType, number> = {
    [CardType.DUKE]: 5,
    [CardType.CAPTAIN]: 4.2,
    [CardType.ASSASSIN]: 4,
    [CardType.CONTESSA]: 3.2,
    [CardType.AMBASSADOR]: 2,
};

const ALLOW: BotDecision = { kind: "answer", response: ResponseType.ALLOW };

/**
 * What a computer player does next, or null if the game isn't waiting for it.
 * It works only from the view a person in that seat would get, so it can't peek at hidden cards.
 */
export function decide(game: GameState, botId: string, random: Random = Math.random): BotDecision | null {
    const me = game.players.find((p) => p.id === botId) as PlayerState | undefined;
    if (!me?.isAlive || game.phase === GamePhase.WAITING || game.phase === GamePhase.ENDED) return null;

    if (game.playersWhoMustLoseCard.length > 0) {
        if (!game.playersWhoMustLoseCard.includes(botId)) return null;
        const keep = bestCards(me.cards, me.cards.length - 1, random);
        return { kind: "lose", cardId: me.cards.find((c) => !keep.includes(c))!.id };
    }
    const pending = game.pendingAction;
    if (pending?.exchangeCount != null) {
        if (!pending.exchangeOptions) return null;
        const keep = bestCards(pending.exchangeOptions, me.cards.length, random);
        return { kind: "exchange", keep: keep.map((c) => c.id) };
    }
    if (pending?.block) {
        if (pending.block.blockerId === botId || pending.block.responses[botId] !== undefined) return null;
        return answerBlock(game, me, random);
    }
    if (pending) {
        if (pending.action.playerId === botId || pending.responses[botId] !== undefined) return null;
        return answerClaim(game, me, random);
    }
    return game.currentPlayer?.id === botId ? takeTurn(game, me, random) : null;
}

/** The most useful hand of this size, preferring two different cards. */
function bestCards(cards: Card[], count: number, random: Random): Card[] {
    const kept: Card[] = [];
    const left = cards.map((card) => ({ card, value: CARD_VALUE[card.type] + random() * 1.5 }));
    while (kept.length < count && left.length > 0) {
        const worth = (o: (typeof left)[number]) => o.value - (kept.some((c) => c.type === o.card.type) ? 3 : 0);
        left.sort((a, b) => worth(b) - worth(a));
        kept.push(left.shift()!.card);
    }
    return kept;
}

const countOf = (me: PlayerState, type: CardType) => me.cards.filter((c) => c.type === type).length;
const cardsHeld = (p: GameState["players"][number]) => ("cardCount" in p ? p.cardCount : p.cards.length);
const rivals = (game: GameState, me: PlayerState) => game.players.filter((p) => p.isAlive && p.id !== me.id);

/** How many of this card (out of 3) could still be hidden from the bot. */
function unseen(game: GameState, me: PlayerState, type: CardType): number {
    const lost = game.players.flatMap((p) => p.revealedCards).filter((c) => c.type === type).length;
    return Math.max(0, 3 - countOf(me, type) - lost);
}

/** The chance that a player dealt at random holds this many of a card. */
function chanceOfHolding(game: GameState, me: PlayerState, playerId: string, type: CardType, needed: number): number {
    const player = game.players.find((p) => p.id === playerId);
    const held = player ? cardsHeld(player) : 0;
    const copies = unseen(game, me, type);
    if (held < needed || copies < needed) return 0;
    const hidden = 15 - me.cards.length - game.players.reduce((n, p) => n + p.revealedCards.length, 0);
    if (needed === 2) return (copies * (copies - 1)) / (hidden * (hidden - 1));
    let none = 1;
    for (let i = 0; i < held; i++) none *= (hidden - copies - i) / (hidden - i);
    return 1 - none;
}

/** Whether to call a claim a lie. Certain when the cards rule it out, otherwise an occasional hunch. */
function doubts(
    game: GameState,
    me: PlayerState,
    claim: { playerId: string; card: CardType; isDouble?: boolean },
    aimedAtMe: boolean,
    random: Random,
): boolean {
    const chance = chanceOfHolding(game, me, claim.playerId, claim.card, claim.isDouble ? 2 : 1);
    if (chance === 0) return random() < 0.95;
    let hunch = 0.06 + Math.max(0, 0.45 - chance) * 0.5;
    if (aimedAtMe) hunch += 0.1;
    if (me.cards.length === 1) hunch *= 0.4;
    // With more people able to challenge, each one can afford to hold back.
    else hunch *= Math.min(1, 2 / rivals(game, me).length);
    return random() < hunch;
}

function answerClaim(game: GameState, me: PlayerState, random: Random): BotDecision {
    const { action, canChallenge, blockableBy } = game.pendingAction!;
    const aimedAtMe = action.targetId === me.id;
    const challenge: BotDecision = { kind: "answer", response: ResponseType.CHALLENGE };
    const block = (card: CardType, isDouble?: boolean, redirectTargetId?: string): BotDecision => ({
        kind: "answer",
        response: ResponseType.BLOCK,
        card,
        isDouble,
        redirectTargetId,
    });
    const canBlock = blockableBy.includes(me.id);
    const lastCard = me.cards.length === 1;

    if (action.type === ActionType.ASSASSINATE && canBlock) {
        const contessas = countOf(me, CardType.CONTESSA);
        if (contessas >= 2 && game.ruleset === Ruleset.WAUKEGAN) {
            const others = rivals(game, me).filter((p) => p.id !== action.playerId);
            return block(CardType.CONTESSA, true, pick(others, random)?.id);
        }
        if (contessas >= 1 && !action.isDouble) return block(CardType.CONTESSA);
        if (doubts(game, me, { ...action, card: action.cardClaimed! }, true, random)) return challenge;
        const canBluff = !action.isDouble && unseen(game, me, CardType.CONTESSA) > 0;
        // Letting it through would be the end, so take the better of two gambles.
        if (lastCard) return canBluff && random() < 0.6 ? block(CardType.CONTESSA) : challenge;
        // Caught bluffing a Contessa in Waukegan costs every card.
        const nerve = game.ruleset === Ruleset.WAUKEGAN ? 0.08 : 0.2;
        return canBluff && random() < nerve ? block(CardType.CONTESSA) : ALLOW;
    }

    if (canBlock) {
        const blockers =
            action.type === ActionType.FOREIGN_AID ? [CardType.DUKE] : [CardType.CAPTAIN, CardType.AMBASSADOR];
        const held = blockers.find((type) => countOf(me, type) > 0);
        if (held && random() < 0.9) return block(held);
        const bluff = pick(
            blockers.filter((type) => unseen(game, me, type) > 0),
            random,
        );
        const nerve = (aimedAtMe ? 0.15 : 0.04) * (lastCard ? 0.5 : 1);
        if (bluff && random() < nerve) return block(bluff);
    }
    if (canChallenge && doubts(game, me, { ...action, card: action.cardClaimed! }, aimedAtMe, random)) return challenge;
    return ALLOW;
}

function answerBlock(game: GameState, me: PlayerState, random: Random): BotDecision {
    const { action, block } = game.pendingAction!;
    const claim = { playerId: block!.blockerId, card: block!.cardClaimed, isDouble: block!.isDouble };
    // Only the player being blocked, or whoever it's sent on to, has a reason to risk a card.
    const involved = action.playerId === me.id || block!.redirectTargetId === me.id;
    const challenge = involved && doubts(game, me, claim, true, random);
    return { kind: "answer-block", response: challenge ? ResponseType.CHALLENGE : ResponseType.ALLOW };
}

function takeTurn(game: GameState, me: PlayerState, random: Random): BotDecision {
    const waukegan = game.ruleset === Ruleset.WAUKEGAN;
    const targets = rivals(game, me);
    const threat = best(targets, (p) => p.coins + cardsHeld(p) * 3 + random() * 5);
    const richest = best(targets, (p) => p.coins + random() * 2);

    if (me.coins >= 10 || (me.coins >= 7 && random() < (waukegan ? 0.5 : 0.85))) {
        const coupCard = waukegan ? guessCard(game, me, threat.id, random) : undefined;
        return { kind: "act", action: ActionType.COUP, targetId: threat.id, coupCard };
    }

    const options: { weight: number; move: BotDecision }[] = [
        { weight: 0.8, move: { kind: "act", action: ActionType.INCOME } },
        { weight: 1.3, move: { kind: "act", action: ActionType.FOREIGN_AID } },
    ];
    const claim = (action: ActionType, card: CardType, truthful: number, bluff: number, targetId?: string) => {
        const held = countOf(me, card);
        if (held === 0 && unseen(game, me, card) === 0) return;
        const nerve = me.cards.length === 1 ? 0.5 : 1;
        options.push({
            weight: held > 0 ? truthful : bluff * nerve,
            move: { kind: "act", action, targetId, isDouble: waukegan && held >= 2 && random() < 0.8 },
        });
    };
    claim(ActionType.TAX, CardType.DUKE, 5, 0.9);
    claim(ActionType.EXCHANGE, CardType.AMBASSADOR, 2, 0.3);
    if (richest.coins > 0) {
        const worth = Math.min(2, richest.coins) / 2;
        claim(ActionType.STEAL, CardType.CAPTAIN, 4.5 * worth, 0.6 * worth, richest.id);
    }
    if (me.coins >= 3) claim(ActionType.ASSASSINATE, CardType.ASSASSIN, 6, 0.5, threat.id);

    let roll = random() * options.reduce((sum, o) => sum + o.weight, 0);
    return (options.find((o) => (roll -= o.weight) < 0) ?? options[0]).move;
}

/** Naming a card to Coup: whatever is most likely, leaning on what they've claimed to have. */
function guessCard(game: GameState, me: PlayerState, targetId: string, random: Random): CardType {
    const claimed = (type: CardType) =>
        game.actionHistory.some(
            (a) =>
                a.playerId === targetId &&
                a.cardClaimed === type &&
                a.type !== ActionType.CHALLENGE_SUCCESS &&
                a.type !== ActionType.CHALLENGE_FAIL &&
                a.type !== ActionType.BLOCK_CHALLENGE_SUCCESS &&
                a.type !== ActionType.BLOCK_CHALLENGE_FAIL,
        );
    return best(Object.values(CardType), (type) => {
        const copies = unseen(game, me, type);
        return copies === 0 ? -1 : copies + (claimed(type) ? 2 : 0) + random();
    });
}

function pick<T>(items: T[], random: Random): T | undefined {
    return items[Math.floor(random() * items.length)];
}

function best<T>(items: T[], score: (item: T) => number): T {
    return items.map((item) => ({ item, score: score(item) })).reduce((a, b) => (b.score > a.score ? b : a)).item;
}
