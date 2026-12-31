import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BookOpen, LogOut, MessageCircle } from "lucide-react";
import ActionPanel from "../components/ActionPanel";
import CardAnimationLayer from "../components/CardAnimationLayer";
import CardReveal from "../components/CardReveal";
import ConfirmDialog from "../components/ConfirmDialog";
import CopyCode from "../components/CopyCode";
import DeckPile from "../components/DeckPile";
import Face from "../components/Face";
import FeltLettering from "../components/FeltLettering";
import GameFeed, { type ChatMessage } from "../components/GameFeed";
import RulesDialog from "../components/RulesDialog";
import Seat from "../components/Seat";
import SetupPanel from "../components/SetupPanel";
import TimerPill from "../components/TimerPill";
import { useGame } from "../context/GameContext";
import { useCardAnimations } from "../hooks/useCardAnimations";
import { useSocket } from "../hooks/useSocket";
import { capitalize, describe } from "../lib/describe";
import { NO_PICK, type PickState } from "../lib/pick";
import { isGameGone } from "../lib/session";
import { modeOf } from "../lib/modes";
import { ActionType, GamePhase, Ruleset, type GameState, type PlayerState } from "../../../server/shared/types";

type Reply = { success: boolean; error?: string };

const GENERIC_ERROR = "That didn't go through. Try again.";
/** Server replies that mean something to code but not to a player. */
const TECHNICAL_ERRORS = ["Player not found", "Not in a game", "Game not found", "Server error"];

/** Opponents' places around the table, clockwise from your left. You're always bottom center. */
const SEATS: Record<number, string[]> = {
    1: ["left-1/2 top-[5%] -translate-x-1/2"],
    2: ["left-[6%] top-[22%]", "right-[6%] top-[22%]"],
    3: ["left-[4%] top-[42%]", "left-1/2 top-[4%] -translate-x-1/2", "right-[4%] top-[42%]"],
    4: ["left-[3%] top-[50%]", "left-[6%] top-[10%]", "right-[6%] top-[10%]", "right-[3%] top-[50%]"],
    5: [
        "left-[2%] top-[52%]",
        "left-[6%] top-[14%]",
        "left-1/2 top-[3%] -translate-x-1/2",
        "right-[6%] top-[14%]",
        "right-[2%] top-[52%]",
    ],
};

const headerButton =
    "min-h-11 min-w-11 px-2 sm:px-3 flex items-center justify-center gap-1.5 rounded-lg text-sm hover:bg-(--divider)";

