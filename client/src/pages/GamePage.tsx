import { Link, useNavigate } from "react-router-dom";
import CopyCode from "../components/CopyCode";
import GameCard from "../components/GameCard";
import CardPiles, { type CardPilesRef } from "../components/CardPiles";
import CardAnimationLayer from "../components/CardAnimationLayer";
import { useCardAnimations } from "../hooks/useCardAnimations";
import { useSocket } from "../hooks/useSocket";
import { useEffect, useRef, useState } from "react";
import {
    ActionType,
    CardType,
    GamePhase,
    ResponseType,
    Ruleset,
    type Card,
    type GameState,
    type PlayerState,
} from "../../../server/shared/types";
import { useGame } from "../context/GameContext";
import { isGameGone } from "../lib/session";
import { EXCHANGE_DESC } from "../lib/rules";

const ACTION_LABELS: Record<ActionType, string> = {
    [ActionType.INCOME]: "Income",
    [ActionType.FOREIGN_AID]: "Foreign Aid",
    [ActionType.COUP]: "Coup",
    [ActionType.TAX]: "Tax (Duke)",
    [ActionType.ASSASSINATE]: "Assassinate",
    [ActionType.STEAL]: "Steal",
    [ActionType.EXCHANGE]: "Exchange",
    [ActionType.BLOCK]: "Block",
    [ActionType.CHALLENGE_SUCCESS]: "Challenge Won",
    [ActionType.CHALLENGE_FAIL]: "Challenge Failed",
    [ActionType.BLOCK_DECLARED]: "Block",
    [ActionType.BLOCK_CHALLENGE_SUCCESS]: "Block Challenged",
    [ActionType.BLOCK_CHALLENGE_FAIL]: "Block Challenge Failed",
    [ActionType.CARD_LOST]: "Card Lost",
    [ActionType.PLAYER_ELIMINATED]: "Eliminated",
    [ActionType.TURN_SKIPPED]: "Turn Skipped",
};

const ACTION_HISTORY_LABELS: Record<ActionType, string> = {
    [ActionType.INCOME]: "took Income (+1 coin)",
    [ActionType.FOREIGN_AID]: "claims Foreign Aid (+2 coins)",
    [ActionType.COUP]: "launched a Coup on",
    [ActionType.TAX]: "claims Tax as Duke (+3 coins)",
    [ActionType.ASSASSINATE]: "claims Assassinate as Assassin on",
    [ActionType.STEAL]: "claims Steal as Captain from",
    [ActionType.EXCHANGE]: "claims Exchange as Ambassador",
    [ActionType.BLOCK]: "blocked",
    [ActionType.CHALLENGE_SUCCESS]: "successfully challenged",
    [ActionType.CHALLENGE_FAIL]: "failed to challenge",
    [ActionType.BLOCK_DECLARED]: "blocked with",
    [ActionType.BLOCK_CHALLENGE_SUCCESS]: "caught the bluff of",
    [ActionType.BLOCK_CHALLENGE_FAIL]: "failed to challenge block by",
    [ActionType.CARD_LOST]: "lost their",
    [ActionType.PLAYER_ELIMINATED]: "was eliminated",
    [ActionType.TURN_SKIPPED]: "ran out of time",
};

const ACTION_COLORS: Record<ActionType, string> = {
    [ActionType.INCOME]: "border-l-gray-400 bg-gray-50",
    [ActionType.FOREIGN_AID]: "border-l-blue-400 bg-blue-50",
    [ActionType.COUP]: "border-l-red-500 bg-red-50",
    [ActionType.TAX]: "border-l-yellow-500 bg-yellow-50",
    [ActionType.ASSASSINATE]: "border-l-purple-500 bg-purple-50",
    [ActionType.STEAL]: "border-l-cyan-500 bg-cyan-50",
    [ActionType.EXCHANGE]: "border-l-emerald-500 bg-emerald-50",
    [ActionType.BLOCK]: "border-l-orange-500 bg-orange-50",
    [ActionType.CHALLENGE_SUCCESS]: "border-l-green-500 bg-green-50",
    [ActionType.CHALLENGE_FAIL]: "border-l-red-400 bg-red-50",
    [ActionType.BLOCK_DECLARED]: "border-l-orange-500 bg-orange-50",
    [ActionType.BLOCK_CHALLENGE_SUCCESS]: "border-l-green-500 bg-green-50",
    [ActionType.BLOCK_CHALLENGE_FAIL]: "border-l-red-400 bg-red-50",
    [ActionType.CARD_LOST]: "border-l-rose-500 bg-rose-50",
    [ActionType.PLAYER_ELIMINATED]: "border-l-red-700 bg-red-100",
    [ActionType.TURN_SKIPPED]: "border-l-gray-400 bg-gray-50",
};

