import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useSocket } from "../hooks/useSocket";
import { GamePhase, type GameState, type PlayerState, type PublicPlayerState } from "../../../server/shared/types";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useGame } from "../context/GameContext";
import CopyCode from "../components/CopyCode";
import { isGameGone } from "../lib/session";


export default function JoinPage() {
    const navigate = useNavigate();
    const { socket } = useSocket(import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`);
    const [name, setName] = useState<string>("");
    const [gameCode, setGameCode] = useState<string>("");
    const { gameData, playerData, setPlayerData, setGameData, clearAllData } = useGame();
    const location = useLocation();
    // "Join Game" on the home screen always means a new code, even with a game still saved.
    const [enteringCode, setEnteringCode] = useState(location.state?.enterCode === true);
    const savedGame = useRef(
        !enteringCode && gameData?.code && playerData ? { gameCode: gameData.code, playerId: playerData.id } : null,
    );

    useEffect(() => {
        if (!socket) return;

        // A saved lobby may be stale: rejoin it if it still exists, otherwise ask for a code.
        if (savedGame.current) {
            socket.emit(
                "reconnect-to-game",
                savedGame.current,
                (response: { success: boolean; error?: string; gameState: GameState }) => {
                    if (response.success) {
                        setGameData(response.gameState);
                        if (response.gameState.phase !== GamePhase.WAITING) navigate("/game");
                    } else if (isGameGone(response.error)) {
                        clearAllData();
                    }
                },
            );
        }

        socket.on("player-joined", (data: { gameState: GameState; _playerState: PublicPlayerState }) => {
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

    const joinGame = () => {
        if (!socket || !name || !gameCode) return;
        socket.emit(
            "join-game",
            { playerName: name, gameCode: gameCode },
            (response: { success: boolean; gameCode: string; gameState: GameState; playerState: PlayerState }) => {
                if (response.success) {
                    setGameData(response.gameState);
                    setPlayerData(response.playerState);
                    setEnteringCode(false);
                    navigate("/join", { replace: true });
                } else {
                    setGameCode("");
                    console.log("Failed to join game");
                }
            },
        );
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

                {!enteringCode && gameData?.code ? (
                    <>
                        <div
                            className="w-full rounded-xl p-5 flex flex-col gap-4"
                            style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                        >
                            <CopyCode code={gameData.code} size="lg" />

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

                            {(() => {
                                const myPlayer = gameData?.players?.find((p) => p.id === playerData?.id);
                                const amReady = myPlayer?.isReady ?? false;
                                const toggleReady = () => {
                                    if (!socket) return;
                                    socket.emit("ready-up", { ready: !amReady }, (res: { success: boolean }) => {
                                        if (!res.success) console.error("Failed to toggle ready");
                                    });
                                };
                                return (
                                    <button
                                        onClick={toggleReady}
                                        className="w-full font-semibold py-2.5 rounded-lg transition-all text-sm"
                                        style={{
                                            background: amReady
                                                ? "color-mix(in srgb, #22c55e 16%, transparent)"
                                                : "var(--btn-bg)",
                                            border: amReady
                                                ? "1px solid color-mix(in srgb, #22c55e 40%, transparent)"
                                                : "1px solid var(--border)",
                                            color: amReady ? "#22c55e" : "var(--text-muted)",
                                        }}
                                    >
                                        {amReady ? "Ready" : "Ready Up"}
                                    </button>
                                );
                            })()}
                        </div>
                    </>
                ) : (
                    <div
                        className="w-full rounded-xl p-5 flex flex-col gap-3"
                        style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                    >
                        <p className="text-xs uppercase tracking-widest" style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}>Join a game</p>
                        <input
                            type="text"
                            value={name}
                            onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                            placeholder="Your name"
                            className="px-3 py-2 text-sm"
                        />
                        <input
                            type="text"
                            value={gameCode}
                            onChange={(e: ChangeEvent<HTMLInputElement>) => setGameCode(e.target.value.toUpperCase())}
                            onKeyDown={(e) => e.key === "Enter" && joinGame()}
                            placeholder="Game code"
                            className="px-3 py-2 text-sm font-mono tracking-widest uppercase"
                        />
                        <button
                            onClick={joinGame}
                            disabled={!name.trim() || !gameCode.trim()}
                            className="font-semibold py-2.5 rounded-lg disabled:opacity-40 transition-all text-sm"
                            style={{
                                background: "color-mix(in srgb, var(--accent) 12%, transparent)",
                                border: "1px solid color-mix(in srgb, var(--accent) 24%, transparent)",
                                color: "var(--accent)",
                            }}
                        >
                            Join Game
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
