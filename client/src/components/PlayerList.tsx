import { Plus, X } from "lucide-react";
import type { GameState } from "../../../server/shared/types";
import Face from "./Face";
import { modeOf } from "../lib/modes";

interface PlayerListProps {
    game: GameState;
    showMode?: boolean;
    /** Only the host gets these. */
    onAddBot?: () => void;
    onRemoveBot?: (botId: string) => void;
}

export default function PlayerList({ game, showMode, onAddBot, onRemoveBot }: PlayerListProps) {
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
                    const status = isHost ? "Host" : player.isBot ? "AI" : player.isReady ? "Ready" : "Not ready";
                    const color =
                        isHost || player.isBot
                            ? "var(--accent-text)"
                            : player.isReady
                              ? "var(--ready)"
                              : "var(--text-muted)";
                    return (
                        <li
                            key={player.id}
                            className="flex items-center gap-2.5 rounded-xl pl-1.5 pr-3 h-11"
                            style={{ background: "var(--divider)" }}
                        >
                            <Face face={player.face} className="w-8 h-8" />
                            <span className="truncate flex-1">{player.name}</span>
                            <span className="text-sm shrink-0" style={{ color }}>
                                {status}
                            </span>
                            {player.isBot && onRemoveBot && (
                                <button
                                    type="button"
                                    onClick={() => onRemoveBot(player.id)}
                                    aria-label={`Remove ${player.name}`}
                                    className="w-11 h-11 -ml-2 -mr-3 shrink-0 rounded-xl flex items-center justify-center hover:bg-(--divider)"
                                >
                                    <X size={16} aria-hidden="true" />
                                </button>
                            )}
                        </li>
                    );
                })}
                {onAddBot && game.players.length < game.maxPlayers && (
                    <li>
                        <button
                            type="button"
                            onClick={onAddBot}
                            className="w-full h-11 pl-1.5 pr-3 rounded-xl border-2 border-dashed border-(--text)/30 flex items-center gap-2.5 hover:bg-(--divider)"
                        >
                            {/* Same width as a face, less the border, so the text lines up with the names. */}
                            <span className="w-7.5 flex justify-center">
                                <Plus size={18} aria-hidden="true" />
                            </span>
                            Add an AI player
                        </button>
                    </li>
                )}
            </ul>
        </div>
    );
}
