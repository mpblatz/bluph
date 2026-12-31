import { useEffect, useState } from "react";
import { useSocket } from "../hooks/useSocket";
import type { GameState, PlayerState, PublicPlayerState } from "../../../server/shared/types";
import { Link, useNavigate } from "react-router-dom";
import { useGame } from "../context/GameContext";
import CopyCode from "../components/CopyCode";
import ModePicker from "../components/ModePicker";
import NameField from "../components/NameField";
import PlayerList from "../components/PlayerList";
import SetupPanel from "../components/SetupPanel";
import { SERVER_UNREACHABLE } from "../lib/session";

export default function CreatePage() {
    const navigate = useNavigate();
    const { socket } = useSocket(
        import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`,
    );
    const [name, setName] = useState<string>("");
    const [face, setFace] = useState<number | null>(null);
    const [gameCode, setGameCode] = useState<string>("");
    const [ruleset, setRuleset] = useState("standard");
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
        if (!socket || !name.trim() || face === null || busy) return;
        setBusy(true);
        setError("");
        socket
            .timeout(8000)
            .emit(
                "create-game",
                { playerName: name.trim(), face, ruleset },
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

    const changeBots = (event: "add-bot" | "remove-bot", data: object) => {
        setError("");
        socket
            ?.timeout(8000)
            .emit(event, data, (timedOut: Error | null, response?: { success: boolean; error?: string }) => {
                if (timedOut) setError(SERVER_UNREACHABLE);
                else if (!response?.success) setError(response?.error ?? SERVER_UNREACHABLE);
            });
    };
    const addBot = () => changeBots("add-bot", {});
    const removeBot = (botId: string) => changeBots("remove-bot", { botId });

    if (gameCode && gameData) {
        const guests = gameData.players.filter((p) => p.id !== gameData.hostPlayerId);
        const allReady = guests.length > 0 && guests.every((p) => p.isReady);
        return (
            <SetupPanel cards={gameData.players.length}>
                <h1 className="text-xl text-center">Share this code with friends</h1>
                <CopyCode code={gameData.code} />
                <PlayerList game={gameData} showMode onAddBot={addBot} onRemoveBot={removeBot} />
                {error && (
                    <p role="alert" className="text-sm" style={{ color: "var(--error)" }}>
                        {error}
                    </p>
                )}
                <div>
                    <button type="button" onClick={startGame} disabled={!allReady} className="primary-button">
                        Start Game
                    </button>
                    <p role="status" className="mt-2 text-sm text-center" style={{ color: "var(--text-muted)" }}>
                        {guests.length === 0
                            ? "Share the code or add an AI player to start."
                            : allReady
                              ? "Everyone's ready."
                              : "Waiting for everyone to ready up."}
                    </p>
                </div>
            </SetupPanel>
        );
    }

    return (
        <SetupPanel cards={0}>
            <h1 className="text-xl">Create a game</h1>
            <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    createGame();
                }}
            >
                <NameField name={name} onNameChange={setName} face={face} onFaceChange={setFace} />
                <ModePicker legend="Pick your style" value={ruleset} onChange={setRuleset} />
                {error && (
                    <p role="alert" className="text-sm" style={{ color: "var(--error)" }}>
                        {error}
                    </p>
                )}
                <button type="submit" disabled={!name.trim() || face === null || busy} className="primary-button">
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
