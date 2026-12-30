import { useEffect, useState, type ChangeEvent } from "react";
import { useSocket } from "../hooks/useSocket";
import type { GameState, PlayerState, PublicPlayerState } from "../../../server/shared/types";
import { Link, useNavigate } from "react-router-dom";
import { useGame } from "../context/GameContext";
import CopyCode from "../components/CopyCode";
import { WAUKEGAN_SUMMARY } from "../lib/rules";


export default function CreatePage() {
    const navigate = useNavigate();
    const { socket } = useSocket(import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`);
    const [name, setName] = useState<string>("");
    const [gameCode, setGameCode] = useState<string>("");
    const [ruleset, setRuleset] = useState<string>("standard");
    const { gameData, setPlayerData, setGameData, clearAllData } = useGame();

    useEffect(() => {
        clearAllData();
    }, []);

    useEffect(() => {
        if (!socket) return;

        socket.on("player-joined", (data: { _gamePlayer: PublicPlayerState; gameState: GameState }) => {
            setGameData(data.gameState);
        });

        socket.on("game-state-update", (data: { gameState: GameState }) => {
            setGameData(data.gameState);
        });

        socket.on("game-started", (data: GameState) => {
            setGameData(data);
            navigate("/game");
        });

        return () => {
            socket.off("player-joined");
            socket.off("game-state-update");
            socket.off("game-started");
        };
    }, [socket]);

    const createGame = () => {
        if (!socket || !name) return;
        socket.emit(
            "create-game",
            { playerName: name, ruleset },
            (response: { success: boolean; gameCode: string; gameState: GameState; playerState: PlayerState }) => {
                setGameCode(response.gameCode);
                setGameData(response.gameState);
                setPlayerData(response.playerState);
            },
        );
    };

    const startGame = () => {
        if (!socket) return;
        socket.emit("start-game", { gameCode: gameCode }, (response: { success: boolean }) => {
            if (!response.success) console.error("Failed to start game");
        });
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center" style={{ background: "var(--bg)", color: "var(--text)" }}>
            <div className="flex flex-col items-center gap-8 w-80">
                <div className="flex items-center gap-3">
                    <Link
                        to="/"
                        className="text-4xl font-bold tracking-tight transition-colors"
                        style={{ color: "var(--text)" }}
                    >
                        bluph
                    </Link>
                </div>

                {gameCode ? (
                    <>
                        <div
                            className="w-full rounded-xl p-5 flex flex-col gap-4"
                            style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                        >
                            <CopyCode code={gameData?.code ?? gameCode} size="lg" />

                            <hr style={{ borderColor: "var(--border)" }} />

                            <div className="flex flex-col gap-1.5">
                                <p className="text-xs uppercase tracking-widest" style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}>Players</p>
                                {gameData?.players?.map((player, index) => (
                                    <div
                                        key={player.id || index}
                                        className="flex items-center justify-between rounded-lg px-3 py-2 text-sm"
                                        style={{ background: "var(--btn-bg)", border: "1px solid var(--border)" }}
                                    >
                                        <span style={{ color: "var(--text)" }}>{player.name}</span>
                                        <span className="flex items-center gap-2">
                                            {gameData.hostPlayerId === player.id ? (
                                                <span className="text-xs font-medium" style={{ color: "var(--accent)" }}>host</span>
                                            ) : player.isReady ? (
                                                <span className="text-xs font-medium text-green-500">ready</span>
                                            ) : (
                                                <span className="text-xs font-medium" style={{ color: "var(--text-faint)" }}>not ready</span>
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {(() => {
                            const nonHostPlayers = gameData?.players?.filter((p) => p.id !== gameData.hostPlayerId) ?? [];
                            const allReady = nonHostPlayers.length > 0 && nonHostPlayers.every((p) => p.isReady);
                            return (
                                <button
                                    onClick={startGame}
                                    disabled={!allReady}
                                    className="w-full font-semibold py-2.5 rounded-lg transition-all text-sm disabled:opacity-40"
                                    style={{
                                        background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                                        border: "1px solid color-mix(in srgb, var(--accent) 24%, transparent)",
                                        color: "var(--accent)",
                                    }}
                                >
                                    Start Game
                                </button>
                            );
                        })()}
                    </>
                ) : (
                    <div
                        className="w-full rounded-xl p-5 flex flex-col gap-3"
                        style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                    >
                        <p className="text-xs uppercase tracking-widest" style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}>Create a new game</p>
                        <input
                            type="text"
                            value={name}
                            onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && createGame()}
                            placeholder="Your name"
                            className="px-3 py-2 text-sm"
                        />
                        <div className="flex rounded-lg overflow-hidden" style={{ border: "1px solid var(--border)" }}>
                            <button
                                type="button"
                                onClick={() => setRuleset("standard")}
                                className="flex-1 py-2 text-xs font-semibold transition-all"
                                style={{
                                    background: ruleset === "standard" ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "var(--btn-bg)",
                                    color: ruleset === "standard" ? "var(--accent)" : "var(--text-faint)",
                                }}
                            >
                                Standard
                            </button>
                            <button
                                type="button"
                                onClick={() => setRuleset("waukegan")}
                                className="flex-1 py-2 text-xs font-semibold transition-all"
                                style={{
                                    background: ruleset === "waukegan" ? "rgba(168, 85, 247, 0.12)" : "var(--btn-bg)",
                                    color: ruleset === "waukegan" ? "#a855f7" : "var(--text-faint)",
                                }}
                            >
                                Waukegan (house rules)
                            </button>
                        </div>
                        {ruleset === "waukegan" && (
                            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                {WAUKEGAN_SUMMARY}
                            </p>
                        )}
                        <button
                            onClick={createGame}
                            disabled={!name.trim()}
                            className="font-semibold py-2.5 rounded-lg disabled:opacity-40 transition-all text-sm"
                            style={{
                                background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                                border: "1px solid color-mix(in srgb, var(--accent) 24%, transparent)",
                                color: "var(--accent)",
                            }}
                        >
                            Create Game
                        </button>
                        <Link
                            to="/"
                            className="text-center text-xs transition-colors"
                            style={{ color: "var(--text-faint)" }}
                        >
                            Back
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
