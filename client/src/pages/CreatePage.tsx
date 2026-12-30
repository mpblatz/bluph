import { useEffect, useState, type ChangeEvent } from "react";
import { useSocket } from "../hooks/useSocket";
import type { GameState, PlayerState, PublicPlayerState } from "../../../server/shared/types";
import { Link, useNavigate } from "react-router-dom";
import { useGame } from "../context/GameContext";
import CopyCode from "../components/CopyCode";
import PlayerList from "../components/PlayerList";
import SetupPanel from "../components/SetupPanel";
import { WAUKEGAN_SUMMARY } from "../lib/rules";
import { SERVER_UNREACHABLE } from "../lib/session";

const RULESETS = [
    { id: "standard", label: "Standard", activeStyle: { background: "var(--accent)", color: "var(--on-accent)" } },
    { id: "waukegan", label: "Waukegan (house rules)", activeStyle: { background: "var(--waukegan)", color: "#fff" } },
];


export default function CreatePage() {
    const navigate = useNavigate();
    const { socket } = useSocket(import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`);
    const [name, setName] = useState<string>("");
    const [gameCode, setGameCode] = useState<string>("");
    const [ruleset, setRuleset] = useState<string>("standard");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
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
        if (!socket || !name.trim() || busy) return;
        setBusy(true);
        setError("");
        socket.timeout(8000).emit(
            "create-game",
            { playerName: name.trim(), ruleset },
            (
                timedOut: Error | null,
                response?: { success: boolean; gameCode: string; gameState: GameState; playerState: PlayerState },
            ) => {
                setBusy(false);
                if (timedOut || !response?.success) {
                    setError(SERVER_UNREACHABLE);
                    return;
                }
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

    if (gameCode && gameData) {
        const guests = gameData.players.filter((p) => p.id !== gameData.hostPlayerId);
        const allReady = guests.length > 0 && guests.every((p) => p.isReady);
        return (
            <SetupPanel cards={gameData.players.length}>
                <h1 className="text-xl text-center">Share this code with friends</h1>
                <CopyCode code={gameData.code} size="lg" />
                <PlayerList game={gameData} />
                <div>
                    <button type="button" onClick={startGame} disabled={!allReady} className="primary-button">
                        Start Game
                    </button>
                    <p role="status" className="mt-2 text-sm text-center" style={{ color: "var(--text-muted)" }}>
                        {guests.length === 0
                            ? "You need at least one more player."
                            : allReady
                              ? "Everyone's ready."
                              : "Waiting for everyone to ready up."}
                    </p>
                </div>
            </SetupPanel>
        );
    }

    return (
        <SetupPanel cards={2}>
            <h1 className="text-xl">Create a game</h1>
            <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    createGame();
                }}
            >
                <label className="flex flex-col gap-1.5 text-sm">
                    Your name
                    <input
                        type="text"
                        autoComplete="nickname"
                        value={name}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
                        className="field"
                    />
                </label>
                <fieldset>
                    <legend className="text-sm mb-1.5">Rules</legend>
                    <div className="flex gap-2">
                        {RULESETS.map((r) => (
                            <label
                                key={r.id}
                                className="flex-auto min-h-11 px-3 flex items-center justify-center text-center text-sm rounded-lg cursor-pointer transition-colors has-focus-visible:outline-2 outline-offset-2"
                                style={ruleset === r.id ? r.activeStyle : { background: "var(--divider)" }}
                            >
                                <input
                                    type="radio"
                                    name="ruleset"
                                    value={r.id}
                                    checked={ruleset === r.id}
                                    onChange={() => setRuleset(r.id)}
                                    className="sr-only"
                                />
                                {r.label}
                            </label>
                        ))}
                    </div>
                    {ruleset === "waukegan" && (
                        <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                            {WAUKEGAN_SUMMARY}
                        </p>
                    )}
                </fieldset>
                {error && (
                    <p role="alert" className="text-sm" style={{ color: "var(--error)" }}>
                        {error}
                    </p>
                )}
                <button type="submit" disabled={!name.trim() || busy} className="primary-button">
                    {busy ? "Creating..." : "Create Game"}
                </button>
            </form>
            <Link
                to="/"
                className="self-center min-h-11 px-4 -my-2 inline-flex items-center text-sm underline underline-offset-4"
            >
                Back
            </Link>
        </SetupPanel>
    );
}