export default function GamePage() {
    const { socket } = useSocket(
        import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`,
    );
    const navigate = useNavigate();
    const { gameData, playerData, setGameData, clearAllData } = useGame();
    const [pick, setPick] = useState<PickState>(NO_PICK);
    const [error, setError] = useState("");
    const [offline, setOffline] = useState(false);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [showFeed, setShowFeed] = useState(false);
    const [movesOf, setMovesOf] = useState<string | null>(null);
    const [unread, setUnread] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [confirmingExit, setConfirmingExit] = useState(false);
    const [tableEl, setTableEl] = useState<HTMLElement | null>(null);
    const [tableSize, setTableSize] = useState({ width: 0, height: 0 });
    const feedOpenRef = useRef(false);
    const deckRef = useRef<HTMLDivElement>(null);
    const seatRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const { animations, completeAnimation, hiddenPlayerCards } = useCardAnimations(gameData);

    const myId = playerData?.id;
    const me = gameData?.players?.find((p) => p.id === myId) as PlayerState | undefined;
    const pending = gameData?.pendingAction;
    const owing = gameData?.playersWhoMustLoseCard ?? [];

    // Everything that makes this a new moment in the game. Half-made choices never outlive it.
    const viewKey = [
        gameData?.phase,
        gameData?.turnNumber,
        gameData?.currentPlayer?.id,
        pending?.action.id,
        !!pending?.block,
        pending?.exchangeCount != null,
        owing.join(),
    ].join("|");
    const [lastViewKey, setLastViewKey] = useState(viewKey);
    if (viewKey !== lastViewKey) {
        setLastViewKey(viewKey);
        setPick(NO_PICK);
        setError("");
    }

    const viewKeyRef = useRef(viewKey);
    useEffect(() => {
        viewKeyRef.current = viewKey;
    }, [viewKey]);

    const alive = !!me?.isAlive;
    const isMyTurn =
        alive &&
        gameData?.phase === GamePhase.PLAYING &&
        !pending &&
        owing.length === 0 &&
        gameData.currentPlayer?.id === myId;
    const mustAnswer =
        alive &&
        !!myId &&
        !!pending &&
        owing.length === 0 &&
        (pending.block
            ? pending.block.blockerId !== myId && pending.block.responses[myId] === undefined
            : gameData?.phase === GamePhase.CHALLENGE_PHASE &&
              pending.action.playerId !== myId &&
              pending.responses[myId] === undefined);
    const needsMe = isMyTurn || mustAnswer || (!!myId && owing.includes(myId)) || !!pending?.exchangeOptions;

    // A new decision comes out from behind the rules.
    useEffect(() => {
        if (needsMe) setShowRules(false);
    }, [viewKey, needsMe]);

    useEffect(() => {
        if (!socket) return;

        // Runs on every connect, because the server only knows a returning socket once it rejoins.
        const rejoin = () => {
            if (!playerData || !gameData?.code) return;
            socket.emit(
                "reconnect-to-game",
                { playerId: playerData.id, gameCode: gameData.code, token: playerData.token },
                (res: Reply & { gameState: GameState; chatHistory?: ChatMessage[] }) => {
                    if (res.success) {
                        setOffline(false);
                        setGameData(res.gameState);
                        if (res.chatHistory) setMessages(res.chatHistory);
                    } else if (isGameGone(res.error)) {
                        clearAllData();
                        navigate("/?ended=gone");
                    } else {
                        setError("Couldn't rejoin your game. Refresh to try again.");
                    }
                },
            );
        };
        const goOffline = () => setOffline(true);

        if (socket.connected) rejoin();
        socket.on("connect", rejoin);
        socket.on("disconnect", goOffline);
        socket.on("connect_error", goOffline);
        socket.on("game-state-update", (data: { gameState: GameState }) => setGameData(data.gameState));
        socket.on("game-started", (data: GameState) => setGameData(data));
        socket.on("player-joined", (data: { gameState: GameState }) => setGameData(data.gameState));
        socket.on("chat-message", (msg: ChatMessage) => {
            setMessages((prev) => [...prev, msg]);
            if (!feedOpenRef.current && msg.playerId !== playerData?.id) setUnread(true);
        });
        socket.on("game-ended", () => {
            clearAllData();
            navigate("/?ended=1");
        });

        return () => {
            socket.removeAllListeners();
        };
    }, [socket]);

    // The seats need real room to sit around the table; without it they stack in rows.
    useLayoutEffect(() => {
        if (!tableEl) return;
        const observer = new ResizeObserver(() =>
            setTableSize({ width: tableEl.clientWidth, height: tableEl.clientHeight }),
        );
        observer.observe(tableEl);
        return () => observer.disconnect();
    }, [tableEl]);

    if (!gameData?.players || !playerData) {
        return (
            <SetupPanel cards={2}>
                <h1 className="text-xl text-center">You're not in a game</h1>
                <Link to="/create" className="primary-button flex items-center justify-center">
                    Create Game
                </Link>
                <Link
                    to="/join"
                    state={{ enterCode: true }}
                    className="min-h-12 flex items-center justify-center rounded-xl border-2 border-(--text)/30 hover:bg-(--divider)"
                >
                    Join Game
                </Link>
            </SetupPanel>
        );
    }

    const { phase, players } = gameData;
    const isHost = gameData.hostPlayerId === myId;
    const isWaukegan = gameData.ruleset === Ruleset.WAUKEGAN;
    const nameOf = (id?: string) => (id === myId ? "you" : (players.find((p) => p.id === id)?.name ?? "someone"));

    // --- Talking to the server ---
    const send = (event: string, data: object, onDone?: () => void) => {
        setError("");
        if (!socket?.connected) {
            setOffline(true);
            return;
        }
        const sentFrom = viewKeyRef.current;
        socket.timeout(8000).emit(event, data, (timedOut: Error | null, res?: Reply) => {
            if (!timedOut && res?.success) onDone?.();
            // A late reply about a moment that has passed isn't worth showing.
            else if (sentFrom === viewKeyRef.current)
                setError(!res?.error || TECHNICAL_ERRORS.includes(res.error) ? GENERIC_ERROR : res.error);
        });
    };

    const goHome = () => {
        clearAllData();
        navigate("/");
    };

    const leave = () => {
        setConfirmingExit(false);
        if (isHost) send("end-game", { gameCode: gameData.code }, goHome);
        else send("leave-game", {}, goHome);
    };
    const exitNeedsConfirming = isHost
        ? players.length > 1
        : alive && phase !== GamePhase.WAITING && phase !== GamePhase.ENDED;

    const targets = isMyTurn ? players.filter((p) => p.id !== myId && p.isAlive) : [];
    const onTarget = (targetId: string) => {
        if (pick.action === ActionType.COUP && isWaukegan) {
            setPick({ ...pick, coupTargetId: targetId });
            // Gives you a fresh 20 seconds to name the card.
            socket?.emit("start-naming-coup", { targetId });
            return;
        }
        const isDouble = pick.double && pick.action !== ActionType.COUP;
        send("perform-action", { actionType: pick.action, targetId, isDouble });
        setPick(NO_PICK);
    };
    const isPicking = isMyTurn && !!pick.action && !pick.coupTargetId;

    // --- What the table shows ---
    const actingId =
        phase === GamePhase.WAITING || phase === GamePhase.ENDED
            ? null
            : (owing[0] ?? pending?.block?.blockerId ?? pending?.action.playerId ?? gameData.currentPlayer?.id);
    const targetedId =
        owing.length > 0
            ? null
            : pending?.block
              ? (pending.block.redirectTargetId ?? pending.action.playerId)
              : pending?.action.targetId;

    const lastEvent = gameData.actionHistory[gameData.actionHistory.length - 1];
    const lastSentence = lastEvent ? describe(lastEvent, nameOf) : "";
    const winner = phase === GamePhase.ENDED ? gameData.winner : undefined;
    const winnerText = winner && (winner.id === myId ? "You won!" : `${winner.name} wins!`);

    const urgentNews = !needsMe
        ? ""
        : owing.length > 0
          ? "Choose a card to give up."
          : mustAnswer
            ? `${lastSentence} Your answer? 10 seconds.`
            : pending
              ? "Choose which cards to keep."
              : "Your turn. 20 seconds.";

    const myIndex = players.findIndex((p) => p.id === myId);
    const opponents = [...players.slice(myIndex + 1), ...players.slice(0, Math.max(myIndex, 0))];
    const compact =
        tableSize.width < (opponents.length > 1 ? 1010 : 640) || tableSize.height < 530 || opponents.length === 0;
    const sideBySide = tableSize.width >= 640 && tableSize.height < 530;

    const closeFeed = () => {
        feedOpenRef.current = false;
        setShowFeed(false);
        setMovesOf(null);
    };
    const showMovesOf = (playerId: string) => {
        setMovesOf(movesOf === playerId ? null : playerId);
        // On phones the feed is a sheet that has to be opened.
        if (!document.getElementById("feed")?.checkVisibility()) {
            feedOpenRef.current = true;
            setShowFeed(true);
        }
    };

    const renderSeat = (player: GameState["players"][number]) => (
        <Seat
            player={player}
            game={gameData}
            isMe={player.id === myId}
            isActing={player.id === actingId}
            isTargeted={player.id === targetedId}
            onPick={isPicking && targets.includes(player) ? () => onTarget(player.id) : undefined}
            onRemove={
                isHost && player.isBot && phase === GamePhase.WAITING
                    ? () => send("remove-bot", { botId: player.id })
                    : undefined
            }
            onShowMoves={phase === GamePhase.WAITING ? undefined : () => showMovesOf(player.id)}
            showingMoves={movesOf === player.id}
            isCardHidden={(i) => hiddenPlayerCards.has(`${player.id}-${i}`)}
            seatRef={(el) => {
                if (el) seatRefs.current.set(player.id, el);
                else seatRefs.current.delete(player.id);
            }}
        />
    );

    // Your choices take the middle of the table; otherwise it shows the deck and the latest news.
    const center = (
        <CardReveal history={gameData.actionHistory} nameOf={nameOf} needsMe={needsMe}>
            <div ref={deckRef} className="flex flex-col items-center justify-center gap-3 snug:gap-2 max-w-full">
                {phase === GamePhase.WAITING ? (
                    <div className="panel rounded-2xl p-4 flex flex-col gap-2 shadow-md text-center">
                        <p className="text-sm">Friends can still join with this code</p>
                        <CopyCode code={gameData.code} />
                    </div>
                ) : winnerText ? (
                    <>
                        <Face face={winner!.face} className="w-25 h-25 snug:w-17 snug:h-17 border-2 border-(--text)" />
                        <p className="text-4xl sm:text-6xl leading-none text-center wrap-anywhere">{winnerText}</p>
                    </>
                ) : (
                    !needsMe && (
                        <>
                            <div className="flex items-start justify-center gap-6">
                                <DeckPile label="Deck" count={gameData.deckCount ?? 0} />
                                <DeckPile id="discard-pile" label="Discard" count={gameData.discardCount ?? 0} />
                            </div>
                            {/* Bigger tables have this printed on the felt. */}
                            {compact && (
                                <p className="text-xs opacity-80">{modeOf(gameData.ruleset).felt.join(". ")}.</p>
                            )}
                            {/* While a claim or a lost card is pending, the panel already tells this story. */}
                            {lastSentence && !pending && owing.length === 0 && (
                                <p className="text-sm leading-snug text-center text-balance max-w-72">{lastSentence}</p>
                            )}
                        </>
                    )
                )}
                <ActionPanel
                    game={gameData}
                    me={me}
                    nameOf={nameOf}
                    pick={pick}
                    setPick={setPick}
                    targets={targets}
                    onTarget={onTarget}
                    send={send}
                    viewKey={viewKey}
                    news={lastSentence}
                    error={error}
                    offline={offline}
                />
            </div>
        </CardReveal>
    );

    return (
        <div className="flex flex-col h-dvh" style={{ background: "var(--bg)", color: "var(--text)" }}>
            <h1 className="sr-only">bluph game table, {modeOf(gameData.ruleset).label} rules</h1>
            <header
                className="flex items-center gap-1 px-2 md:px-4 shrink-0"
                style={{ background: "var(--card-bg)", borderBottom: "1px solid var(--border)" }}
            >
                <Link
                    to="/"
                    aria-label="bluph home"
                    className="min-h-11 px-1 flex items-center text-2xl tracking-tight"
                >
                    bluph
                </Link>
                <button
                    type="button"
                    onClick={() => {
                        if (showFeed) closeFeed();
                        else {
                            feedOpenRef.current = true;
                            setShowFeed(true);
                        }
                        setUnread(false);
                    }}
                    aria-expanded={showFeed}
                    aria-controls="feed"
                    aria-label={unread ? "Chat, new messages" : "Chat"}
                    className={`${headerButton} relative ml-auto wide:hidden`}
                >
                    <MessageCircle size={20} aria-hidden="true" />
                    {unread && (
                        <span
                            className="absolute top-1.5 right-1.5 w-3 h-3 rounded-full border-2 border-(--card-bg)"
                            style={{ background: "var(--error)" }}
                        />
                    )}
                </button>
                <button
                    type="button"
                    onClick={() => setShowRules(true)}
                    aria-label="Rules"
                    className={`${headerButton} wide:ml-auto`}
                >
                    <BookOpen size={20} aria-hidden="true" />
                    <span className="hidden sm:inline">Rules</span>
                </button>
                <button
                    type="button"
                    onClick={() => (exitNeedsConfirming ? setConfirmingExit(true) : leave())}
                    className={`${headerButton} sm:-mr-2`}
                    style={{ color: "var(--error)" }}
                >
                    <LogOut size={20} aria-hidden="true" />
                    {isHost ? "End Game" : "Exit"}
                </button>
            </header>

            {offline && (
                <p role="alert" className="panel py-2 px-4 text-center text-sm">
                    Connection lost. Reconnecting...
                </p>
            )}

            <div className="flex-1 min-h-0 flex relative">
                <GameFeed
                    open={showFeed}
                    onClose={closeFeed}
                    playerId={players.some((p) => p.id === movesOf) ? movesOf : null}
                    onShowEveryone={() => setMovesOf(null)}
                    history={gameData.actionHistory}
                    messages={messages}
                    nameOf={nameOf}
                    faceOf={(id) => players.find((p) => p.id === id)?.face}
                    notice={
                        needsMe && (
                            <button
                                type="button"
                                onClick={closeFeed}
                                className="wide:hidden mx-2 mb-1 px-4 min-h-13 rounded-xl border-2 border-(--brass) flex items-center justify-between gap-3"
                            >
                                {isMyTurn ? "Your turn: back to the table" : "Your answer is needed"}
                                <TimerPill timer={gameData.timer} />
                            </button>
                        )
                    }
                    onSend={(text, onSent) => send("send-chat-message", { text }, onSent)}
                />
                <main ref={setTableEl} className="relative flex-1 min-w-0 p-2 sm:p-3 short:p-1">
                    <div
                        className={`relative w-full h-full table-surface ${
                            compact ? "rounded-[1.1rem] overflow-y-auto" : "rounded-[min(16rem,50%)]"
                        }`}
                    >
                        {compact ? (
                            <div className="min-h-full flex flex-col gap-3 snug:gap-1.5 p-2.5 snug:p-2">
                                <div className="grid gap-2.5 grid-cols-[repeat(auto-fit,minmax(9.25rem,1fr))] short:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
                                    {opponents.map((p) => (
                                        <div key={p.id}>{renderSeat(p)}</div>
                                    ))}
                                </div>
                                <div
                                    className={`flex-1 flex items-center gap-3 snug:gap-2 ${sideBySide ? "" : "flex-col"}`}
                                >
                                    <div className="flex-1 w-full min-w-0 flex items-center justify-center">
                                        {center}
                                    </div>
                                    {me && <div className="shrink-0">{renderSeat(me)}</div>}
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* The felt is the table area less its padding (12px) and rim (10px) on each side. */}
                                <FeltLettering
                                    ruleset={gameData.ruleset}
                                    width={tableSize.width - 44}
                                    height={tableSize.height - 44}
                                    radius={Math.min(256, (tableSize.height - 24) / 2) - 10}
                                />
                                {opponents.map((p, i) => (
                                    <div
                                        key={p.id}
                                        className={`absolute ${tableSize.width < 1080 ? "w-44" : "w-48"} ${SEATS[opponents.length][i]}`}
                                    >
                                        {renderSeat(p)}
                                    </div>
                                ))}
                                {/* Between the top seat and your hand, so the panel never covers either. */}
                                <div
                                    className={`absolute inset-x-0 bottom-[calc(3%+10rem)] flex items-center justify-center pointer-events-none ${
                                        opponents.length % 2 ? "top-[calc(4%+5.5rem)]" : "top-3"
                                    }`}
                                >
                                    <div className="pointer-events-auto">{center}</div>
                                </div>
                                {me && (
                                    <div className="absolute left-1/2 bottom-[3%] -translate-x-1/2">
                                        {renderSeat(me)}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </main>
            </div>

            {/* Always mounted, so screen readers announce changes. */}
            <p role="status" className="sr-only">
                {winnerText ?? lastSentence}
            </p>
            <p role="alert" className="sr-only">
                {urgentNews}
            </p>

            <CardAnimationLayer
                animations={animations}
                onComplete={completeAnimation}
                playerRefs={seatRefs}
                deckRef={deckRef}
            />
            <RulesDialog
                open={showRules}
                onClose={() => setShowRules(false)}
                initialMode={gameData.ruleset}
                status={
                    gameData.timer && (
                        <TimerPill
                            timer={gameData.timer}
                            fallback={needsMe ? "to act" : `${capitalize(nameOf(actingId ?? undefined))} to act`}
                        />
                    )
                }
            />
            <ConfirmDialog
                open={confirmingExit}
                title={isHost ? "End the game for everyone?" : "Leave the game?"}
                body={
                    isHost
                        ? `All ${players.length} players go back to the home screen, and this game can't be brought back.`
                        : "Your cards get turned over, you're out, and you can't come back to this game."
                }
                confirmLabel={isHost ? "End game for everyone" : "Leave game"}
                cancelLabel="Keep playing"
                onConfirm={leave}
                onClose={() => setConfirmingExit(false)}
            />
        </div>
    );
}
