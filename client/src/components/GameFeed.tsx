import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { type GameAction } from "../../../server/shared/types";
import { capitalize, describe, isMoveOf, possessive, type NameOf } from "../lib/describe";
import Face from "./Face";
import { ROLE_STYLES } from "../lib/roles";

export interface ChatMessage {
    id: string;
    playerId: string;
    playerName: string;
    text: string;
    timestamp: Date;
}

type View = "moves" | "chat" | "all";
const VIEWS: { id: View; label: string; empty: string }[] = [
    { id: "moves", label: "Moves", empty: "Moves show up here." },
    { id: "chat", label: "Chat", empty: "No messages yet." },
    { id: "all", label: "Both", empty: "Moves and messages show up here." },
];
const VIEW_KEY = "bluph-feed-view";

interface GameFeedProps {
    /** Phones show the feed as a sheet over the table; wider screens always show it. */
    open: boolean;
    onClose: () => void;
    history: GameAction[];
    messages: ChatMessage[];
    nameOf: NameOf;
    faceOf: (playerId: string) => number | undefined;
    /** Show only this player's moves. */
    playerId: string | null;
    onShowEveryone: () => void;
    /** Shown on phones, where the feed covers the choices. */
    notice?: ReactNode;
    onSend: (text: string, onSent: () => void) => void;
}

