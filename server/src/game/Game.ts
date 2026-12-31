import {
    ActionType,
    Card,
    CardType,
    GameAction,
    GamePhase,
    GamePlayerView,
    GameState,
    GameTimer,
    PendingAction,
    ResponseType,
    Ruleset,
} from "../../shared/types.js";
import { FACES } from "../../shared/faces.js";
import { createDeck, shuffleDeck } from "../utils/cardUtils.js";
import { Player } from "./Player.js";

const TIMER_MS: Record<GameTimer["kind"], number> = {
    turn: 20000,
    respond: 10000,
    exchange: 20000,
    lose: 15000,
};

export class Game {
    public readonly code: string;
    public hostPlayerId: string;
    public lastActivityAt: Date;
    public players: Player[];
    public deck: Card[];
    public currentPlayerIndex: number;
    public phase: GamePhase;
    public pendingAction: PendingAction | null;
    public actionHistory: GameAction[];
    public readonly createdAt: Date;
    public readonly maxPlayers: number;
    public playersWhoMustLoseCard: Set<string>;
    public chatHistory: { id: string; playerId: string; playerName: string; text: string; timestamp: Date }[];
    public readonly ruleset: Ruleset;
    public turnNumber: number = 0;
    /** The turn on which naming a card to Coup got its own 20 seconds. */
    private namingCoupOnTurn: number = -1;
    public timerHandle: ReturnType<typeof setTimeout> | null = null;
    public timerKey: string | null = null;
    private timerKind: GameTimer["kind"] = "turn";
    private timerEndsAt: number = 0;
    /** Cards nobody can play: lost ones and the ones handed back in an exchange. Shuffled into the deck when it runs low. */
    public discardPile: Card[];
    private pendingResolution: "action_success" | "action_fail" | "next_turn";

    constructor(gameCode: string, hostPlayerId: string, ruleset: Ruleset = Ruleset.STANDARD) {
        this.code = gameCode;
        this.hostPlayerId = hostPlayerId;
        this.ruleset = ruleset;
        this.lastActivityAt = new Date();
        this.players = [];
        this.deck = [];
        this.discardPile = [];
        this.currentPlayerIndex = 0;
        this.phase = GamePhase.WAITING;
        this.pendingAction = null;
        this.actionHistory = [];
        this.chatHistory = [];
        this.createdAt = new Date();
        this.maxPlayers = 6;
        this.playersWhoMustLoseCard = new Set();
        this.pendingResolution = "next_turn";
    }

    public addPlayer(player: Player): boolean {
        if (this.players.length >= this.maxPlayers) return false;
        if (this.phase !== GamePhase.WAITING) return false;
        if (this.players.some((p) => p.id === player.id)) return false;
        player.face = this.freeFace(player.face);
        this.players.push(player);
        return true;
    }

    /** Seats a computer player, named after a face nobody at the table has. */
    public addBot(): Player | null {
        const taken = this.players.map((p) => p.name.toLowerCase());
        const free = FACES.map((_, face) => face).filter(
            (face) =>
                !this.players.some((p) => p.face === face) && !taken.includes(FACES[face].label.toLowerCase()),
        );
        const face = free[Math.floor(Math.random() * free.length)] ?? 0;
        const bot = new Player(crypto.randomUUID(), FACES[face].label, "", face);
        bot.isBot = true;
        bot.isReady = true;
        return this.addPlayer(bot) ? bot : null;
    }

    public removeBot(botId: string): boolean {
        if (this.phase !== GamePhase.WAITING || !this.getPlayerById(botId)?.isBot) return false;
        return this.removePlayer(botId);
    }

    /** Nobody but computer players left. */
    public isDeserted(): boolean {
        return this.players.every((p) => p.hasLeft || p.isBot);
    }

    /** The face they asked for, or the next one nobody at the table has. */
    private freeFace(wanted: number): number {
        const start = Number.isInteger(wanted) && wanted >= 0 && wanted < FACES.length ? wanted : 0;
        for (let i = 0; i < FACES.length; i++) {
            const face = (start + i) % FACES.length;
            if (!this.players.some((p) => p.face === face)) return face;
        }
        return start;
    }

    public removePlayer(playerId: string): boolean {
        const playerIndex = this.players.findIndex((p) => p.id === playerId);
        if (playerIndex === -1) return false;
        const player = this.players[playerIndex];
        if (this.phase === GamePhase.PLAYING && player.cards.length > 0) {
            this.deck.push(...player.cards);
            this.deck = shuffleDeck(this.deck);
        }
        this.players.splice(playerIndex, 1);
        if (playerIndex <= this.currentPlayerIndex && this.currentPlayerIndex > 0) {
            this.currentPlayerIndex--;
        }
        return true;
    }

    public reconnectPlayer(playerId: string, newSocketId: string): boolean {
        const player = this.getPlayerById(playerId);
        if (!player) return false;
        player.socketId = newSocketId;
        player.setConnectionStatus(true);
        return true;
    }

