import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import {
    ActionType,
    CardType,
    GamePhase,
    ResponseType,
    Ruleset,
    type GameState,
    type PlayerState,
} from "../../../server/shared/types";
import { capitalize, claimed, coinText, describe, effectOf, type NameOf } from "../lib/describe";
import { NO_PICK, type PickState } from "../lib/pick";
import { ROLE_STYLES } from "../lib/roles";
import TimerPill from "./TimerPill";

const ACTION_NAMES: Partial<Record<ActionType, string>> = {
    [ActionType.COUP]: "Coup",
    [ActionType.STEAL]: "Steal",
    [ActionType.ASSASSINATE]: "Assassinate",
};

interface ActionPanelProps {
    game: GameState;
    me: PlayerState | undefined;
    nameOf: NameOf;
    pick: PickState;
    setPick: (pick: PickState) => void;
    targets: GameState["players"];
    onTarget: (playerId: string) => void;
    send: (event: string, data: object) => void;
    /** Changes whenever the decision in front of the player does. */
    viewKey: string;
    /** The last thing that happened, as a sentence. */
    news: string;
    error: string;
    offline: boolean;
}

interface ChoiceProps {
    label: string;
    detail?: string;
    onClick: () => void;
    /** Paints the button in the role being claimed. */
    role?: CardType;
    primary?: boolean;
    disabled?: boolean;
    /** Also triggers this button from anywhere on the page. */
    shortcut?: string;
    pressed?: boolean;
}

function Choice({ label, detail, onClick, role, primary, disabled, shortcut, pressed }: ChoiceProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-pressed={pressed}
            aria-keyshortcuts={shortcut}
            data-key={shortcut?.toLowerCase()}
            className={`relative min-w-0 min-h-13 px-1.5 py-1.5 rounded-xl border-2 flex flex-col items-center justify-center leading-tight transition-opacity hover:opacity-85 ${
                disabled
                    ? "bg-(--divider) border-transparent text-(--text-muted)"
                    : role
                      ? ROLE_STYLES[role].card
                      : primary
                        ? "bg-(--text) border-(--text) text-(--card-bg)"
                        : "bg-(--card-bg) border-(--text)/30"
            }`}
        >
            <span className="flex items-center gap-1.5 text-[13px] sm:text-sm">
                {pressed && <Check size={15} aria-hidden="true" className="shrink-0" />}
                {label}
                {shortcut && (
                    <kbd
                        aria-hidden="true"
                        className="hidden md:pointer-fine:inline-block text-xs leading-none px-1 py-0.5 rounded border border-current/50"
                    >
                        {shortcut}
                    </kbd>
                )}
            </span>
            {detail && <span className="text-xs text-center">{detail}</span>}
        </button>
    );
}

const ROLES = Object.values(CardType);

