import type { Ref } from "react";
import { Coins, WifiOff } from "lucide-react";
import { motion } from "framer-motion";
import { GamePhase, type Card, type GameState, type PlayerState } from "../../../server/shared/types";
import { capitalize, coinText, possessive } from "../lib/describe";
import GameCard from "./GameCard";

type Player = GameState["players"][number];

interface SeatProps {
    player: Player;
    game: GameState;
    isMe: boolean;
    /** Making the claim, the block or the turn right now. */
    isActing: boolean;
    /** On the receiving end of the current claim. */
    isTargeted: boolean;
    onPick?: () => void;
    /** Filters the feed to this player. Targeting takes the click first. */
    onShowMoves?: () => void;
    showingMoves: boolean;
    isCardHidden: (index: number) => boolean;
    seatRef: Ref<HTMLDivElement>;
}

/** A lost card shows at its owner's seat until the discard pile is shuffled back in. */
function RevealedCard({ card, size }: { card: Card; size: "hand" | "mini" }) {
    return (
        <motion.div initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: 0.4, ease: "easeOut" }}>
            <GameCard cardType={card.type} size={size} className="opacity-50" />
        </motion.div>
    );
}

export default function Seat(props: SeatProps) {
    const { player, game, isMe, isActing, isTargeted, onPick, onShowMoves, showingMoves, isCardHidden, seatRef } =
        props;
    const waiting = game.phase === GamePhase.WAITING;
    const isHost = player.id === game.hostPlayerId;
    const revealed = player.revealedCards ?? [];
    const cards = isMe ? ((player as PlayerState).cards ?? []) : null;
    const hiddenCount = "cardCount" in player ? player.cardCount : 0;
    // Lost cards that have since been shuffled back in leave an empty place.
    const gaps = waiting ? 0 : Math.max(0, 2 - (cards ? cards.length : hiddenCount) - revealed.length);
    const size = isMe ? "hand" : "mini";

    const lost = revealed.map((c) => capitalize(c.type)).join(", ");
    const status = player.hasLeft
        ? "Left"
        : !player.isConnected
          ? "Disconnected"
          : waiting
            ? isHost
                ? "Host"
                : player.isReady
                  ? "Ready"
                  : "Not ready"
            : !player.isAlive
              ? "Out"
              : isActing
                ? "Up now"
                : isTargeted
                  ? "Targeted"
                  : "";

    return (
        <div
            ref={seatRef}
            className={`panel relative rounded-2xl flex items-center min-w-0 shadow-md ${isMe ? "gap-4 p-3 snug:gap-2 snug:p-2" : "gap-2 p-2 snug:p-1.5"}`}
            style={{
                outline: isActing
                    ? "4px solid var(--brass)"
                    : isTargeted || onPick
                      ? "3px dashed var(--brass)"
                      : undefined,
                outlineOffset: 2,
            }}
        >
            <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 text-sm">
                    <span
                        className={`truncate ${player.isAlive ? "" : "line-through"}`}
                        style={{ color: showingMoves ? "var(--accent-text)" : undefined }}
                    >
                        {isMe ? "You" : player.name}
                    </span>
                    {isHost && !waiting && (
                        <span className="shrink-0 text-xs" style={{ color: "var(--text-muted)" }}>
                            Host
                        </span>
                    )}
                </div>
                {!waiting && (
                    <div className="flex items-center gap-1 text-sm whitespace-nowrap tabular-nums">
                        <Coins size={14} className="shrink-0" aria-hidden="true" color="var(--accent-text)" />
                        {coinText(player.coins)}
                    </div>
                )}
                {(status || lost) && (
                    <div
                        className={`text-xs leading-tight ${isMe ? "" : "truncate"}`}
                        title={lost && `Lost ${lost}`}
                        style={{ color: "var(--text-muted)" }}
                    >
                        {status && (
                            <span
                                className="inline-flex items-center gap-1"
                                style={{
                                    color: isActing || isTargeted ? "var(--accent-text)" : undefined,
                                }}
                            >
                                {status === "Disconnected" && <WifiOff size={12} aria-hidden="true" />}
                                {status}
                            </span>
                        )}
                        {lost && <span className={status ? "sr-only" : "snug:sr-only"}> Lost {lost}</span>}
                    </div>
                )}
            </div>
            {!waiting && (
                <div className={`flex shrink-0 ${isMe ? "gap-2" : "gap-1"}`}>
                    {cards
                        ? cards.map((card, i) => (
                              <GameCard
                                  key={card.id}
                                  cardType={card.type}
                                  size={size}
                                  style={isCardHidden(i) ? { opacity: 0 } : undefined}
                              />
                          ))
                        : Array.from({ length: hiddenCount }, (_, i) => (
                              <GameCard
                                  key={i}
                                  faceDown
                                  size={size}
                                  style={isCardHidden(i) ? { opacity: 0 } : undefined}
                              />
                          ))}
                    {revealed.map((card) => (
                        <RevealedCard key={card.id} card={card} size={size} />
                    ))}
                    {Array.from({ length: gaps }, (_, i) => (
                        <GameCard key={`gap-${i}`} empty size={size} />
                    ))}
                </div>
            )}
            {!onPick && onShowMoves && (
                <button
                    type="button"
                    onClick={onShowMoves}
                    aria-pressed={showingMoves}
                    aria-label={`Show only ${isMe ? "your" : possessive(player.name)} moves`}
                    className="absolute inset-0 rounded-2xl hover:bg-(--divider) cursor-pointer"
                />
            )}
            {onPick && (
                <button
                    type="button"
                    onClick={onPick}
                    aria-label={`Target ${player.name}, ${coinText(player.coins)}`}
                    className="absolute inset-0 rounded-2xl hover:bg-black/10 cursor-pointer"
                />
            )}
        </div>
    );
}