    public resetGame(): void {
        this.players = this.players.filter((p) => !p.hasLeft);
        for (const player of this.players) {
            player.cards = [];
            player.revealedCards = [];
            player.coins = 2;
            player.isAlive = true;
            player.isReady = player.isBot;
        }
        this.deck = [];
        this.discardPile = [];
        this.pendingAction = null;
        this.actionHistory = [];
        this.playersWhoMustLoseCard = new Set();
        this.pendingResolution = "next_turn";
        this.currentPlayerIndex = 0;
        this.phase = GamePhase.WAITING;
        this.clearTimer();
        this.updateActivity();
    }

    public startGame(): boolean {
        if (this.players.length < 2) return false;
        if (this.phase !== GamePhase.WAITING) return false;
        this.deck = shuffleDeck(createDeck());
        for (const player of this.players) {
            for (let i = 0; i < 2; i++) {
                const card = this.deck.pop();
                if (card) player.addCard(card);
            }
        }
        this.phase = GamePhase.PLAYING;
        this.currentPlayerIndex = 0;
        this.turnNumber++;
        return true;
    }

    /** The game as one player may see it: their own cards, and only counts for everything else hidden. */
    public getGameState(forPlayerId: string): GameState {
        const players: GamePlayerView[] = this.players.map((p) =>
            p.id === forPlayerId ? p.getPrivateState() : p.getPublicState(),
        );
        let pendingAction = this.pendingAction;
        if (pendingAction?.exchangeOptions) {
            const { exchangeOptions, ...visible } = pendingAction;
            pendingAction = {
                ...visible,
                exchangeCount: exchangeOptions.length,
                ...(pendingAction.action.playerId === forPlayerId && { exchangeOptions }),
            };
        }
        return {
            code: this.code,
            phase: this.phase,
            players,
            currentPlayerIndex: this.currentPlayerIndex,
            currentPlayer: this.getCurrentPlayer()?.getPublicState(),
            pendingAction,
            deckCount: this.deck.length,
            discardCount: this.discardPile.length,
            winner: this.phase === GamePhase.ENDED ? this.getWinner()?.getPublicState() : undefined,
            actionHistory: this.actionHistory,
            createdAt: this.createdAt,
            maxPlayers: this.maxPlayers,
            hostPlayerId: this.hostPlayerId,
            playersWhoMustLoseCard: Array.from(this.playersWhoMustLoseCard),
            ruleset: this.ruleset,
            turnNumber: this.turnNumber,
            timer: this.timerKey
                ? { kind: this.timerKind, remainingMs: Math.max(0, this.timerEndsAt - Date.now()) }
                : null,
        };
    }

    // --- Timing ---

    /**
     * What the game is waiting for right now. Every state that needs a player has a limit,
     * so nobody can stall the table. The key changes whenever the wait is a new one.
     */
    private getWait(): { key: string; kind: GameTimer["kind"] } | null {
        // Nobody is here to play: pause until someone comes back.
        if (!this.players.some((p) => p.isConnected && !p.hasLeft && !p.isBot)) return null;
        if (this.phase === GamePhase.WAITING || this.phase === GamePhase.ENDED) return null;
        if (this.playersWhoMustLoseCard.size > 0) {
            const ids = Array.from(this.playersWhoMustLoseCard).join();
            const lostSoFar = this.actionHistory.filter((a) => a.type === ActionType.CARD_LOST).length;
            return { key: `lose:${ids}:${lostSoFar}`, kind: "lose" };
        }
        const pa = this.pendingAction;
        if (pa?.exchangeOptions) return { key: `exchange:${pa.action.id}`, kind: "exchange" };
        if (pa) return { key: `${pa.block ? "block" : "action"}:${pa.action.id}`, kind: "respond" };
        const naming = this.namingCoupOnTurn === this.turnNumber;
        return { key: `${naming ? "name-coup" : "turn"}:${this.turnNumber}`, kind: "turn" };
    }

    /** Waukegan: picking a target restarts the clock so there's time to name a card. Once per turn, so it can't stall. */
    public startNamingCoup(playerId: string, targetId: string): { success: boolean; error?: string } {
        const player = this.getCurrentPlayer();
        const target = this.getPlayerById(targetId);
        if (
            this.ruleset !== Ruleset.WAUKEGAN ||
            this.phase !== GamePhase.PLAYING ||
            this.pendingAction ||
            this.playersWhoMustLoseCard.size > 0 ||
            player?.id !== playerId ||
            !player.canAfford(7) ||
            !target?.isAlive ||
            targetId === playerId
        ) {
            return { success: false, error: "You can't Coup right now." };
        }
        this.namingCoupOnTurn = this.turnNumber;
        this.updateActivity();
        return { success: true };
    }

    /** Starts a timer for the current wait, or leaves the running one alone if the wait hasn't changed. */
    public syncTimer(onTimeout: () => void): void {
        const wait = this.getWait();
        if (!wait) {
            this.clearTimer();
            return;
        }
        if (wait.key === this.timerKey) return;
        this.clearTimer();
        const ms = TIMER_MS[wait.kind];
        this.timerKey = wait.key;
        this.timerKind = wait.kind;
        this.timerEndsAt = Date.now() + ms;
        this.timerHandle = setTimeout(() => {
            this.clearTimer();
            this.resolveTimeout();
            onTimeout();
        }, ms);
    }

    public clearTimer(): void {
        if (this.timerHandle) clearTimeout(this.timerHandle);
        this.timerHandle = null;
        this.timerKey = null;
    }

