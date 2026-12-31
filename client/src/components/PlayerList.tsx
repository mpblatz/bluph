import type { GameState } from "../../../server/shared/types";
import { modeOf } from "../lib/modes";

export default function PlayerList({ game, showMode }: { game: GameState; showMode?: boolean }) {
    return (
        <div>
            <div className="flex justify-between gap-3 text-sm" style={{ color: "var(--text-muted)" }}>
                <h2>
                    Players ({game.players.length} of {game.maxPlayers})
                </h2>
                {showMode && <p>{modeOf(game.ruleset).label} rules</p>}
            </div>
            <ul className="mt-2 flex flex-col gap-1">
                {game.players.map((player) => {
                    const isHost = game.hostPlayerId === player.id;
                    const status = isHost ? "Host" : player.isReady ? "Ready" : "Not ready";
                    const color = isHost ? "var(--accent-text)" : player.isReady ? "var(--ready)" : "var(--text-muted)";
                    return (
                        <li
                            key={player.id}
                            className="flex items-center justify-between gap-3 rounded-lg px-3 min-h-9"
                            style={{ background: "var(--divider)" }}
                        >
                            <span className="min-w-0 truncate">{player.name}</span>
                            <span className="text-sm shrink-0" style={{ color }}>
                                {status}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
