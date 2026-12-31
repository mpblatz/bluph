export enum CardType {
    DUKE = "duke",
    ASSASSIN = "assassin",
    CAPTAIN = "captain",
    AMBASSADOR = "ambassador",
    CONTESSA = "contessa",
}

export enum ActionType {
    INCOME = "income",
    FOREIGN_AID = "foreign_aid",
    COUP = "coup",
    TAX = "tax",
    ASSASSINATE = "assassinate",
    STEAL = "steal",
    EXCHANGE = "exchange",
    BLOCK = "block",
    CHALLENGE_SUCCESS = "challenge_success",
    CHALLENGE_FAIL = "challenge_fail",
    BLOCK_DECLARED = "block_declared",
    BLOCK_CHALLENGE_SUCCESS = "block_challenge_success",
    BLOCK_CHALLENGE_FAIL = "block_challenge_fail",
    CARD_LOST = "card_lost",
    PLAYER_ELIMINATED = "player_eliminated",
    TURN_SKIPPED = "turn_skipped",
    PLAYER_LEFT = "player_left",
    DECK_RESHUFFLED = "deck_reshuffled",
}

export enum GamePhase {
    WAITING = "waiting",
    PLAYING = "playing",
    CHALLENGE_PHASE = "challenge_phase",
    BLOCK_PHASE = "block_phase",
    ENDED = "ended",
}

export enum ResponseType {
    CHALLENGE = "challenge",
    BLOCK = "block",
    ALLOW = "allow",
}

export enum Ruleset {
    STANDARD = "standard",
    WAUKEGAN = "waukegan",
}

export interface Card {
    type: CardType;
    id: string;
}

export interface GameAction {
    id: string;
    type: ActionType;
    playerId: string;
    targetId?: string;
    cardClaimed?: CardType;
    isDouble?: boolean;
    coupTargetCard?: CardType;
    /** Targeted Coup: whether the target held the named card. */
    hit?: boolean;
    /** Double Contessa: who the assassination was sent on to. */
    redirectTargetId?: string;
    /** The clock ran out and the server chose for the player. */
    timedOut?: boolean;
    challengerId?: string;
    cardRevealed?: string;
    timestamp: Date;
}

export interface PendingBlock {
    blockerId: string;
    cardClaimed: CardType;
    isDouble?: boolean;
    redirectTargetId?: string;
    responses: { [playerId: string]: ResponseType };
}

export interface PendingAction {
    action: GameAction;
    challengeableBy: string[];
    blockableBy: string[];
    responses: { [playerId: string]: ResponseType };
    canBlock: boolean;
    canChallenge: boolean;
    block?: PendingBlock;
    /** Only sent to the player who is exchanging. */
    exchangeOptions?: Card[];
    exchangeCount?: number;
}

export interface ChallengeResult {
    successful: boolean;
    challengerId: string;
    targetId: string;
    cardClaimed: CardType;
    cardRevealed?: Card;
}

export interface BlockAction {
    id: string;
    playerId: string;
    actionToBlock: string;
    cardClaimed: CardType;
    originalActionId: string;
}

export interface PlayerState {
    id: string;
    name: string;
    /** Played by the computer. */
    isBot: boolean;
    /** Which face they picked, from 0. No two players in a game share one. */
    face: number;
    cards: Card[];
    coins: number;
    isAlive: boolean;
    isConnected: boolean;
    isReady: boolean;
    hasLeft: boolean;
    /** Cards this player has lost, face up for everyone. */
    revealedCards: Card[];
    /** Proves who you are when rejoining. Only ever sent to the player themself. */
    token?: string;
}

export type PublicPlayerState = Omit<PlayerState, "cards" | "token"> & { cardCount: number };

export type GamePlayerView = PlayerState | PublicPlayerState;

export interface GameTimer {
    kind: "turn" | "respond" | "exchange" | "lose";
    /** Time left when this was sent, so clients never depend on matching clocks. */
    remainingMs: number;
}

/** What one player is allowed to see. Other hands and the deck are counts only. */
export interface GameState {
    code: string;
    players: GamePlayerView[];
    deckCount: number;
    discardCount: number;
    currentPlayerIndex: number;
    currentPlayer: PublicPlayerState | undefined;
    phase: GamePhase;
    pendingAction: PendingAction | null;
    actionHistory: GameAction[];
    createdAt: Date;
    maxPlayers: number;
    winner: PublicPlayerState | undefined;
    hostPlayerId: string;
    playersWhoMustLoseCard: string[];
    ruleset: Ruleset;
    turnNumber: number;
    timer: GameTimer | null;
}