    /** Makes the default choice for whoever ran out of time. */
    private resolveTimeout(): void {
        if (this.phase === GamePhase.WAITING || this.phase === GamePhase.ENDED) return;
        if (this.playersWhoMustLoseCard.size > 0) {
            for (const id of Array.from(this.playersWhoMustLoseCard)) {
                const cards = this.getPlayerById(id)?.cards ?? [];
                const card = cards[Math.floor(Math.random() * cards.length)];
                if (card) this.loseCard(id, card.id, true);
            }
            return;
        }
        const pa = this.pendingAction;
        if (pa?.exchangeOptions) {
            const actor = this.getPlayerById(pa.action.playerId);
            if (actor) this.performExchange(actor.id, actor.cards.map((c) => c.id));
            return;
        }
        if (pa?.block) {
            this.resolveStandingBlock();
            this.finalizePendingResolution();
            return;
        }
        if (pa) {
            this.pendingResolution = "action_success";
            this.finalizePendingResolution();
            return;
        }
        const player = this.getCurrentPlayer();
        if (!player) return;
        if (this.declareAction(player.id, ActionType.INCOME).success) {
            this.actionHistory[this.actionHistory.length - 1].timedOut = true;
        } else {
            this.log({ type: ActionType.TURN_SKIPPED, playerId: player.id });
            this.nextTurn();
        }
    }

    private log(entry: Omit<GameAction, "id" | "timestamp">): void {
        this.actionHistory.push({ id: crypto.randomUUID(), timestamp: new Date(), ...entry });
    }

    /** Shuffles the discard pile into the deck if the deck can't cover the next draw. */
    private refillDeck(needed: number, drawerId: string): void {
        if (this.deck.length >= needed || this.discardPile.length === 0) return;
        this.deck = shuffleDeck([...this.deck, ...this.discardPile]);
        this.discardPile = [];
        // Those cards are back in play, so seats can't keep showing them as gone.
        for (const p of this.players) p.revealedCards = [];
        this.log({ type: ActionType.DECK_RESHUFFLED, playerId: drawerId });
    }

    /** A proven claim: the shown cards go back into the deck and the player draws replacements. */
    private swapProvenCards(player: Player, cards: Card[]): void {
        this.refillDeck(cards.length, player.id);
        for (const card of cards) player.removeCard(card.id);
        this.deck = shuffleDeck([...this.deck, ...cards]);
        for (let i = 0; i < cards.length; i++) player.addCard(this.deck.pop()!);
    }

    /** Discards cards, face up at the owner's seat until the next reshuffle, and knocks them out if none are left. */
    private revealCards(player: Player, cards: Card[], timedOut?: boolean): void {
        for (const card of [...cards]) {
            if (!player.removeCard(card.id)) continue;
            this.discardPile.push(card);
            player.revealedCards.push(card);
            this.log({
                type: ActionType.CARD_LOST,
                playerId: player.id,
                cardRevealed: card.type,
                timedOut: timedOut || undefined,
            });
        }
        if (player.cards.length === 0 && player.isAlive) {
            player.eliminate();
            this.log({ type: ActionType.PLAYER_ELIMINATED, playerId: player.id });
        }
    }

    /** A player leaves mid-game for good: their cards are revealed and the game moves on without them. */
    public leave(playerId: string): void {
        const player = this.getPlayerById(playerId);
        if (!player || player.hasLeft) return;
        if (this.phase === GamePhase.WAITING) {
            this.removePlayer(playerId);
            const nextHost = this.players.find((p) => !p.isBot);
            if (this.hostPlayerId === playerId && nextHost) this.hostPlayerId = nextHost.id;
            return;
        }
        player.hasLeft = true;
        player.setConnectionStatus(false);
        if (this.phase === GamePhase.ENDED || !player.isAlive) return;

        this.log({ type: ActionType.PLAYER_LEFT, playerId });
        const pa = this.pendingAction;
        if (pa?.exchangeOptions && pa.action.playerId === playerId) {
            const drawn = pa.exchangeOptions.filter((o) => !player.cards.some((c) => c.id === o.id));
            this.discardPile.push(...drawn);
        }
        this.revealCards(player, player.cards);
        const owedCard = this.playersWhoMustLoseCard.delete(playerId);

        if (this.isGameOver()) {
            this.endGame();
            return;
        }
        const isActor = pa?.action.playerId === playerId;
        if (isActor) {
            this.pendingAction = null;
            this.pendingResolution = "action_fail";
            this.phase = GamePhase.PLAYING;
        }
        if (this.playersWhoMustLoseCard.size > 0) return; // Someone else still owes a card first.
        if (isActor || owedCard) {
            this.finalizePendingResolution();
        } else if (pa?.block) {
            if (pa.block.blockerId === playerId) {
                this.pendingResolution = "action_success";
                this.finalizePendingResolution();
            } else if (this.allResponded(pa.block.responses, pa.block.blockerId)) {
                this.resolveStandingBlock();
                this.finalizePendingResolution();
            }
        } else if (pa && !pa.exchangeOptions) {
            if (this.allResponded(pa.responses, pa.action.playerId)) {
                this.pendingResolution = "action_success";
                this.finalizePendingResolution();
            }
        } else if (!pa && this.getCurrentPlayer()?.id === playerId) {
            this.nextTurn();
        }
    }