export default function GamePage() {
    const { socket } = useSocket(
        import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`,
    );
    const navigate = useNavigate();
    const { gameData, playerData, setGameData, clearAllData } = useGame();
    const [pendingActionType, setPendingActionType] = useState<ActionType | null>(null);
    const [selectedExchangeCards, setSelectedExchangeCards] = useState<string[]>([]);
    const [chatMessages, setChatMessages] = useState<
        { id: string; playerId: string; playerName: string; text: string; timestamp: Date }[]
    >([]);
    const [chatInput, setChatInput] = useState("");
    const [isDoubleClaimMode, setIsDoubleClaimMode] = useState(false);
    const [coupTargetPlayerId, setCoupTargetPlayerId] = useState<string | null>(null);
    const [doubleContessaStep, setDoubleContessaStep] = useState<"pickTarget" | null>(null);
    const [doubleContessaRedirectId, setDoubleContessaRedirectId] = useState<string | null>(null);
    const [showFeed, setShowFeed] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
    const [challengeTimeRemaining, setChallengeTimeRemaining] = useState<number | null>(null);
    const feedBottomRef = useRef<HTMLDivElement>(null);
    const cardPilesRef = useRef<CardPilesRef>(null);
    const playerRefs = useRef<Map<string, HTMLDivElement>>(new Map());
    const actionBarRef = useRef<HTMLDivElement>(null);

    const { animations, completeAnimation, hiddenPlayerCards } = useCardAnimations(gameData);

    useEffect(() => {
        feedBottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [chatMessages, gameData?.actionHistory?.length]);

    // Turn timer countdown
    useEffect(() => {
        if (
            gameData?.phase !== GamePhase.PLAYING ||
            gameData.pendingAction !== null ||
            !gameData.turnStartedAt
        ) {
            setTimeRemaining(null);
            return;
        }
        const update = () => {
            const elapsed = Date.now() - gameData.turnStartedAt!;
            const remaining = Math.max(0, Math.ceil((20000 - elapsed) / 1000));
            setTimeRemaining(remaining);
        };
        update();
        const interval = setInterval(update, 1000);
        return () => clearInterval(interval);
    }, [gameData?.phase, gameData?.pendingAction, gameData?.turnStartedAt]);

    // Challenge/block phase countdown
    useEffect(() => {
        const isChallengeable =
            gameData?.phase === GamePhase.CHALLENGE_PHASE || gameData?.phase === GamePhase.BLOCK_PHASE;
        if (!isChallengeable || !gameData?.pendingAction?.startedAt) {
            setChallengeTimeRemaining(null);
            return;
        }
        const duration = gameData.pendingAction.timeoutDuration;
        const startedAt = gameData.pendingAction.startedAt;
        const update = () => {
            const elapsed = Date.now() - startedAt;
            const remaining = Math.max(0, Math.ceil((duration - elapsed) / 1000));
            setChallengeTimeRemaining(remaining);
        };
        update();
        const interval = setInterval(update, 1000);
        return () => clearInterval(interval);
    }, [gameData?.phase, gameData?.pendingAction?.startedAt, gameData?.pendingAction?.timeoutDuration]);

    useEffect(() => {
        if (!socket) return;

        if (playerData && gameData?.code) {
            socket.emit(
                "reconnect-to-game",
                { playerId: playerData.id, gameCode: gameData.code },
                (response: {
                    success: boolean;
                    error?: string;
                    gameState: GameState;
                    chatHistory?: typeof chatMessages;
                }) => {
                    if (response.success) {
                        setGameData(response.gameState);
                        if (response.chatHistory) setChatMessages(response.chatHistory);
                    } else if (isGameGone(response.error)) {
                        clearAllData();
                        navigate("/?ended=gone");
                    }
                },
            );
        }

        socket.on("game-state-update", (data: { gameState: GameState }) => {
            setGameData(data.gameState);
        });

        socket.on("game-started", (data: GameState) => {
            setGameData(data);
        });

        socket.on("player-reconnected", (data: { playerId: string; gameState: GameState }) => {
            if (data.gameState) setGameData(data.gameState);
        });

        socket.on(
            "chat-message",
            (msg: { id: string; playerId: string; playerName: string; text: string; timestamp: Date }) => {
                setChatMessages((prev) => [msg, ...prev]);
            },
        );

        socket.on("game-ended", () => {
            clearAllData();
            navigate("/?ended=1");
        });

        return () => {
            socket.off("game-state-update");
            socket.off("game-started");
            socket.off("player-reconnected");
            socket.off("chat-message");
            socket.off("game-ended");
        };
    }, [socket]);

    if (!gameData?.players) {
        return (
            <div
                className="flex text-center items-center h-screen justify-center"
                style={{ background: "var(--bg)", color: "var(--text-faint)" }}
            >
                game state is not set properly :(
            </div>
        );
    }

    // --- Derived state ---
    const myPlayer = gameData.players.find((p) => p.id === playerData?.id) as PlayerState | undefined;
    const myCards: Card[] = myPlayer?.cards ?? [];
    const phase = gameData.phase;
    const pendingAction = gameData.pendingAction;
    const myId = playerData?.id;

    const isMyTurn =
        gameData.currentPlayer?.id === myId && phase === GamePhase.PLAYING && !pendingAction?.exchangeOptions;
    const isActor = pendingAction?.action.playerId === myId;
    const canChallenge = !!pendingAction?.challengeableBy.includes(myId ?? "");
    const canBlock = !!pendingAction?.blockableBy.includes(myId ?? "");
    const hasRespondedToAction = !!(myId && pendingAction?.responses[myId] !== undefined);
    const isBlocker = pendingAction?.block?.blockerId === myId;
    const hasRespondedToBlock = !!(myId && pendingAction?.block?.responses[myId] !== undefined);
    const mustLoseCard = !!(myId && gameData.playersWhoMustLoseCard.includes(myId));
    const hasExchangeChoice = !!(
        pendingAction?.action.type === ActionType.EXCHANGE &&
        isActor &&
        pendingAction.exchangeOptions
    );
    const myCoins = myPlayer?.coins ?? 0;
    const mustCoup = myCoins >= 10 && gameData.ruleset !== Ruleset.WAUKEGAN;
    const isWaukegan = gameData.ruleset === Ruleset.WAUKEGAN;

    // --- Helpers ---
    const getPlayerName = (id?: string) => gameData.players.find((p) => p.id === id)?.name ?? "Unknown";

    const performAction = (
        actionType: ActionType,
        targetId?: string,
        isDouble?: boolean,
        coupTargetCard?: CardType,
    ) => {
        if (!socket) return;
        setPendingActionType(null);
        setCoupTargetPlayerId(null);
        setIsDoubleClaimMode(false);
        socket.emit(
            "perform-action",
            { actionType, targetId, isDouble, coupTargetCard },
            (res: { success: boolean; error?: string }) => {
                if (!res.success) console.error("Action failed:", res.error);
            },
        );
    };

    const handleActionButtonClick = (actionType: ActionType) => {
        if ([ActionType.COUP, ActionType.STEAL, ActionType.ASSASSINATE].includes(actionType)) {
            setPendingActionType(actionType);
        } else {
            performAction(actionType, undefined, isDoubleClaimMode);
        }
    };

    const handleTargetClick = (targetId: string) => {
        if (!pendingActionType) return;
        if (pendingActionType === ActionType.COUP && isWaukegan) {
            setCoupTargetPlayerId(targetId);
            return;
        }
        performAction(pendingActionType, targetId, isDoubleClaimMode);
    };

    const respondToAction = (
        response: ResponseType,
        cardClaimed?: CardType,
        isDouble?: boolean,
        redirectTargetId?: string,
    ) => {
        if (!socket) return;
        setDoubleContessaStep(null);
        setDoubleContessaRedirectId(null);
        socket.emit(
            "respond-to-action",
            { response, cardClaimed, isDouble, redirectTargetId },
            (res: { success: boolean; error?: string }) => {
                if (!res.success) console.error("Respond failed:", res.error);
            },
        );
    };

    const respondToBlock = (response: ResponseType) => {
        if (!socket) return;
        socket.emit("respond-to-block", { response }, (res: { success: boolean; error?: string }) => {
            if (!res.success) console.error("Block respond failed:", res.error);
        });
    };

    const loseCard = (cardId: string) => {
        if (!socket) return;
        socket.emit("choose-card-to-lose", { cardId }, (res: { success: boolean; error?: string }) => {
            if (!res.success) console.error("Lose card failed:", res.error);
        });
    };

    const submitExchange = () => {
        if (!socket) return;
        socket.emit(
            "choose-exchange-cards",
            { keepCardIds: selectedExchangeCards },
            (res: { success: boolean; error?: string }) => {
                if (!res.success) console.error("Exchange failed:", res.error);
                else setSelectedExchangeCards([]);
            },
        );
    };

    const sendChat = () => {
        if (!socket || !chatInput.trim()) return;
        socket.emit("send-chat-message", { text: chatInput.trim() }, (res: { success: boolean }) => {
            if (res.success) setChatInput("");
        });
    };

    const toggleExchangeCard = (cardId: string) => {
        const keepCount = myCards.length;
        setSelectedExchangeCards((prev) => {
            if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
            if (prev.length >= keepCount) return prev;
            return [...prev, cardId];
        });
    };

    // --- Table positioning ---
    const getPlayerPosition = (index: number, totalPlayers: number) => {
        const currentPlayerIndex = gameData.players.findIndex((p) => p.id === myId);
        let relativeIndex = index - currentPlayerIndex;
        if (relativeIndex < 0) relativeIndex += totalPlayers;

        const positions: Record<number, React.CSSProperties[]> = {
            2: [
                { left: "50%", bottom: "10%", transform: "translateX(-50%)" },
                { left: "50%", top: "10%", transform: "translateX(-50%)" },
            ],
            3: [
                { left: "50%", bottom: "10%", transform: "translateX(-50%)" },
                { right: "15%", top: "30%" },
                { left: "15%", top: "30%" },
            ],
            4: [
                { left: "50%", bottom: "10%", transform: "translateX(-50%)" },
                { right: "10%", top: "50%", transform: "translateY(-50%)" },
                { left: "50%", top: "10%", transform: "translateX(-50%)" },
                { left: "10%", top: "50%", transform: "translateY(-50%)" },
            ],
            5: [
                { left: "50%", bottom: "10%", transform: "translateX(-50%)" },
                { right: "20%", bottom: "25%" },
                { right: "10%", top: "25%" },
                { left: "10%", top: "25%" },
                { left: "20%", bottom: "25%" },
            ],
            6: [
                { left: "50%", bottom: "10%", transform: "translateX(-50%)" },
                { right: "15%", bottom: "20%" },
                { right: "8%", top: "50%", transform: "translateY(-50%)" },
                { right: "15%", top: "20%" },
                { left: "15%", top: "20%" },
                { left: "8%", top: "50%", transform: "translateY(-50%)" },
            ],
        };

        const playerPositions = positions[totalPlayers] ?? positions[6];
        return playerPositions[relativeIndex] ?? playerPositions[0];
    };

    // --- Shared button styles ---
    const actionBtnBase = "px-4 py-2 rounded-lg text-sm font-medium transition-all";
    const primaryBtn = "font-semibold py-2.5 rounded-lg transition-all text-sm";

    // --- Action bar rendering ---
    const renderActionBar = () => {
        // 1. Card loss selection
        if (mustLoseCard) {
            return (
                <div className="p-4 text-center">
                    <p className="font-semibold text-red-400 mb-3">
                        You must reveal a card. Choose which influence to lose:
                    </p>
                    <div className="flex gap-3 justify-center">
                        {myCards.map((card) => (
                            <button
                                key={card.id}
                                onClick={() => loseCard(card.id)}
                                className="bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-lg font-semibold capitalize shadow-md"
                            >
                                Reveal {card.type}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        // Eliminated players just spectate
        if (myPlayer && !myPlayer.isAlive) {
            return (
                <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                    You have been eliminated. Spectating...
                </div>
            );
        }

        // 2. Exchange card selection
        if (hasExchangeChoice && pendingAction?.exchangeOptions) {
            const keepCount = myCards.length;
            return (
                <div className="p-4 text-center">
                    <div className="flex items-center justify-center gap-3 mb-2">
                        <p className="font-semibold text-emerald-400">Exchange: choose {keepCount} card(s) to keep</p>
                        <span className="text-xs" style={{ color: "var(--text-faint)" }}>
                            {selectedExchangeCards.length}/{keepCount}
                        </span>
                    </div>
                    <div className="flex gap-2 justify-center flex-wrap">
                        {pendingAction.exchangeOptions.map((card) => {
                            const isSelected = selectedExchangeCards.includes(card.id);
                            return (
                                <button
                                    key={card.id}
                                    onClick={() => toggleExchangeCard(card.id)}
                                    className={`px-4 py-2 rounded-lg font-semibold capitalize text-sm border-2 transition-all ${
                                        isSelected
                                            ? "bg-emerald-500 border-emerald-700 text-white"
                                            : "hover:border-emerald-400"
                                    }`}
                                    style={
                                        !isSelected
                                            ? {
                                                  background: "var(--btn-bg)",
                                                  borderColor: "var(--border)",
                                                  color: "var(--text)",
                                              }
                                            : undefined
                                    }
                                >
                                    {card.type}
                                </button>
                            );
                        })}
                        <button
                            onClick={submitExchange}
                            disabled={selectedExchangeCards.length !== keepCount}
                            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-4 py-2 rounded-lg text-sm font-semibold"
                        >
                            Confirm
                        </button>
                    </div>
                </div>
            );
        }

        // 3. Block phase responses
        if (phase === GamePhase.BLOCK_PHASE && pendingAction?.block) {
            const block = pendingAction.block;
            const blockerName = getPlayerName(block.blockerId);
            const actionName = ACTION_LABELS[pendingAction.action.type];
            const redirectName = block.redirectTargetId ? getPlayerName(block.redirectTargetId) : null;

            if (isBlocker) {
                return (
                    <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                        You claimed {block.isDouble ? "Double " : ""}
                        <span className="font-semibold capitalize" style={{ color: "var(--text)" }}>
                            {block.cardClaimed}
                        </span>{" "}
                        to block {actionName}
                        {redirectName ? ` → redirecting to ${redirectName}` : ""}. Waiting for others to respond...
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </div>
                );
            }
            if (hasRespondedToBlock) {
                return (
                    <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                        Waiting for others to respond to the block...
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </div>
                );
            }
            return (
                <div className="p-4 text-center">
                    <p className="font-semibold mb-3" style={{ color: "var(--text)" }}>
                        <span className="text-orange-400">{blockerName}</span> claims {block.isDouble ? "Double " : ""}
                        <span className="capitalize">{block.cardClaimed}</span> to block {actionName}
                        {redirectName ? <span className="text-yellow-400"> → redirecting to {redirectName}</span> : ""}.
                        Challenge it?
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </p>
                    <div className="flex gap-3 justify-center">
                        <button
                            onClick={() => respondToBlock(ResponseType.CHALLENGE)}
                            className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold"
                        >
                            Challenge Block
                        </button>
                        <button
                            onClick={() => respondToBlock(ResponseType.ALLOW)}
                            className={`${actionBtnBase}`}
                            style={{
                                background: "var(--btn-bg)",
                                border: "1px solid var(--border)",
                                color: "var(--text-muted)",
                            }}
                        >
                            Allow Block
                        </button>
                    </div>
                </div>
            );
        }

        // 4. Challenge phase responses
        if (phase === GamePhase.CHALLENGE_PHASE && pendingAction) {
            const actorName = getPlayerName(pendingAction.action.playerId);
            const actionName = ACTION_LABELS[pendingAction.action.type];
            const cardClaimed = pendingAction.action.cardClaimed;
            const actionType = pendingAction.action.type;
            const actionIsDouble = pendingAction.action.isDouble;

            if (isActor) {
                return (
                    <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                        You declared {actionIsDouble ? "Double " : ""}
                        <span className="font-semibold" style={{ color: "var(--text)" }}>
                            {actionName}
                        </span>
                        . Waiting for others to respond...
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </div>
                );
            }
            if (hasRespondedToAction) {
                return (
                    <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                        Waiting for others to respond...
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </div>
                );
            }

            // Waukegan: Double Contessa redirect step
            if (doubleContessaStep === "pickTarget" && canBlock && actionType === ActionType.ASSASSINATE) {
                const alivePlayers = gameData.players.filter(
                    (p) => p.isAlive && p.id !== myId && p.id !== pendingAction.action.playerId,
                );
                return (
                    <div className="p-4 text-center">
                        <p className="font-semibold mb-2" style={{ color: "#a855f7" }}>
                            Double Contessa: pick who to redirect the assassination to
                        </p>
                        <div className="flex gap-2 justify-center flex-wrap mb-3">
                            {alivePlayers.map((p) => (
                                <button
                                    key={p.id}
                                    onClick={() => setDoubleContessaRedirectId(p.id)}
                                    className={`px-4 py-2 rounded-lg font-semibold text-sm border-2 transition-all ${
                                        doubleContessaRedirectId === p.id
                                            ? "bg-yellow-400 border-yellow-600 text-gray-950"
                                            : "hover:border-yellow-400"
                                    }`}
                                    style={
                                        doubleContessaRedirectId !== p.id
                                            ? {
                                                  background: "var(--btn-bg)",
                                                  borderColor: "var(--border)",
                                                  color: "var(--text)",
                                              }
                                            : undefined
                                    }
                                >
                                    {p.name}
                                </button>
                            ))}
                        </div>
                        <div className="flex gap-2 justify-center">
                            <button
                                onClick={() => {
                                    if (doubleContessaRedirectId) {
                                        respondToAction(
                                            ResponseType.BLOCK,
                                            CardType.CONTESSA,
                                            true,
                                            doubleContessaRedirectId,
                                        );
                                    }
                                }}
                                disabled={!doubleContessaRedirectId}
                                className="bg-yellow-400 hover:bg-yellow-500 disabled:opacity-40 text-gray-950 px-5 py-2 rounded-lg font-semibold"
                            >
                                Confirm Redirect
                            </button>
                            <button
                                onClick={() => {
                                    setDoubleContessaStep(null);
                                    setDoubleContessaRedirectId(null);
                                }}
                                className={actionBtnBase}
                                style={{
                                    background: "var(--btn-bg)",
                                    border: "1px solid var(--border)",
                                    color: "var(--text-muted)",
                                }}
                            >
                                Back
                            </button>
                        </div>
                    </div>
                );
            }

            return (
                <div className="p-4 text-center">
                    <p className="font-semibold mb-1" style={{ color: "var(--text)" }}>
                        <span style={{ color: "var(--accent)" }}>{actorName}</span> wants to{" "}
                        {actionIsDouble ? "Double " : ""}
                        {actionName}
                        {cardClaimed && (
                            <span className="text-sm" style={{ color: "var(--text-faint)" }}>
                                {" "}
                                (claiming {actionIsDouble ? "Double " : ""}
                                <span className="capitalize">{cardClaimed}</span>)
                            </span>
                        )}
                        {challengeTimeRemaining !== null && (
                            <span
                                className={`ml-2 inline-block px-2 py-0.5 rounded-full text-xs ${
                                    challengeTimeRemaining <= 3 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                }`}
                            >
                                {challengeTimeRemaining}s
                            </span>
                        )}
                    </p>
                    {isWaukegan && actionType === ActionType.ASSASSINATE && (
                        <p className="text-xs text-red-400 mb-2">
                            Dylan's Gambit: failing a Contessa bluff here loses ALL your cards
                        </p>
                    )}
                    <div className="flex gap-3 justify-center flex-wrap">
                        {canChallenge && (
                            <button
                                onClick={() => respondToAction(ResponseType.CHALLENGE)}
                                className="bg-red-500 hover:bg-red-600 text-white px-5 py-2 rounded-lg font-semibold"
                            >
                                Challenge
                            </button>
                        )}
                        {canBlock && actionType === ActionType.FOREIGN_AID && (
                            <button
                                onClick={() => respondToAction(ResponseType.BLOCK, CardType.DUKE)}
                                className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2 rounded-lg font-semibold"
                            >
                                Block (Duke)
                            </button>
                        )}
                        {canBlock && actionType === ActionType.ASSASSINATE && (
                            <>
                                {(!actionIsDouble || !isWaukegan) && (
                                    <button
                                        onClick={() => respondToAction(ResponseType.BLOCK, CardType.CONTESSA)}
                                        className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2 rounded-lg font-semibold"
                                    >
                                        Block (Contessa)
                                    </button>
                                )}
                                {isWaukegan && (
                                    <button
                                        onClick={() => setDoubleContessaStep("pickTarget")}
                                        className="bg-yellow-500 hover:bg-yellow-600 text-white px-5 py-2 rounded-lg font-semibold"
                                    >
                                        Block (Double Contessa)
                                    </button>
                                )}
                            </>
                        )}
                        {canBlock && actionType === ActionType.STEAL && (
                            <>
                                <button
                                    onClick={() => respondToAction(ResponseType.BLOCK, CardType.AMBASSADOR)}
                                    className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2 rounded-lg font-semibold"
                                >
                                    Block (Ambassador)
                                </button>
                                <button
                                    onClick={() => respondToAction(ResponseType.BLOCK, CardType.CAPTAIN)}
                                    className="bg-orange-500 hover:bg-orange-600 text-white px-5 py-2 rounded-lg font-semibold"
                                >
                                    Block (Captain)
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => respondToAction(ResponseType.ALLOW)}
                            className={actionBtnBase}
                            style={{
                                background: "var(--btn-bg)",
                                border: "1px solid var(--border)",
                                color: "var(--text-muted)",
                            }}
                        >
                            Allow
                        </button>
                    </div>
                </div>
            );
        }

        // 5a. Waukegan coup — card type selection
        if (coupTargetPlayerId && pendingActionType === ActionType.COUP && isWaukegan) {
            const targetPlayer = gameData.players.find((p) => p.id === coupTargetPlayerId);
            const cardTypes = [
                CardType.DUKE,
                CardType.ASSASSIN,
                CardType.CAPTAIN,
                CardType.AMBASSADOR,
                CardType.CONTESSA,
            ];
            return (
                <div className="p-4 text-center">
                    <p className="font-semibold text-red-400 mb-3">
                        Coup on{" "}
                        <span className="font-bold" style={{ color: "var(--text)" }}>
                            {targetPlayer?.name}
                        </span>{" "}
                        — which card are you targeting?
                    </p>
                    <div className="flex gap-2 justify-center flex-wrap mb-3">
                        {cardTypes.map((card) => (
                            <button
                                key={card}
                                onClick={() => performAction(ActionType.COUP, coupTargetPlayerId, false, card)}
                                className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg font-semibold capitalize text-sm"
                            >
                                {card}
                            </button>
                        ))}
                    </div>
                    <button
                        onClick={() => {
                            setCoupTargetPlayerId(null);
                        }}
                        className="text-sm underline"
                        style={{ color: "var(--text-faint)" }}
                    >
                        Back
                    </button>
                </div>
            );
        }

        // 5b. Target selection mode
        if (pendingActionType) {
            return (
                <div className="p-4 text-center">
                    <p className="font-semibold mb-2" style={{ color: "var(--accent)" }}>
                        Select a target for{" "}
                        <span className="capitalize">
                            {isDoubleClaimMode ? "Double " : ""}
                            {ACTION_LABELS[pendingActionType]}
                        </span>
                    </p>
                    <button
                        onClick={() => {
                            setPendingActionType(null);
                            setIsDoubleClaimMode(false);
                        }}
                        className="text-sm underline"
                        style={{ color: "var(--text-faint)" }}
                    >
                        Cancel
                    </button>
                </div>
            );
        }

        // 6. My turn — action buttons
        if (isMyTurn) {
            return (
                <div className="p-4">
                    {mustCoup ? (
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <p className="text-center text-red-400 font-semibold">
                                You have 10+ coins — you must Coup!
                            </p>
                            {timeRemaining !== null && (
                                <span
                                    className={`text-xs px-2 py-0.5 rounded-full ${
                                        timeRemaining <= 5 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                    }`}
                                >
                                    {timeRemaining}s
                                </span>
                            )}
                        </div>
                    ) : (
                        <div className="flex items-center justify-center gap-3 mb-2">
                            <p className="text-center font-semibold" style={{ color: "var(--accent)" }}>
                                Your turn
                            </p>
                            {timeRemaining !== null && (
                                <span
                                    className={`text-xs px-2 py-0.5 rounded-full ${
                                        timeRemaining <= 5 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                                    }`}
                                >
                                    {timeRemaining}s
                                </span>
                            )}
                            {isWaukegan && (
                                <button
                                    onClick={() => setIsDoubleClaimMode((prev) => !prev)}
                                    className={`text-xs px-3 py-1 rounded-lg border font-semibold transition-all ${
                                        isDoubleClaimMode
                                            ? "bg-yellow-400 border-yellow-600 text-gray-950"
                                            : "hover:border-yellow-400"
                                    }`}
                                    style={
                                        !isDoubleClaimMode
                                            ? {
                                                  background: "var(--btn-bg)",
                                                  borderColor: "var(--border)",
                                                  color: "var(--text-muted)",
                                              }
                                            : undefined
                                    }
                                >
                                    {isDoubleClaimMode ? "Double Claim ON" : "Double Claim OFF"}
                                </button>
                            )}
                        </div>
                    )}
                    <div className="flex justify-center gap-2 flex-wrap">
                        {!mustCoup && (
                            <>
                                {!(isWaukegan && myCoins >= 10) && (
                                    <button
                                        onClick={() => handleActionButtonClick(ActionType.INCOME)}
                                        className="bg-slate-500 hover:bg-slate-600 text-white px-4 py-2 rounded-lg text-sm"
                                    >
                                        Income (+1)
                                    </button>
                                )}
                                {!(isWaukegan && myCoins >= 10) && (
                                    <button
                                        onClick={() => handleActionButtonClick(ActionType.FOREIGN_AID)}
                                        className="bg-slate-500 hover:bg-slate-600 text-white px-4 py-2 rounded-lg text-sm"
                                    >
                                        Foreign Aid (+2)
                                    </button>
                                )}
                                <div className="mx-1" style={{ borderLeft: "1px solid var(--border)" }} />
                                <button
                                    onClick={() => handleActionButtonClick(ActionType.TAX)}
                                    className="bg-yellow-500 hover:bg-yellow-600 text-white px-4 py-2 rounded-lg text-sm"
                                >
                                    {isDoubleClaimMode && isWaukegan ? "Double Duke (+5)" : "Tax — Duke (+3)"}
                                </button>
                                <button
                                    onClick={() => handleActionButtonClick(ActionType.STEAL)}
                                    className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg text-sm"
                                >
                                    {isDoubleClaimMode && isWaukegan ? "Double Captain (steal 3)" : "Steal — Captain"}
                                </button>
                                <button
                                    onClick={() => handleActionButtonClick(ActionType.ASSASSINATE)}
                                    disabled={myCoins < 3}
                                    className="bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white px-4 py-2 rounded-lg text-sm"
                                >
                                    {isDoubleClaimMode && isWaukegan ? "Double Assassin (-3)" : "Assassinate (-3)"}
                                </button>
                                <button
                                    onClick={() => handleActionButtonClick(ActionType.EXCHANGE)}
                                    className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm"
                                >
                                    {isDoubleClaimMode && isWaukegan
                                        ? "Double Ambassador (3 cards)"
                                        : "Exchange — Ambassador"}
                                </button>
                            </>
                        )}
                        <button
                            onClick={() => handleActionButtonClick(ActionType.COUP)}
                            disabled={myCoins < 7}
                            className="bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white px-4 py-2 rounded-lg text-sm font-semibold"
                        >
                            Coup (-7)
                        </button>
                    </div>
                </div>
            );
        }

        // 7. Waiting / ended
        if (phase === GamePhase.ENDED || phase === GamePhase.WAITING) {
            const winner = gameData.winner;
            const isHost = myId === gameData.hostPlayerId;

            const resetGame = () => {
                if (!socket) return;
                socket.emit("reset-game", { gameCode: gameData.code }, (res: { success: boolean }) => {
                    if (!res.success) console.error("Reset failed");
                });
            };

            const startGame = () => {
                if (!socket) return;
                socket.emit("start-game", { gameCode: gameData.code }, (res: { success: boolean }) => {
                    if (!res.success) console.error("Failed to start game");
                });
            };

            if (phase === GamePhase.WAITING) {
                const myPlayer = gameData.players.find((p) => p.id === myId);
                const amReady = myPlayer?.isReady ?? false;

                const toggleReady = () => {
                    if (!socket) return;
                    socket.emit("ready-up", { ready: !amReady }, (res: { success: boolean }) => {
                        if (!res.success) console.error("Failed to toggle ready");
                    });
                };

                return (
                    <div className="p-4 text-center flex flex-col items-center gap-3">
                        <p className="text-sm" style={{ color: "var(--text-faint)" }}>
                            Waiting for host to start the next game...
                        </p>
                        {isHost ? (() => {
                            const nonHostPlayers = gameData.players.filter((p) => p.id !== gameData.hostPlayerId);
                            const allReady = nonHostPlayers.length > 0 && nonHostPlayers.every((p) => p.isReady);
                            return (
                                <button
                                    onClick={startGame}
                                    disabled={!allReady}
                                    className={`${primaryBtn} disabled:opacity-40`}
                                    style={{
                                        background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                                        border: "1px solid color-mix(in srgb, var(--accent) 24%, transparent)",
                                        color: "var(--accent)",
                                        padding: "8px 24px",
                                    }}
                                >
                                    Start Game
                                </button>
                            );
                        })() : (
                            <button
                                onClick={toggleReady}
                                className={primaryBtn}
                                style={{
                                    background: amReady
                                        ? "color-mix(in srgb, #22c55e 16%, transparent)"
                                        : "var(--btn-bg)",
                                    border: amReady
                                        ? "1px solid color-mix(in srgb, #22c55e 40%, transparent)"
                                        : "1px solid var(--border)",
                                    color: amReady ? "#22c55e" : "var(--text-muted)",
                                    padding: "8px 24px",
                                }}
                            >
                                {amReady ? "Ready" : "Ready Up"}
                            </button>
                        )}
                    </div>
                );
            }

            return (
                <div className="p-4 text-center flex flex-col items-center gap-4">
                    <p className="text-xl font-bold" style={{ color: "var(--text)" }}>
                        {winner?.id === myId ? "You won!" : `${winner?.name ?? "Someone"} wins!`}
                    </p>
                    <button
                        onClick={resetGame}
                        className={primaryBtn}
                        style={{
                            background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                            border: "1px solid color-mix(in srgb, var(--accent) 24%, transparent)",
                            color: "var(--accent)",
                            padding: "8px 24px",
                        }}
                    >
                        New Game
                    </button>
                </div>
            );
        }

        return (
            <div className="p-4 text-center" style={{ color: "var(--text-faint)" }}>
                Waiting for{" "}
                <span className="font-semibold" style={{ color: "var(--text)" }}>
                    {gameData.currentPlayer?.name}
                </span>{" "}
                to take their turn...
                {timeRemaining !== null && (
                    <span
                        className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                            timeRemaining <= 5 ? "bg-red-100 text-red-600" : "bg-gray-100 text-gray-600"
                        }`}
                    >
                        {timeRemaining}s
                    </span>
                )}
            </div>
        );
    };

    const isTargetSelectionMode = !!pendingActionType && !coupTargetPlayerId;

    return (
        <div className="flex flex-col h-screen" style={{ background: "var(--bg)", color: "var(--text)" }}>
            {/* Header */}
            <div
                id="nav"
                className="flex items-center justify-between px-3 md:px-5 py-2 shrink-0"
                style={{ background: "var(--card-bg)", borderBottom: "1px solid var(--border)" }}
            >
                <Link
                    to="/"
                    className="text-xl md:text-2xl font-bold tracking-tight transition-colors"
                    style={{ color: "var(--text)" }}
                >
                    bluph
                </Link>
                <div className="flex items-center gap-1.5 md:gap-2">
                    <button
                        onClick={() => setShowFeed((prev) => !prev)}
                        className="md:hidden text-xs px-3 py-1 rounded-lg"
                        style={{
                            background: "var(--btn-bg)",
                            border: "1px solid var(--border)",
                            color: "var(--text-muted)",
                        }}
                    >
                        Chat
                    </button>
                    {gameData.ruleset === Ruleset.WAUKEGAN && (
                        <span
                            className="text-xs font-semibold px-2 py-0.5 rounded hidden sm:inline"
                            style={{
                                background: "rgba(168, 85, 247, 0.1)",
                                border: "1px solid rgba(168, 85, 247, 0.2)",
                                color: "#a855f7",
                            }}
                        >
                            Waukegan Rules
                        </span>
                    )}
                    <CopyCode code={gameData.code} />
                    <button
                        onClick={() => setShowRules(true)}
                        className="text-xs px-3 py-1 rounded-lg transition-all"
                        style={{
                            background: "var(--btn-bg)",
                            border: "1px solid var(--border)",
                            color: "var(--text-muted)",
                        }}
                    >
                        Rules
                    </button>
                    {gameData.hostPlayerId === playerData?.id ? (
                        <button
                            onClick={() => {
                                if (socket && gameData.code)
                                    socket.emit("end-game", { gameCode: gameData.code }, () => {
                                        clearAllData();
                                        navigate("/");
                                    });
                            }}
                            className="text-xs font-semibold px-3 py-1 rounded-lg transition-all"
                            style={{
                                background: "rgba(239, 68, 68, 0.1)",
                                border: "1px solid rgba(239, 68, 68, 0.2)",
                                color: "#ef4444",
                            }}
                        >
                            End Game
                        </button>
                    ) : (
                        <button
                            onClick={() => {
                                clearAllData();
                                navigate("/");
                            }}
                            className="text-xs px-3 py-1 rounded-lg transition-all"
                            style={{
                                background: "var(--btn-bg)",
                                border: "1px solid var(--border)",
                                color: "var(--text-muted)",
                            }}
                        >
                            Exit
                        </button>
                    )}
                </div>
            </div>

            <div className="flex h-full w-full overflow-hidden">
                {/* Action Feed */}
                <div
                    id="feed"
                    className={`flex-col overflow-hidden
                        ${showFeed ? "flex fixed inset-0 z-50" : "hidden md:flex md:w-64 md:relative md:inset-auto md:z-auto"}`}
                    style={{ background: "var(--card-bg)", borderRight: "1px solid var(--border)" }}
                >
                    <div
                        className="px-3 py-2 flex items-center justify-between"
                        style={{ borderBottom: "1px solid var(--border)" }}
                    >
                        <span
                            className="text-xs font-semibold uppercase tracking-widest"
                            style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}
                        >
                            Feed
                        </span>
                        <button
                            onClick={() => setShowFeed(false)}
                            className="md:hidden text-lg leading-none px-1"
                            style={{ color: "var(--text-faint)" }}
                        >
                            ✕
                        </button>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
                        {(() => {
                            const actionItems = [...gameData.actionHistory].map((a) => ({
                                kind: "action" as const,
                                ts: new Date(a.timestamp).getTime(),
                                data: a,
                            }));
                            const chatItems = chatMessages.map((m) => ({
                                kind: "chat" as const,
                                ts: new Date(m.timestamp).getTime(),
                                data: m,
                            }));
                            const merged = [...actionItems, ...chatItems].sort((a, b) => a.ts - b.ts).slice(-40);

                            if (merged.length === 0)
                                return (
                                    <div
                                        className="text-xs text-center py-4"
                                        style={{ color: "var(--text-very-faint)" }}
                                    >
                                        No activity yet
                                    </div>
                                );

                            const fmt = (ts: number) =>
                                new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

                            return merged.map((item, i) => {
                                if (item.kind === "action") {
                                    const action = item.data;
                                    const actorName = getPlayerName(action.playerId);
                                    const targetName = action.targetId ? getPlayerName(action.targetId) : "";
                                    const label = ACTION_HISTORY_LABELS[action.type];
                                    const colorClass = ACTION_COLORS[action.type];
                                    return (
                                        <div
                                            key={action.id ?? i}
                                            className={`text-xs text-gray-800 rounded-lg border-l-2 px-2 py-1.5 ${colorClass}`}
                                        >
                                            <div className="flex items-start justify-between gap-1">
                                                <span>
                                                    <span className="text-gray-900">{actorName}</span>{" "}
                                                    <span className="text-gray-600">{label}</span>
                                                    {targetName && (
                                                        <span className="text-gray-900"> {targetName}</span>
                                                    )}
                                                    {action.cardRevealed && (
                                                        <span className="text-gray-600 capitalize"> {action.cardRevealed}</span>
                                                    )}
                                                    {action.cardClaimed && action.type === ActionType.BLOCK_DECLARED && (
                                                        <span className="text-gray-600 capitalize"> {action.cardClaimed}</span>
                                                    )}
                                                </span>
                                                <span className="text-gray-400 shrink-0 mt-0.5">{fmt(item.ts)}</span>
                                            </div>
                                        </div>
                                    );
                                } else {
                                    const msg = item.data;
                                    const isMe = msg.playerId === myId;
                                    return (
                                        <div
                                            key={msg.id}
                                            className="text-xs rounded-lg border-l-2 px-2 py-1.5"
                                            style={{
                                                borderLeftColor: "var(--text-very-faint)",
                                                background: "var(--btn-bg)",
                                            }}
                                        >
                                            <div className="flex items-start justify-between gap-1">
                                                <span>
                                                    <span
                                                        className="font-bold"
                                                        style={{ color: isMe ? "var(--accent)" : "var(--text-muted)" }}
                                                    >
                                                        {msg.playerName}
                                                    </span>
                                                    <span style={{ color: "var(--text-faint)" }}>: </span>
                                                    <span style={{ color: "var(--text)" }}>{msg.text}</span>
                                                </span>
                                                <span
                                                    className="shrink-0 mt-0.5"
                                                    style={{ color: "var(--text-faint)" }}
                                                >
                                                    {fmt(item.ts)}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                }
                            });
                        })()}
                        <div ref={feedBottomRef} />
                    </div>
                    {/* Chat input */}
                    <div className="p-2 flex gap-1.5" style={{ borderTop: "1px solid var(--border)" }}>
                        <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && sendChat()}
                            placeholder="Message..."
                            maxLength={200}
                            className="flex-1 px-2 py-1 text-xs"
                        />
                        <button
                            onClick={sendChat}
                            disabled={!chatInput.trim()}
                            className="disabled:opacity-40 text-xs px-2 py-1 rounded-lg"
                            style={{
                                background: "var(--btn-bg)",
                                border: "1px solid var(--border)",
                                color: "var(--text-muted)",
                            }}
                        >
                            Send
                        </button>
                    </div>
                </div>

                <div className="flex flex-col w-full h-full overflow-hidden">
                    {/* Table */}
                    <div
                        id="table"
                        className="w-full relative flex items-center justify-center flex-1"
                        style={{ background: "var(--bg)" }}
                    >
                        <div
                            className="w-[90%] h-[90%] rounded-full border-8 shadow-2xl relative overflow-visible"
                            style={{
                                background: "var(--table)",
                                borderColor: "var(--table-accent)",
                            }}
                        >
                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                                {/* "bluph" text sits behind the piles */}
                                <div className="absolute text-[48px] font-bold" style={{ color: "var(--table-accent)", zIndex: 0 }}>
                                    bluph
                                </div>
                                {/* Piles centered on top of text */}
                                {phase !== GamePhase.WAITING && (
                                    <div style={{ position: "relative", zIndex: 1 }}>
                                        <CardPiles
                                            ref={cardPilesRef}
                                            deckCount={gameData.deck.length}
                                            discardCount={gameData.discardPileCount}
                                        />
                                    </div>
                                )}
                                {/* Last event text below */}
                                {(() => {
                                    const lastEvent = gameData.actionHistory[gameData.actionHistory.length - 1];
                                    if (!lastEvent && !pendingAction) return null;
                                    return (
                                        <div className="text-white text-xs bg-black/30 rounded-lg px-3 py-1.5 max-w-[70%] text-center leading-relaxed" style={{ position: "relative", zIndex: 1 }}>
                                            {lastEvent && (
                                                <span>
                                                    <span className="font-semibold">{getPlayerName(lastEvent.playerId)}</span>
                                                    {" "}{ACTION_HISTORY_LABELS[lastEvent.type]}
                                                    {lastEvent.targetId && (
                                                        <span> <span className="font-semibold">{getPlayerName(lastEvent.targetId)}</span></span>
                                                    )}
                                                    {lastEvent.cardRevealed && (
                                                        <span className="capitalize"> {lastEvent.cardRevealed}</span>
                                                    )}
                                                    {lastEvent.cardClaimed && lastEvent.type === ActionType.BLOCK_DECLARED && (
                                                        <span className="capitalize"> {lastEvent.cardClaimed}</span>
                                                    )}
                                                </span>
                                            )}
                                            {pendingAction && phase === GamePhase.BLOCK_PHASE && pendingAction.block && (
                                                <span className="block text-orange-300 mt-0.5">
                                                    → Blocked by {getPlayerName(pendingAction.block.blockerId)}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>

                            {gameData.players.map((player, index) => {
                                const isMe = player.id === myId;
                                const isCurrentTurnPlayer = player.id === gameData.currentPlayer?.id;
                                const isPlayerReady = phase === GamePhase.WAITING && player.isReady;
                                const isValidTarget = isTargetSelectionMode && !isMe && player.isAlive;
                                const faceUpCards = isMe ? ((player as PlayerState).cards ?? []) : null;
                                const cardCount = faceUpCards ? faceUpCards.length : ((player as any).cardCount ?? 0);
                                const position = getPlayerPosition(index, gameData.players.length);

                                const renderCards = () => {
                                    if (faceUpCards && faceUpCards.length > 0) {
                                        return faceUpCards.map((card, i) => (
                                            <GameCard
                                                key={card.id}
                                                cardType={card.type}
                                                style={hiddenPlayerCards.has(`${player.id}-${i}`) ? { opacity: 0 } : undefined}
                                            />
                                        ));
                                    }
                                    if (cardCount === 0) {
                                        return <GameCard empty />;
                                    }
                                    return Array.from({ length: cardCount }).map((_, i) => (
                                        <GameCard
                                            key={i}
                                            faceDown
                                            style={hiddenPlayerCards.has(`${player.id}-${i}`) ? { opacity: 0 } : undefined}
                                        />
                                    ));
                                };

                                return (
                                    <div
                                        key={player.id || index}
                                        ref={(el) => { if (el) playerRefs.current.set(player.id, el); }}
                                        style={position}
                                        className="absolute z-10"
                                        onClick={() => isValidTarget && handleTargetClick(player.id)}
                                    >
                                        <div
                                            className={`flex items-center gap-2 ${!player.isAlive ? "opacity-40" : ""} ${isValidTarget ? "cursor-pointer" : ""}`}
                                        >
                                            <div className="flex flex-col items-center gap-2">
                                                <div
                                                    className={`
                                                        w-12 h-12 rounded-full flex items-center justify-center text-white text-sm shadow-lg transition-all
                                                        ${isMe ? "bg-blue-500 ring-4 ring-blue-300" : "bg-gray-600"}
                                                        ${isCurrentTurnPlayer && phase === GamePhase.PLAYING ? "ring-4 ring-yellow-400" : ""}
                                                        ${isPlayerReady ? "ring-4 ring-green-400" : ""}
                                                        ${isValidTarget ? "ring-4 ring-red-400 scale-110 bg-red-600" : ""}
                                                    `}
                                                >
                                                    {player.name.charAt(0).toUpperCase()}
                                                </div>

                                                <div className="flex flex-col items-center gap-1">
                                                    <div
                                                        className={`px-2 py-0.5 rounded-full text-xs font-medium shadow-md whitespace-nowrap ${isMe ? "bg-blue-100 text-blue-800" : "bg-gray-100 text-gray-800"} ${!player.isAlive ? "line-through" : ""}`}
                                                    >
                                                        {player.name}
                                                        {player.id === gameData.hostPlayerId && " 👑"}
                                                        {isMe && " (You)"}
                                                    </div>
                                                    <div className="text-xs text-yellow-400 font-semibold">
                                                        {player.coins} coins
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex gap-1">{renderCards()}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Actions bar */}
                    <div
                        ref={actionBarRef}
                        id="actions"
                        className="shrink-0"
                        style={{ background: "var(--card-bg)", borderTop: "1px solid var(--border)" }}
                    >
                        {renderActionBar()}
                    </div>
                </div>
            </div>

            {/* Card animations */}
            <CardAnimationLayer
                animations={animations}
                onComplete={completeAnimation}
                playerRefs={playerRefs}
                cardPilesRef={cardPilesRef}

            />

            {/* Rules Modal */}
            {showRules && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: "rgba(0,0,0,0.4)" }}
                    onClick={() => setShowRules(false)}
                >
                    <div
                        className="w-full max-w-lg max-h-[80vh] overflow-y-auto rounded-xl p-6 flex flex-col gap-5"
                        style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between">
                            <p
                                className="text-xs uppercase tracking-widest font-semibold"
                                style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}
                            >
                                Rules
                            </p>
                            <button
                                onClick={() => setShowRules(false)}
                                className="text-sm px-2 py-0.5 rounded"
                                style={{ color: "var(--text-faint)" }}
                            >
                                Close
                            </button>
                        </div>
                        <div className="flex flex-col gap-2.5">
                            {[
                                { name: "Income", desc: "Take 1 coin. Cannot be blocked or challenged." },
                                { name: "Foreign Aid", desc: "Take 2 coins. Can be blocked by the Duke." },
                                {
                                    name: "Coup",
                                    desc: "Pay 7 coins to eliminate one of a player's influence cards. Mandatory at 10+ coins.",
                                },
                                { name: "Tax (Duke)", desc: "Take 3 coins. Can be challenged." },
                                {
                                    name: "Steal (Captain)",
                                    desc: "Take 2 coins from another player. Can be blocked by Ambassador or Captain. Can be challenged.",
                                },
                                {
                                    name: "Assassinate (Assassin)",
                                    desc: "Pay 3 coins to eliminate one of a target's influence cards. Can be blocked by Contessa. Can be challenged.",
                                },
                                {
                                    name: "Exchange (Ambassador)",
                                    desc: EXCHANGE_DESC,
                                },
                                {
                                    name: "Block (Contessa)",
                                    desc: "Block an assassination attempt against you. Can be challenged.",
                                },
                            ].map((a) => (
                                <div key={a.name} className="flex items-start gap-3">
                                    <span
                                        className="font-medium text-sm whitespace-nowrap w-36 shrink-0"
                                        style={{ color: "var(--text)" }}
                                    >
                                        {a.name}
                                    </span>
                                    <span className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                        {a.desc}
                                    </span>
                                </div>
                            ))}
                        </div>
                        {gameData.ruleset === Ruleset.WAUKEGAN && (
                            <>
                                <hr style={{ borderColor: "var(--border)" }} />
                                <p
                                    className="text-xs uppercase tracking-widest font-semibold"
                                    style={{ color: "#a855f7", letterSpacing: "0.08em" }}
                                >
                                    Waukegan Rules
                                </p>
                                <div className="flex flex-col gap-2.5">
                                    {[
                                        {
                                            name: "Coin Cap",
                                            desc: "Maximum 12 coins. Income and Foreign Aid are blocked at 10+. No forced Coup.",
                                        },
                                        {
                                            name: "Double Claims",
                                            desc: "Claim two of the same card for a powered-up effect. Challenger must prove you hold both.",
                                        },
                                        { name: "Double Duke", desc: "Take 5 coins instead of 3." },
                                        { name: "Double Captain", desc: "Steal 3 coins. Cannot be blocked." },
                                        { name: "Double Ambassador", desc: "Draw 3 cards from the deck instead of 2." },
                                        {
                                            name: "Double Assassin",
                                            desc: "Target cannot block with a single Contessa. Requires Double Contessa to block.",
                                        },
                                        {
                                            name: "Double Contessa",
                                            desc: "Redirect an assassination to another player instead of blocking.",
                                        },
                                        {
                                            name: "Targeted Coup",
                                            desc: "Choose a specific card type to remove. If the target has it, it's eliminated. If not, your 7 coins are wasted.",
                                        },
                                        {
                                            name: "Dylan's Gambit",
                                            desc: "Bluff a Contessa block and get caught? Lose all influence cards. Instant elimination.",
                                        },
                                    ].map((r) => (
                                        <div key={r.name} className="flex items-start gap-3">
                                            <span
                                                className="font-medium text-sm whitespace-nowrap w-36 shrink-0"
                                                style={{ color: "#a855f7" }}
                                            >
                                                {r.name}
                                            </span>
                                            <span
                                                className="text-sm leading-relaxed"
                                                style={{ color: "var(--text-muted)" }}
                                            >
                                                {r.desc}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