const formatTime = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function GameFeed(props: GameFeedProps) {
    const { open, onClose, history, messages, nameOf, faceOf, playerId, onShowEveryone, notice, onSend } = props;
    const [text, setText] = useState("");
    const [view, setView] = useState<View>(
        () => VIEWS.find((v) => v.id === localStorage.getItem(VIEW_KEY))?.id ?? "moves",
    );
    const [readCount, setReadCount] = useState(0);
    const unread = view === "moves" ? messages.length - readCount : 0;
    const listRef = useRef<HTMLUListElement>(null);
    const atBottom = useRef(true);

    const show = (next: View) => {
        setView(next);
        onShowEveryone();
        localStorage.setItem(VIEW_KEY, next);
    };

    // Follow new entries, unless the reader has scrolled up.
    useEffect(() => {
        const list = listRef.current;
        if (list && (atBottom.current || open)) list.scrollTop = list.scrollHeight;
    }, [history.length, messages.length]);

    useEffect(() => {
        const list = listRef.current;
        if (open && list) list.scrollTop = list.scrollHeight;
    }, [open, view, playerId]);

    // Phones open this from the chat button, so go straight to a waiting message.
    useEffect(() => {
        if (open && unread > 0 && !playerId) setView("chat");
    }, [open]);

    useEffect(() => {
        if (playerId) setView("moves");
    }, [playerId]);

    useEffect(() => {
        if (view !== "moves") setReadCount(messages.length);
    }, [view, messages.length]);

    const moves = playerId ? history.filter((a) => isMoveOf(a, playerId)) : history;
    const items = [
        ...(view === "chat" ? [] : moves).map((a) => {
            const card = (a.cardRevealed ?? a.cardClaimed ?? a.coupTargetCard) as keyof typeof ROLE_STYLES | undefined;
            return {
                id: a.id,
                ts: new Date(a.timestamp).getTime(),
                face: undefined,
                dot: (card && ROLE_STYLES[card]?.dot) ?? "bg-gray-400",
                body: describe(a, nameOf),
            };
        }),
        ...(view === "moves" ? [] : messages).map((m) => ({
            id: m.id,
            ts: new Date(m.timestamp).getTime(),
            face: faceOf(m.playerId),
            dot: null,
            body: (
                <>
                    <span style={{ color: "var(--accent-text)" }}>{m.playerName}:</span> {m.text}
                </>
            ),
        })),
    ]
        .sort((a, b) => a.ts - b.ts)
        .slice(-60);

    return (
        <aside
            id="feed"
            aria-label="Game feed and chat"
            onKeyDown={(e) => e.key === "Escape" && onClose()}
            className={`flex-col min-h-0 wide:flex wide:static wide:w-64 wide:shrink-0 ${
                open ? "flex absolute inset-0 z-40" : "hidden"
            }`}
            style={{ background: "var(--card-bg)", borderRight: "1px solid var(--border)" }}
        >
            <div className="flex items-center justify-between p-1.5">
                <h2 className="sr-only">Moves and chat</h2>
                <div role="group" aria-label="Show" className="flex flex-1 gap-1">
                    {VIEWS.map((v) => (
                        <button
                            key={v.id}
                            type="button"
                            aria-pressed={view === v.id}
                            onClick={() => show(v.id)}
                            className="flex-1 min-h-11 px-2 rounded-lg text-sm flex items-center justify-center gap-1.5 hover:bg-(--divider) aria-pressed:bg-(--divider)"
                            style={{ color: view === v.id ? "var(--text)" : "var(--text-muted)" }}
                        >
                            {v.label}
                            {v.id === "chat" && unread > 0 && (
                                <span
                                    className="min-w-5 h-5 px-1 rounded-full text-xs flex items-center justify-center"
                                    style={{ background: "var(--accent)", color: "var(--on-accent)" }}
                                >
                                    {unread}
                                    <span className="sr-only"> new</span>
                                </span>
                            )}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close chat"
                    className="wide:hidden w-11 h-11 flex items-center justify-center rounded-lg hover:bg-(--divider)"
                >
                    <X size={18} aria-hidden="true" />
                </button>
            </div>
            {notice}
            {view === "moves" && (
                <div
                    className="pl-4 pr-1.5 min-h-11 flex items-center justify-between gap-2 text-[13px] leading-snug"
                    style={{ color: "var(--text-muted)" }}
                >
                    {playerId ? (
                        <>
                            <h3 className="min-w-0 truncate" style={{ color: "var(--accent-text)" }}>
                                {capitalize(possessive(nameOf(playerId)))} moves
                            </h3>
                            <button
                                type="button"
                                onClick={onShowEveryone}
                                className="shrink-0 min-h-11 px-2.5 rounded-lg underline underline-offset-4 hover:bg-(--divider)"
                                style={{ color: "var(--text)" }}
                            >
                                Show all
                            </button>
                        </>
                    ) : (
                        <p>Pick a player at the table to see just their moves.</p>
                    )}
                </div>
            )}
            <ul
                ref={listRef}
                tabIndex={0}
                aria-label={VIEWS.find((v) => v.id === view)!.label}
                onScroll={(e) => {
                    const el = e.currentTarget;
                    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
                }}
                className="flex-1 min-h-0 overflow-y-auto px-4 py-2 flex flex-col gap-2.5 text-[13px] leading-snug"
            >
                {items.length === 0 && (
                    <li style={{ color: "var(--text-muted)" }}>
                        {playerId && view === "moves" ? "Nothing yet." : VIEWS.find((v) => v.id === view)!.empty}
                    </li>
                )}
                {items.map((item) => (
                    <li key={item.id} className="flex items-baseline gap-2">
                        {item.dot && (
                            <span aria-hidden="true" className={`w-2 h-2 rounded-full shrink-0 ${item.dot}`} />
                        )}
                        {item.face !== undefined && <Face face={item.face} className="w-8 h-8 self-start" />}
                        <span className="flex-1 min-w-0 wrap-anywhere">{item.body}</span>
                        <time className="text-xs shrink-0 tabular-nums" style={{ color: "var(--text-muted)" }}>
                            {formatTime(item.ts)}
                        </time>
                    </li>
                ))}
            </ul>
            <form
                className="p-2 flex gap-1.5"
                style={{ borderTop: "1px solid var(--border)" }}
                onSubmit={(e) => {
                    e.preventDefault();
                    if (text.trim()) {
                        onSend(text.trim(), () => {
                            setText("");
                            // Show the sender their message.
                            if (view === "moves") show("chat");
                        });
                    }
                }}
            >
                <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    aria-label="Message everyone at the table"
                    placeholder="Message..."
                    maxLength={200}
                    className="field flex-1 min-w-0"
                />
                <button
                    type="submit"
                    disabled={!text.trim()}
                    className="shrink-0 px-3 rounded-lg text-sm disabled:opacity-40 hover:bg-(--divider)"
                >
                    Send
                </button>
            </form>
        </aside>
    );
}