    private allResponded(responses: { [playerId: string]: ResponseType }, exceptId: string): boolean {
        return this.getAlivePlayers().every((p) => p.id === exceptId || responses[p.id] !== undefined);
    }

    /** The block goes unchallenged: a Double Contessa redirects the assassination, anything else stops the action. */
    private resolveStandingBlock(): void {
        const pa = this.pendingAction;
        const redirectId = pa?.block?.isDouble ? pa.block.redirectTargetId : undefined;
        const redirectTarget = redirectId ? this.getPlayerById(redirectId) : null;
        if (pa && pa.action.type === ActionType.ASSASSINATE && redirectTarget?.isAlive) {
            pa.action = { ...pa.action, targetId: redirectTarget.id };
            this.pendingResolution = "action_success";
        } else {
            this.pendingResolution = "action_fail";
        }
    }

    public getCurrentPlayer(): Player | null {
        if (this.players.length === 0) return null;
        return this.players[this.currentPlayerIndex];
    }

    public getPlayerById(playerId: string): Player | null {
        return this.players.find((p) => p.id === playerId) || null;
    }

    public getAlivePlayers(): Player[] {
        return this.players.filter((p) => p.isAlive);
    }

    public nextTurn(): void {
        const alivePlayers = this.getAlivePlayers();
        if (alivePlayers.length <= 1) {
            this.endGame();
            return;
        }
        do {
            this.currentPlayerIndex = (this.currentPlayerIndex + 1) % this.players.length;
        } while (!this.players[this.currentPlayerIndex].isAlive);
        this.turnNumber++;
    }

    public isGameOver(): boolean {
        return this.getAlivePlayers().length <= 1;
    }

    public endGame(): void {
        this.phase = GamePhase.ENDED;
        this.pendingAction = null;
        this.playersWhoMustLoseCard.clear();
        this.clearTimer();
    }

    public getWinner(): Player | null {
        const alivePlayers = this.getAlivePlayers();
        return alivePlayers.length === 1 ? alivePlayers[0] : null;
    }

    public updateActivity(): void {
        this.lastActivityAt = new Date();
    }

    public setPlayerReady(playerId: string, ready: boolean): boolean {
        if (this.phase !== GamePhase.WAITING) return false;
        const player = this.getPlayerById(playerId);
        if (!player) return false;
        player.isReady = ready;
        return true;
    }

    // --- Action Management ---

    private getCardForAction(actionType: ActionType): CardType | undefined {
        switch (actionType) {
            case ActionType.TAX:
                return CardType.DUKE;
            case ActionType.ASSASSINATE:
                return CardType.ASSASSIN;
            case ActionType.STEAL:
                return CardType.CAPTAIN;
            case ActionType.EXCHANGE:
                return CardType.AMBASSADOR;
            default:
                return undefined;
        }
    }

    private getBlockableCards(actionType: ActionType): CardType[] {
        switch (actionType) {
            case ActionType.FOREIGN_AID:
                return [CardType.DUKE];
            case ActionType.ASSASSINATE:
                return [CardType.CONTESSA];
            case ActionType.STEAL:
                return [CardType.AMBASSADOR, CardType.CAPTAIN];
            default:
                return [];
        }
    }

    private getActionCost(actionType: ActionType): number {
        switch (actionType) {
            case ActionType.COUP:
                return 7;
            case ActionType.ASSASSINATE:
                return 3;
            default:
                return 0;
        }
    }

