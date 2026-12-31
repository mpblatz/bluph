import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useSocket } from "../hooks/useSocket";
import { GamePhase, type GameState, type PlayerState, type PublicPlayerState } from "../../../server/shared/types";
import { Check } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useGame } from "../context/GameContext";
import CopyCode from "../components/CopyCode";
import ModeNote from "../components/ModeNote";
import NameField from "../components/NameField";
import PlayerList from "../components/PlayerList";
import SetupPanel from "../components/SetupPanel";
import { isGameGone, SERVER_UNREACHABLE } from "../lib/session";

const JOIN_ERRORS: Record<string, string> = {
    "Game not found": "No game has that code. Check it with your host.",
    "Cannot join game": "That game is full or has already started.",
};

export default function JoinPage() {
    const navigate = useNavigate();
    const { socket } = useSocket(
        import.meta.env.VITE_SERVER_URL || `http://localhost:${import.meta.env.VITE_SERVER_PORT || 8003}`,
    );
    const [name, setName] = useState<string>("");
    const [face, setFace] = useState<number | null>(null);
    const [gameCode, setGameCode] = useState<string>("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const codeRef = useRef<HTMLInputElement>(null);
    const { gameData, playerData, setPlayerData, setGameData, clearAllData } = useGame();
    const location = useLocation();
    // "Join Game" on the home screen always means a new code, even with a game still saved.
    const [enteringCode, setEnteringCode] = useState(location.state?.enterCode === true);
    const savedGame = useRef(
        !enteringCode && gameData?.code && playerData
            ? { gameCode: gameData.code, playerId: playerData.id, token: playerData.token }
            : null,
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
        const code = gameCode.trim();
        if (!socket || !name.trim() || face === null || !code || busy) return;
        setBusy(true);
        setError("");
        socket
            .timeout(8000)
            .emit(
                "join-game",
                { playerName: name.trim(), face, gameCode: code },
                (
                    timedOut: Error | null,
                    response?: { success: boolean; error?: string; gameState: GameState; playerState: PlayerState },
                ) => {
                    setBusy(false);
                    if (timedOut || !response?.success) {
                        setError(JOIN_ERRORS[response?.error ?? ""] ?? SERVER_UNREACHABLE);
                        codeRef.current?.focus();
                        return;
                    }
                    setGameData(response.gameState);
                    setPlayerData(response.playerState);
                    setEnteringCode(false);
                    navigate("/join", { replace: true });
                },
            );
    };

    if (!enteringCode && gameData?.code) {
        const amReady = gameData.players.find((p) => p.id === playerData?.id)?.isReady ?? false;
        const toggleReady = () => {
            socket?.emit("ready-up", { ready: !amReady }, (res: { success: boolean }) => {
                if (!res.success) console.error("Failed to toggle ready");
            });
        };
        return (
            <SetupPanel cards={gameData.players.length}>
                <h1 className="text-xl text-center">You're in</h1>
                <CopyCode code={gameData.code} />
                <ModeNote ruleset={gameData.ruleset} />
                <PlayerList game={gameData} />
                <div>
                    <button
                        type="button"
                        onClick={toggleReady}
                        aria-pressed={amReady}
                        className="primary-button flex items-center justify-center gap-2"
                        style={amReady ? { background: "var(--ready)" } : undefined}
                    >
                        {amReady && <Check size={18} aria-hidden="true" />}
                        {amReady ? "Ready" : "Ready Up"}
                    </button>
                    <p role="status" className="mt-2 text-sm text-center" style={{ color: "var(--text-muted)" }}>
                        {amReady ? "Waiting for the host to start." : "The host can start once everyone's ready."}
                    </p>
                </div>
            </SetupPanel>
        );
    }

    return (
        <SetupPanel cards={2}>
            <h1 className="text-xl">Join a game</h1>
            <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    joinGame();
                }}
            >
                <NameField name={name} onNameChange={setName} face={face} onFaceChange={setFace} />
                <div className="flex flex-col gap-1.5 text-sm">
                    <label htmlFor="game-code">Game code</label>
                    <input
                        id="game-code"
                        ref={codeRef}
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={gameCode}
                        onChange={(e: ChangeEvent<HTMLInputElement>) => {
                            setGameCode(e.target.value.toUpperCase());
                            setError("");
                        }}
                        aria-invalid={error !== ""}
                        aria-describedby={error ? "join-error" : undefined}
                        className="field tracking-widest"
                        style={error ? { borderColor: "var(--error)" } : undefined}
                    />
                    {error && (
                        <p id="join-error" role="alert" style={{ color: "var(--error)" }}>
                            {error}
                        </p>
                    )}
                </div>
                <button
                    type="submit"
                    disabled={!name.trim() || face === null || !gameCode.trim() || busy}
                    className="primary-button"
                >
                    {busy ? "Joining..." : "Join Game"}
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