/** The current decision, popped up in the middle of the table. With nothing to decide, a short status note. */
export default function ActionPanel(props: ActionPanelProps) {
    const { game, me, nameOf, pick, setPick, targets, onTarget, send, viewKey, news, error, offline } = props;
    const barRef = useRef<HTMLElement>(null);
    const promptRef = useRef<HTMLParagraphElement>(null);
    const hadFocus = useRef(false);

    const { phase, pendingAction: pending } = game;
    const myId = me?.id ?? "";
    const isWaukegan = game.ruleset === Ruleset.WAUKEGAN;
    const isHost = myId === game.hostPlayerId;
    const step = `${viewKey}|${pick.action}|${pick.coupTargetId}|${pick.redirecting}`;

    // Shortcuts press the visible button, so they can never do something the bar isn't offering.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            if ((e.target as HTMLElement).closest?.("input, textarea, dialog")) return;
            if (document.querySelector("dialog[open]")) return;
            const key = e.key === "Escape" ? "esc" : CSS.escape(e.key.toLowerCase());
            const button = barRef.current?.querySelector<HTMLButtonElement>(`[data-key="${key}"]:not(:disabled)`);
            // While a lost card is being revealed, the panel is out of sight: don't press what can't be seen.
            if (!button?.checkVisibility({ visibilityProperty: true })) return;
            e.preventDefault();
            button.click();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    // When a pressed button disappears, keep keyboard users in the bar instead of at the top of the page.
    useEffect(() => {
        const track = () => (hadFocus.current = !!barRef.current?.contains(document.activeElement));
        document.addEventListener("focusin", track);
        return () => document.removeEventListener("focusin", track);
    }, []);
    useEffect(() => {
        if (hadFocus.current && document.activeElement === document.body) promptRef.current?.focus();
    }, [step]);

    const { prompt, note, noteTone = "var(--error)", choices, fallback, extra } = content();

    function content(): {
        prompt: ReactNode;
        note?: ReactNode;
        noteTone?: string;
        choices?: ReactNode;
        /** What happens to this player if they let the clock run out. */
        fallback?: string;
        extra?: ReactNode;
    } {
        const last = game.actionHistory[game.actionHistory.length - 1];
        const outcome = last ? describe(last, nameOf) : "";
        const cancel = (
            <Choice label="Back" shortcut="Esc" onClick={() => setPick({ ...NO_PICK, double: pick.double })} />
        );

        if (phase === GamePhase.ENDED) {
            const host = game.players.find((p) => p.id === game.hostPlayerId);
            const canReset = isHost || !host?.isConnected;
            return {
                prompt: canReset ? "Ready for another?" : `Waiting for ${host?.name} to start a new game.`,
                choices: canReset && (
                    <Choice label="New Game" primary onClick={() => send("reset-game", { gameCode: game.code })} />
                ),
            };
        }

        if (phase === GamePhase.WAITING) {
            if (!isHost) {
                const ready = !!me?.isReady;
                return {
                    prompt: ready
                        ? `Waiting for ${nameOf(game.hostPlayerId)} to start the next game.`
                        : "Ready for the next game?",
                    choices: (
                        <Choice
                            label={ready ? "Ready" : "Ready Up"}
                            primary
                            pressed={ready}
                            onClick={() => send("ready-up", { ready: !ready })}
                        />
                    ),
                };
            }
            const guests = game.players.filter((p) => p.id !== game.hostPlayerId && p.isConnected);
            const notReady = guests.filter((p) => !p.isReady).map((p) => p.name);
            return {
                prompt:
                    guests.length === 0
                        ? "You need at least one more player. A friend or an AI will do."
                        : notReady.length > 0
                          ? `Waiting for ${new Intl.ListFormat("en").format(notReady)} to ready up.`
                          : "Everyone's ready.",
                choices: (
                    <>
                        <Choice
                            label="Start Game"
                            primary
                            disabled={guests.length === 0 || notReady.length > 0}
                            onClick={() => send("start-game", { gameCode: game.code })}
                        />
                        {game.players.length < game.maxPlayers && (
                            <Choice label="Add an AI" onClick={() => send("add-bot", {})} />
                        )}
                    </>
                ),
            };
        }

        const owing = game.playersWhoMustLoseCard;
        if (me && owing.includes(myId)) {
            return {
                prompt: `${outcome} Choose a card to give up.`,
                note: me.cards.length > 1 ? "You'll still have one left." : "It's your last card.",
                noteTone: me.cards.length > 1 ? "var(--text-muted)" : undefined,
                fallback: "then one is picked for you",
                choices: me.cards.map((card, i) => (
                    <Choice
                        key={card.id}
                        role={card.type}
                        label={capitalize(card.type)}
                        detail="Give up"
                        shortcut={`${i + 1}`}
                        onClick={() => send("choose-card-to-lose", { cardId: card.id })}
                    />
                )),
            };
        }
        if (owing.length > 0) {
            return { prompt: `${outcome} Waiting for ${owing.map(nameOf).join(" and ")} to give up a card.` };
        }

        if (pending?.exchangeCount != null) {
            if (!pending.exchangeOptions || !me) {
                return { prompt: `${capitalize(nameOf(pending.action.playerId))} is choosing which cards to keep.` };
            }
            const keepCount = me.cards.length;
            const toggle = (id: string) => {
                if (pick.keep.includes(id)) setPick({ ...pick, keep: pick.keep.filter((k) => k !== id) });
                else setPick({ ...pick, keep: [...pick.keep, id].slice(-keepCount) });
            };
            return {
                prompt: `Choose ${keepCount} ${keepCount === 1 ? "card" : "cards"} to keep.`,
                fallback: "then you keep what you had",
                choices: (
                    <>
                        {pending.exchangeOptions.map((card, i) => (
                            <Choice
                                key={card.id}
                                role={card.type}
                                label={capitalize(card.type)}
                                detail={pick.keep.includes(card.id) ? "Keeping" : i < keepCount ? "Yours" : "New"}
                                pressed={pick.keep.includes(card.id)}
                                shortcut={`${i + 1}`}
                                onClick={() => toggle(card.id)}
                            />
                        ))}
                        <Choice
                            label="Confirm"
                            detail={`${pick.keep.length} of ${keepCount}`}
                            primary
                            disabled={pick.keep.length !== keepCount}
                            onClick={() => send("choose-exchange-cards", { keepCardIds: pick.keep })}
                        />
                    </>
                ),
            };
        }

        if (pending && phase === GamePhase.BLOCK_PHASE && pending.block) {
            const { block, action } = pending;
            const mine = block.blockerId === myId;
            const blocker = capitalize(nameOf(block.blockerId));
            const what = block.redirectTargetId
                ? `send the assassination to ${nameOf(block.redirectTargetId)}`
                : `block ${nameOf(action.playerId)}`;
            const claim = `${blocker} ${mine ? "say you" : "says they"} have ${claimed(block.cardClaimed, block.isDouble)}, to ${what}.`;
            if (mine || !me?.isAlive || block.responses[myId] !== undefined) {
                return { prompt: `${claim} Waiting for everyone to answer.` };
            }
            return {
                prompt: `${claim} Believe them?`,
                fallback: "then the block stands",
                choices: (
                    <>
                        <Choice
                            label="Challenge"
                            detail="Call their bluff"
                            primary
                            shortcut="C"
                            onClick={() => send("respond-to-block", { response: ResponseType.CHALLENGE })}
                        />
                        <Choice
                            label="Allow"
                            detail="Let them block"
                            shortcut="A"
                            onClick={() => send("respond-to-block", { response: ResponseType.ALLOW })}
                        />
                    </>
                ),
            };
        }

        if (pending && phase === GamePhase.CHALLENGE_PHASE) {
            const { action } = pending;
            const mine = action.playerId === myId;
            const actor = capitalize(nameOf(action.playerId));
            const claim = action.cardClaimed
                ? `${actor} ${mine ? "say you" : "says they"} have ${claimed(action.cardClaimed, action.isDouble)}, to ${effectOf(action, nameOf)}.`
                : `${actor} ${mine ? "want" : "wants"} Foreign Aid, to ${effectOf(action, nameOf)}.`;
            if (mine || !me?.isAlive || pending.responses[myId] !== undefined) {
                return { prompt: `${claim} Waiting for everyone to answer.` };
            }
            const canChallenge = pending.challengeableBy.includes(myId);
            const canBlock = pending.blockableBy.includes(myId);
            const block = (cardClaimed: CardType, isDouble?: boolean, redirectTargetId?: string) =>
                send("respond-to-action", { response: ResponseType.BLOCK, cardClaimed, isDouble, redirectTargetId });

            const redirectTargets = game.players.filter((p) => p.isAlive && p.id !== myId && p.id !== action.playerId);
            if (pick.redirecting && canBlock) {
                return {
                    prompt: "Claim two Contessas and send the assassination to someone else. Who?",
                    choices: (
                        <>
                            {redirectTargets.map((p, i) => (
                                <Choice
                                    key={p.id}
                                    label={p.name}
                                    detail={coinText(p.coins)}
                                    shortcut={`${i + 1}`}
                                    onClick={() => block(CardType.CONTESSA, true, p.id)}
                                />
                            ))}
                            {cancel}
                        </>
                    ),
                };
            }

            const blockers =
                action.type === ActionType.FOREIGN_AID
                    ? [CardType.DUKE]
                    : action.type === ActionType.STEAL
                      ? [CardType.CAPTAIN, CardType.AMBASSADOR]
                      : [CardType.CONTESSA];
            const isAssassination = action.type === ActionType.ASSASSINATE;
            // A Double Assassin can't be stopped by a single Contessa.
            const singleBlockWorks = !(isAssassination && action.isDouble);
            return {
                prompt: `${claim}${canChallenge ? " Believe them?" : ""}`,
                note:
                    isWaukegan && isAssassination && canBlock
                        ? "House rule: get caught bluffing a Contessa and you lose all your cards."
                        : undefined,
                fallback: "then it's allowed",
                choices: (
                    <>
                        {canChallenge && (
                            <Choice
                                label="Challenge"
                                detail="Call their bluff"
                                primary
                                shortcut="C"
                                onClick={() => send("respond-to-action", { response: ResponseType.CHALLENGE })}
                            />
                        )}
                        {canBlock &&
                            singleBlockWorks &&
                            blockers.map((card, i) => (
                                <Choice
                                    key={card}
                                    role={card}
                                    label="Block"
                                    detail={`Claim ${capitalize(card)}`}
                                    shortcut={i === 0 ? "B" : "N"}
                                    onClick={() => block(card)}
                                />
                            ))}
                        {canBlock && isAssassination && isWaukegan && redirectTargets.length > 0 && (
                            <Choice
                                role={CardType.CONTESSA}
                                label="Redirect"
                                detail="Claim 2 Contessas"
                                shortcut={singleBlockWorks ? "R" : "B"}
                                onClick={() => setPick({ ...pick, redirecting: true })}
                            />
                        )}
                        {canBlock && !singleBlockWorks && redirectTargets.length === 0 && (
                            <Choice
                                role={CardType.CONTESSA}
                                label="Block"
                                detail="Claim 2 Contessas"
                                shortcut="B"
                                onClick={() => block(CardType.CONTESSA, true)}
                            />
                        )}
                        <Choice
                            label="Allow"
                            detail="Let it happen"
                            shortcut="A"
                            onClick={() => send("respond-to-action", { response: ResponseType.ALLOW })}
                        />
                    </>
                ),
            };
        }

        const isMyTurn = !!me?.isAlive && game.currentPlayer?.id === myId;
        if (!isMyTurn) {
            const current = nameOf(game.currentPlayer?.id);
            return {
                prompt:
                    me && !me.isAlive
                        ? `You're out, but you can keep watching. It's ${current}'s turn.`
                        : `It's ${current}'s turn.`,
            };
        }

        const coins = me.coins;
        const mustCoup = coins >= 10 && !isWaukegan;
        const turnFallback = coins >= 10 ? "then you miss your turn" : "then you take Income";

        if (pick.coupTargetId) {
            return {
                prompt: `Name the card you think ${nameOf(pick.coupTargetId)} has. Miss, and your 7 coins are gone.`,
                fallback: turnFallback,
                choices: (
                    <>
                        {ROLES.map((card, i) => (
                            <Choice
                                key={card}
                                role={card}
                                label={capitalize(card)}
                                shortcut={`${i + 1}`}
                                onClick={() =>
                                    send("perform-action", {
                                        actionType: ActionType.COUP,
                                        targetId: pick.coupTargetId,
                                        coupTargetCard: card,
                                    })
                                }
                            />
                        ))}
                        {cancel}
                    </>
                ),
            };
        }

        if (pick.action) {
            const double = pick.double && pick.action !== ActionType.COUP;
            return {
                prompt: `${double ? "Double " : ""}${ACTION_NAMES[pick.action]}: who's the target?`,
                fallback: turnFallback,
                choices: (
                    <>
                        {targets.map((p, i) => (
                            <Choice
                                key={p.id}
                                label={p.name}
                                detail={coinText(p.coins)}
                                shortcut={`${i + 1}`}
                                onClick={() => onTarget(p.id)}
                            />
                        ))}
                        {cancel}
                    </>
                ),
            };
        }

        const act = (actionType: ActionType, isDouble?: boolean) => send("perform-action", { actionType, isDouble });
        const aim = (action: ActionType) => setPick({ ...pick, action });
        const { double } = pick;
        const capped = isWaukegan && coins >= 10;
        return {
            note: news && <span className="snug:sr-only">{news}</span>,
            noteTone: "var(--text-muted)",
            prompt: mustCoup ? `Your turn. With ${coins} coins, you must Coup.` : "Your turn.",
            fallback: turnFallback,
            extra: isWaukegan && (
                <button
                    type="button"
                    aria-pressed={double}
                    aria-keyshortcuts="D"
                    data-key="d"
                    onClick={() => setPick({ ...pick, double: !double })}
                    className="min-h-11 snug:-my-1.5 px-3 rounded-lg text-sm border-2"
                    style={
                        double
                            ? { background: "var(--waukegan)", borderColor: "var(--waukegan)", color: "#fff" }
                            : { borderColor: "var(--waukegan-text)", color: "var(--waukegan-text)" }
                    }
                >
                    Double claim: {double ? "on" : "off"}
                </button>
            ),
            choices: (
                <>
                    {/* Moves that need no card on top, claims below. */}
                    <div role="group" aria-label="No card needed" className="choice-row">
                        {!mustCoup && !capped && (
                            <>
                                <Choice
                                    label="Income"
                                    detail="+1 coin"
                                    shortcut="1"
                                    onClick={() => act(ActionType.INCOME)}
                                />
                                <Choice
                                    label="Foreign Aid"
                                    detail="+2 coins"
                                    shortcut="2"
                                    onClick={() => act(ActionType.FOREIGN_AID)}
                                />
                            </>
                        )}
                        <Choice
                            label="Coup"
                            detail={coins < 7 ? "Needs 7 coins" : isWaukegan ? "-7, name it" : "-7 coins"}
                            disabled={coins < 7}
                            shortcut="3"
                            onClick={() => aim(ActionType.COUP)}
                        />
                    </div>
                    {!mustCoup && (
                        <div role="group" aria-label="Claim a card" className="choice-row">
                            <Choice
                                role={CardType.DUKE}
                                label="Tax"
                                detail={double ? "2 Dukes: +5" : "Duke: +3"}
                                shortcut="4"
                                onClick={() => act(ActionType.TAX, double)}
                            />
                            <Choice
                                role={CardType.CAPTAIN}
                                label="Steal"
                                detail={double ? "2 Captains: +3" : "Captain: +2"}
                                shortcut="5"
                                onClick={() => aim(ActionType.STEAL)}
                            />
                            <Choice
                                role={CardType.ASSASSIN}
                                label="Assassinate"
                                detail={coins < 3 ? "Needs 3 coins" : double ? "2 Assassins: -3" : "Assassin: -3"}
                                disabled={coins < 3}
                                shortcut="6"
                                onClick={() => aim(ActionType.ASSASSINATE)}
                            />
                            <Choice
                                role={CardType.AMBASSADOR}
                                label="Exchange"
                                detail={double ? "2 Ambass.: draw 3" : "Ambassador: draw 2"}
                                shortcut="7"
                                onClick={() => act(ActionType.EXCHANGE, double)}
                            />
                        </div>
                    )}
                </>
            ),
        };
    }

    const isMainTurn = phase === GamePhase.PLAYING && !pick.action && !pending && !game.playersWhoMustLoseCard.length;

    return (
        <motion.section
            key={`${viewKey}|${!!choices}`}
            ref={barRef}
            id="actions"
            aria-label="Your move"
            initial={choices ? { opacity: 0, scale: 0.94, y: 12 } : false}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className={`panel flex flex-col items-center gap-2 rounded-2xl max-w-[min(100%,30rem)] ${
                choices ? "w-120 p-3 snug:p-2 shadow-2xl" : "px-4 py-2 shadow-md"
            }`}
        >
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <p ref={promptRef} tabIndex={-1} className="text-center text-balance leading-snug outline-none">
                    {prompt} {note && <span style={{ color: noteTone }}>{note}</span>}
                </p>
                <TimerPill timer={game.timer} fallback={choices ? fallback : undefined} terse={!!extra} />
                {extra}
            </div>
            {/* Always mounted, so screen readers announce an error when it arrives. */}
            <p role="alert" className="text-sm text-center empty:hidden" style={{ color: "var(--error)" }}>
                {error}
            </p>
            {choices && (
                <fieldset disabled={offline} className="w-full min-w-0 flex flex-col gap-2 disabled:opacity-40">
                    <legend className="sr-only">Choices</legend>
                    {isMainTurn ? choices : <div className="choice-row">{choices}</div>}
                </fieldset>
            )}
        </motion.section>
    );
}