    public declareAction(
        playerId: string,
        actionType: ActionType,
        targetId?: string,
        isDouble?: boolean,
        coupTargetCard?: CardType,
    ): { success: boolean; error?: string; immediate?: boolean; needsCardLoss?: string } {
        const currentPlayer = this.getCurrentPlayer();
        if (this.phase !== GamePhase.PLAYING || this.pendingAction || this.playersWhoMustLoseCard.size > 0) {
            return { success: false, error: "Wait for the last move to finish." };
        }
        if (!currentPlayer || currentPlayer.id !== playerId) {
            return { success: false, error: "It's not your turn." };
        }
        if (targetId === playerId) return { success: false, error: "Pick another player." };
        const player = this.getPlayerById(playerId);
        if (!player || !player.isAlive) {
            return { success: false, error: "You're out of this game." };
        }

        // Coin checks differ by ruleset
        if (this.ruleset === Ruleset.WAUKEGAN) {
            // Waukegan: income/FA blocked at 10+, no forced coup, max 12
            if (player.coins >= 10 && (actionType === ActionType.INCOME || actionType === ActionType.FOREIGN_AID)) {
                return { success: false, error: "You can't take coins with 10 or more." };
            }
        } else {
            // Standard: must coup at 10+
            if (player.coins >= 10 && actionType !== ActionType.COUP) {
                return { success: false, error: "With 10 or more coins, you must Coup." };
            }
        }

        // Income: no challenge/block, resolve immediately
        if (actionType === ActionType.INCOME) {
            const toAdd = this.ruleset === Ruleset.WAUKEGAN ? Math.min(1, 12 - player.coins) : 1;
            if (toAdd > 0) player.addCoins(toAdd);
            this.actionHistory.push({
                id: crypto.randomUUID(),
                type: ActionType.INCOME,
                playerId,
                timestamp: new Date(),
            });
            this.nextTurn();
            this.updateActivity();
            return { success: true, immediate: true };
        }

        // Coup: no challenge/block, resolve immediately
        if (actionType === ActionType.COUP) {
            if (!player.canAfford(7)) return { success: false, error: "You need 7 coins to Coup." };
            if (!targetId) return { success: false, error: "Coup requires a target" };
            const target = this.getPlayerById(targetId);
            if (!target || !target.isAlive) return { success: false, error: "That player is already out." };
            player.removeCoins(7);

            // Waukegan: targeted coup — specify which card to remove
            if (this.ruleset === Ruleset.WAUKEGAN && coupTargetCard) {
                const [named] = target.getCardsOfType(coupTargetCard);
                this.log({ type: ActionType.COUP, playerId, targetId, coupTargetCard, hit: !!named });
                if (named) this.revealCards(target, [named]);
                // Miss: coins spent, nothing happens to target
                if (this.isGameOver()) {
                    this.endGame();
                } else {
                    this.nextTurn();
                }
                this.updateActivity();
                return { success: true, immediate: true };
            }

            // Standard coup
            this.actionHistory.push({
                id: crypto.randomUUID(),
                type: ActionType.COUP,
                playerId,
                targetId,
                timestamp: new Date(),
            });
            this.playersWhoMustLoseCard.add(targetId);
            this.pendingResolution = "next_turn";
            this.updateActivity();
            return { success: true, immediate: true, needsCardLoss: targetId };
        }

        // Assassinate: deduct coins now (coins stay spent even if blocked)
        if (actionType === ActionType.ASSASSINATE) {
            if (!player.canAfford(3)) return { success: false, error: "You need 3 coins to Assassinate." };
            if (!targetId) return { success: false, error: "Assassination requires a target" };
            const target = this.getPlayerById(targetId);
            if (!target || !target.isAlive) return { success: false, error: "That player is already out." };
            player.removeCoins(3);
        }

        if (actionType === ActionType.STEAL) {
            if (!targetId) return { success: false, error: "Steal requires a target" };
            const target = this.getPlayerById(targetId);
            if (!target || !target.isAlive) return { success: false, error: "That player is already out." };
        }

        const useDouble = isDouble && this.ruleset === Ruleset.WAUKEGAN;

        const gameAction: GameAction = {
            id: crypto.randomUUID(),
            type: actionType,
            playerId,
            targetId,
            cardClaimed: this.getCardForAction(actionType),
            isDouble: useDouble || undefined,
            timestamp: new Date(),
        };

        const alivePlayers = this.getAlivePlayers().filter((p) => p.id !== playerId);
        const challengeableActions = [ActionType.TAX, ActionType.ASSASSINATE, ActionType.STEAL, ActionType.EXCHANGE];
        const blockableActions = [ActionType.FOREIGN_AID, ActionType.ASSASSINATE, ActionType.STEAL];
        const canChallenge = challengeableActions.includes(actionType);
        let canBlock = blockableActions.includes(actionType);

        const challengeableBy = canChallenge ? alivePlayers.map((p) => p.id) : [];
        let blockableBy: string[] = [];
        if (canBlock) {
            if (actionType === ActionType.FOREIGN_AID) {
                blockableBy = alivePlayers.map((p) => p.id);
            } else if (targetId) {
                blockableBy = [targetId];
            }
            // Waukegan: Double Captain cannot be blocked
            if (useDouble && actionType === ActionType.STEAL) {
                blockableBy = [];
                canBlock = false;
            }
        }

        this.pendingAction = {
            action: gameAction,
            challengeableBy,
            blockableBy,
            responses: {},
            canBlock,
            canChallenge,
        };
        this.phase = GamePhase.CHALLENGE_PHASE;
        this.actionHistory.push(gameAction);
        this.updateActivity();
        return { success: true, immediate: false };
    }

    public respondToAction(
        responderId: string,
        response: ResponseType,
        cardClaimed?: CardType,
        isDouble?: boolean,
        redirectTargetId?: string,
    ): {
        success: boolean;
        error?: string;
        event: "challenge_resolved" | "block_declared" | "action_resolved" | "waiting";
        challengerWon?: boolean;
        loserId?: string;
        needsCardLoss?: string[];
    } {
        if (!this.pendingAction || this.phase !== GamePhase.CHALLENGE_PHASE) {
            return { success: false, error: "That claim is already settled.", event: "waiting" };
        }
        if (this.playersWhoMustLoseCard.size > 0) {
            return { success: false, error: "That claim is already settled.", event: "waiting" };
        }
        if (!this.getPlayerById(responderId)?.isAlive) {
            return { success: false, error: "You're out of this game.", event: "waiting" };
        }
        const pa = this.pendingAction;
        const actorId = pa.action.playerId;

        if (responderId === actorId) {
            return { success: false, error: "Cannot respond to your own action", event: "waiting" };
        }
        if (pa.responses[responderId] !== undefined) {
            return { success: false, error: "You already answered.", event: "waiting" };
        }

        if (response === ResponseType.CHALLENGE) {
            if (!pa.canChallenge || !pa.challengeableBy.includes(responderId)) {
                return { success: false, error: "Cannot challenge this action", event: "waiting" };
            }
            const claimedCard = pa.action.cardClaimed!;
            const actor = this.getPlayerById(actorId)!;
            const actionIsDouble = pa.action.isDouble && this.ruleset === Ruleset.WAUKEGAN;

            // Double claims require 2 cards to prove
            const actorHasCard = actionIsDouble
                ? actor.getCardsOfType(claimedCard).length >= 2
                : actor.hasCard(claimedCard);
            pa.responses[responderId] = ResponseType.CHALLENGE;

            if (actorHasCard) {
                // Challenge failed: actor proves card(s), challenger loses influence
                if (actionIsDouble) {
                    const cards = actor.getCardsOfType(claimedCard);
                    this.swapProvenCards(actor, cards.slice(0, 2));
                } else {
                    const cardInstances = actor.getCardsOfType(claimedCard);
                    this.swapProvenCards(actor, cardInstances.slice(0, 1));
                }
                this.actionHistory.push({
                    id: crypto.randomUUID(),
                    type: ActionType.CHALLENGE_FAIL,
                    playerId: responderId,
                    targetId: actorId,
                    cardClaimed: claimedCard,
                    isDouble: actionIsDouble || undefined,
                    timestamp: new Date(),
                });
                this.playersWhoMustLoseCard.add(responderId);
                this.pendingResolution = "action_success";
                return {
                    success: true,
                    event: "challenge_resolved",
                    challengerWon: false,
                    loserId: responderId,
                    needsCardLoss: [responderId],
                };
            } else {
                // Challenge succeeded: actor was bluffing, action fails, coins refunded
                this.actionHistory.push({
                    id: crypto.randomUUID(),
                    type: ActionType.CHALLENGE_SUCCESS,
                    playerId: responderId,
                    targetId: actorId,
                    cardClaimed: claimedCard,
                    isDouble: actionIsDouble || undefined,
                    timestamp: new Date(),
                });
                this.playersWhoMustLoseCard.add(actorId);
                const cost = this.getActionCost(pa.action.type);
                if (cost > 0) actor.addCoins(cost);
                this.pendingResolution = "action_fail";
                return {
                    success: true,
                    event: "challenge_resolved",
                    challengerWon: true,
                    loserId: actorId,
                    needsCardLoss: [actorId],
                };
            }
        }

        if (response === ResponseType.BLOCK) {
            if (!pa.canBlock || !pa.blockableBy.includes(responderId)) {
                return { success: false, error: "Cannot block this action", event: "waiting" };
            }
            if (!cardClaimed) {
                return { success: false, error: "Must specify card when blocking", event: "waiting" };
            }
            const validBlockCards = this.getBlockableCards(pa.action.type);
            if (!validBlockCards.includes(cardClaimed)) {
                return { success: false, error: "Invalid card for blocking this action", event: "waiting" };
            }
            // Waukegan: Double Assassin can only be blocked by Double Contessa
            const blockIsDouble = isDouble && this.ruleset === Ruleset.WAUKEGAN;
            if (this.ruleset === Ruleset.WAUKEGAN && pa.action.isDouble && pa.action.type === ActionType.ASSASSINATE) {
                if (cardClaimed !== CardType.CONTESSA || !blockIsDouble) {
                    return {
                        success: false,
                        error: "Double Assassin can only be blocked by Double Contessa",
                        event: "waiting",
                    };
                }
            }
            // Redirecting has to name someone else who is still in, and never the assassin.
            if (redirectTargetId) {
                const redirectTarget = this.getPlayerById(redirectTargetId);
                if (!redirectTarget?.isAlive || redirectTargetId === responderId || redirectTargetId === actorId) {
                    return { success: false, error: "Pick another player to redirect to.", event: "waiting" };
                }
            }
            pa.block = {
                blockerId: responderId,
                cardClaimed,
                isDouble: blockIsDouble || undefined,
                redirectTargetId: blockIsDouble && redirectTargetId ? redirectTargetId : undefined,
                responses: {},
            };
            pa.responses[responderId] = ResponseType.BLOCK;
            this.phase = GamePhase.BLOCK_PHASE;
            this.actionHistory.push({
                id: crypto.randomUUID(),
                type: ActionType.BLOCK_DECLARED,
                playerId: responderId,
                targetId: actorId,
                cardClaimed,
                isDouble: blockIsDouble || undefined,
                redirectTargetId: pa.block.redirectTargetId,
                timestamp: new Date(),
            });
            return { success: true, event: "block_declared" };
        }

        if (response === ResponseType.ALLOW) {
            pa.responses[responderId] = ResponseType.ALLOW;
            if (this.allResponded(pa.responses, actorId)) {
                this.pendingResolution = "action_success";
                return { success: true, event: "action_resolved" };
            }
            return { success: true, event: "waiting" };
        }

        return { success: false, error: "Invalid response", event: "waiting" };
    }

    public respondToBlock(
        responderId: string,
        response: ResponseType,
    ): {
        success: boolean;
        error?: string;
        event: "challenge_resolved" | "block_stands" | "waiting";
        challengerWon?: boolean;
        loserId?: string;
        needsCardLoss?: string[];
    } {
        if (!this.pendingAction?.block || this.phase !== GamePhase.BLOCK_PHASE) {
            return { success: false, error: "That block is already settled.", event: "waiting" };
        }
        if (this.playersWhoMustLoseCard.size > 0) {
            return { success: false, error: "That block is already settled.", event: "waiting" };
        }
        if (!this.getPlayerById(responderId)?.isAlive) {
            return { success: false, error: "You're out of this game.", event: "waiting" };
        }
        const block = this.pendingAction.block;

        if (responderId === block.blockerId) {
            return { success: false, error: "Cannot respond to your own block", event: "waiting" };
        }
        if (block.responses[responderId] !== undefined) {
            return { success: false, error: "You already answered.", event: "waiting" };
        }

        if (response === ResponseType.CHALLENGE) {
            const blocker = this.getPlayerById(block.blockerId)!;
            const blockIsDouble = block.isDouble && this.ruleset === Ruleset.WAUKEGAN;

            // Double block claims require 2 cards to prove
            const blockerHasCard = blockIsDouble
                ? blocker.getCardsOfType(block.cardClaimed).length >= 2
                : blocker.hasCard(block.cardClaimed);
            block.responses[responderId] = ResponseType.CHALLENGE;

            if (blockerHasCard) {
                // Block challenge failed: blocker proves card(s), challenger loses, block stands
                if (blockIsDouble) {
                    const cards = blocker.getCardsOfType(block.cardClaimed);
                    this.swapProvenCards(blocker, cards.slice(0, 2));
                    this.resolveStandingBlock();
                } else {
                    const cardInstances = blocker.getCardsOfType(block.cardClaimed);
                    this.swapProvenCards(blocker, cardInstances.slice(0, 1));
                    this.pendingResolution = "action_fail";
                }
                this.actionHistory.push({
                    id: crypto.randomUUID(),
                    type: ActionType.BLOCK_CHALLENGE_FAIL,
                    playerId: responderId,
                    targetId: block.blockerId,
                    cardClaimed: block.cardClaimed,
                    isDouble: blockIsDouble || undefined,
                    timestamp: new Date(),
                });
                this.playersWhoMustLoseCard.add(responderId);
                return {
                    success: true,
                    event: "challenge_resolved",
                    challengerWon: false,
                    loserId: responderId,
                    needsCardLoss: [responderId],
                };
            } else {
                // Block challenge succeeded: blocker was bluffing
                this.actionHistory.push({
                    id: crypto.randomUUID(),
                    type: ActionType.BLOCK_CHALLENGE_SUCCESS,
                    playerId: responderId,
                    targetId: block.blockerId,
                    cardClaimed: block.cardClaimed,
                    isDouble: blockIsDouble || undefined,
                    timestamp: new Date(),
                });
                // Dylan's Gambit: Waukegan + assassination + blocker bluffed = lose ALL cards
                if (this.ruleset === Ruleset.WAUKEGAN && this.pendingAction!.action.type === ActionType.ASSASSINATE) {
                    this.revealCards(blocker, blocker.cards);
                    this.pendingResolution = "action_success";
                    return {
                        success: true,
                        event: "challenge_resolved",
                        challengerWon: true,
                        loserId: block.blockerId,
                        needsCardLoss: [], // Already eliminated, no card selection
                    };
                }
                // Standard: blocker loses 1 card, action proceeds
                this.playersWhoMustLoseCard.add(block.blockerId);
                this.pendingResolution = "action_success";
                return {
                    success: true,
                    event: "challenge_resolved",
                    challengerWon: true,
                    loserId: block.blockerId,
                    needsCardLoss: [block.blockerId],
                };
            }
        }

        if (response === ResponseType.ALLOW) {
            block.responses[responderId] = ResponseType.ALLOW;
            if (this.allResponded(block.responses, block.blockerId)) {
                this.resolveStandingBlock();
                return { success: true, event: "block_stands" };
            }
            return { success: true, event: "waiting" };
        }

        return { success: false, error: "Invalid response", event: "waiting" };
    }

    /** An answer to a claim, plus what follows once everyone has allowed it. */
    public answerClaim(...answer: Parameters<Game["respondToAction"]>): ReturnType<Game["respondToAction"]> {
        const result = this.respondToAction(...answer);
        if (result.success && result.event === "action_resolved") this.finalizePendingResolution();
        return result;
    }

    /** An answer to a block, plus what follows if that settles it. */
    public answerBlock(...answer: Parameters<Game["respondToBlock"]>): ReturnType<Game["respondToBlock"]> {
        const result = this.respondToBlock(...answer);
        if (!result.success) return result;
        // With no card left to choose (Dylan's Gambit knocks them out at once), there's nothing to wait for.
        const nothingOwed = result.event === "challenge_resolved" && !result.needsCardLoss?.length;
        if (result.event === "block_stands" || nothingOwed) this.finalizePendingResolution();
        return result;
    }

    public loseCard(
        playerId: string,
        cardId: string,
        timedOut?: boolean,
    ): { success: boolean; error?: string; eliminated: boolean; gameOver: boolean; pendingCardLoss: boolean } {
        if (!this.playersWhoMustLoseCard.has(playerId)) {
            return {
                success: false,
                error: "You don't have a card to give up right now.",
                eliminated: false,
                gameOver: false,
                pendingCardLoss: false,
            };
        }
        const player = this.getPlayerById(playerId);
        if (!player) {
            return {
                success: false,
                error: "Player not found",
                eliminated: false,
                gameOver: false,
                pendingCardLoss: false,
            };
        }
        const card = player.cards.find((c) => c.id === cardId);
        if (!card) {
            return {
                success: false,
                error: "Pick one of your own cards.",
                eliminated: false,
                gameOver: false,
                pendingCardLoss: false,
            };
        }
        this.playersWhoMustLoseCard.delete(playerId);
        this.revealCards(player, [card], timedOut);
        const eliminated = !player.isAlive;

        if (this.isGameOver()) {
            this.endGame();
            return { success: true, eliminated, gameOver: true, pendingCardLoss: false };
        }

        const pendingCardLoss = this.playersWhoMustLoseCard.size > 0;
        if (!pendingCardLoss) {
            this.finalizePendingResolution();
        }
        return { success: true, eliminated, gameOver: false, pendingCardLoss };
    }

    public finalizePendingResolution(): void {
        if (this.pendingResolution === "action_success" && this.pendingAction) {
            this.executeAction(this.pendingAction.action);
        } else {
            this.pendingAction = null;
            this.phase = GamePhase.PLAYING;
            this.nextTurn();
        }
        this.pendingResolution = "next_turn";
    }

    private executeAction(action: GameAction): void {
        const player = this.getPlayerById(action.playerId);
        if (!player) return;

        const isDouble = action.isDouble && this.ruleset === Ruleset.WAUKEGAN;

        switch (action.type) {
            case ActionType.FOREIGN_AID: {
                const toAdd = this.ruleset === Ruleset.WAUKEGAN ? Math.min(2, 12 - player.coins) : 2;
                if (toAdd > 0) player.addCoins(toAdd);
                break;
            }

            case ActionType.TAX: {
                const base = isDouble ? 5 : 3;
                const toAdd = this.ruleset === Ruleset.WAUKEGAN ? Math.min(base, 12 - player.coins) : base;
                if (toAdd > 0) player.addCoins(toAdd);
                break;
            }

            case ActionType.STEAL: {
                const target = action.targetId ? this.getPlayerById(action.targetId) : null;
                if (target && target.isAlive) {
                    const stealAmount = isDouble ? 3 : 2;
                    const room = this.ruleset === Ruleset.WAUKEGAN ? Math.max(0, 12 - player.coins) : stealAmount;
                    const stolen = Math.min(stealAmount, target.coins, room);
                    target.removeCoins(stolen);
                    player.addCoins(stolen);
                }
                break;
            }

            case ActionType.ASSASSINATE: {
                const target = action.targetId ? this.getPlayerById(action.targetId) : null;
                if (target && target.isAlive) {
                    this.pendingAction = null;
                    this.pendingResolution = "next_turn";
                    this.phase = GamePhase.PLAYING;
                    this.playersWhoMustLoseCard.add(target.id);
                    return; // nextTurn happens after target chooses card
                }
                break;
            }

            case ActionType.EXCHANGE: {
                const drawCount = isDouble ? 3 : 2;
                const drawn: Card[] = [];
                this.refillDeck(drawCount, player.id);
                for (let i = 0; i < drawCount; i++) {
                    if (this.deck.length === 0) break;
                    drawn.push(this.deck.pop()!);
                }
                if (this.pendingAction) {
                    this.pendingAction.exchangeOptions = [...player.cards, ...drawn];
                    this.phase = GamePhase.PLAYING;
                    return; // Wait for player to choose which cards to keep
                }
                break;
            }
        }

        this.pendingAction = null;
        this.phase = GamePhase.PLAYING;
        if (this.isGameOver()) {
            this.endGame();
        } else {
            this.nextTurn();
        }
    }

    public performExchange(playerId: string, keepCardIds: string[]): { success: boolean; error?: string } {
        if (!this.pendingAction?.exchangeOptions || this.pendingAction.action.playerId !== playerId) {
            return { success: false, error: "No pending exchange for this player" };
        }
        const player = this.getPlayerById(playerId);
        if (!player) return { success: false, error: "Player not found" };

        const keepCount = player.cards.length;
        if (keepCardIds.length !== keepCount) {
            return { success: false, error: `Must keep exactly ${keepCount} card(s)` };
        }

        const allOptions = this.pendingAction.exchangeOptions;
        const keptCards = allOptions.filter((c) => keepCardIds.includes(c.id));
        if (keptCards.length !== keepCount) {
            return { success: false, error: "Invalid card selection" };
        }
        const returnCards = allOptions.filter((c) => !keepCardIds.includes(c.id));

        player.cards = keptCards;
        this.discardPile.push(...returnCards);
        this.pendingAction = null;
        this.phase = GamePhase.PLAYING;
        if (!this.isGameOver()) this.nextTurn();
        this.updateActivity();
        return { success: true };
    }
}
