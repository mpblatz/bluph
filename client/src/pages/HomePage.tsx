import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import GameCard from "../components/GameCard";
import type { CardType } from "../../../server/shared/types";

const MotionLink = motion.create(Link);

const HERO_CARDS: { type: CardType; rotate: number; y: number }[] = [
    { type: "duke" as CardType, rotate: -20, y: 8 },
    { type: "assassin" as CardType, rotate: -10, y: -4 },
    { type: "captain" as CardType, rotate: 0, y: -8 },
    { type: "ambassador" as CardType, rotate: 10, y: -4 },
    { type: "contessa" as CardType, rotate: 20, y: 8 },
];

const ROLE_COLORS: Record<string, string> = {
    Duke: "#8b5cf6",
    Captain: "#3b82f6",
    Assassin: "#ef4444",
    Ambassador: "#22c55e",
    Contessa: "#ec4899",
};

const STANDARD_ACTIONS = [
    { name: "Income", desc: "Take 1 coin. Cannot be blocked or challenged." },
    { name: "Foreign Aid", desc: "Take 2 coins. Can be blocked by the Duke." },
    { name: "Coup", desc: "Pay 7 coins to eliminate one of a player's influence cards. Mandatory at 10+ coins." },
    { name: "Tax", role: "Duke", desc: "Take 3 coins. Can be challenged." },
    {
        name: "Steal",
        role: "Captain",
        desc: "Take 2 coins from another player. Can be blocked by Ambassador or Captain. Can be challenged.",
    },
    {
        name: "Assassinate",
        role: "Assassin",
        desc: "Pay 3 coins to eliminate one of a target's influence cards. Can be blocked by Contessa. Can be challenged.",
    },
    {
        name: "Exchange",
        role: "Ambassador",
        desc: "Draw 2 cards from the deck, keep any you want, return the rest. Can be challenged.",
    },
    { name: "Block", role: "Contessa", desc: "Block an assassination attempt against you. Can be challenged." },
];

const WAUKEGAN_RULES = [
    { name: "Coin Cap", desc: "Maximum 12 coins. Income and Foreign Aid are blocked at 10+. No forced Coup." },
    {
        name: "Double Claims",
        desc: "On your turn you can claim to have two of the same card for a powered-up effect. Challenging requires proving you actually hold both.",
    },
    { name: "Double Duke", role: "Duke", desc: "Take 5 coins instead of 3." },
    { name: "Double Captain", role: "Captain", desc: "Steal 3 coins. Cannot be blocked." },
    { name: "Double Ambassador", role: "Ambassador", desc: "Draw 3 cards from the deck instead of 2." },
    {
        name: "Double Assassin",
        role: "Assassin",
        desc: "The target cannot block with a single Contessa. Requires Double Contessa to block.",
    },
    {
        name: "Double Contessa",
        role: "Contessa",
        desc: "Redirect an assassination to another player instead of blocking it outright.",
    },
    {
        name: "Targeted Coup",
        desc: "When you Coup, choose a specific card type to remove. If the target has it, that card is eliminated. If not, your 7 coins are wasted.",
    },
    {
        name: "Dylan's Gambit",
        color: "#ef4444",
        desc: "If you bluff a Contessa block against an assassination and are caught, you lose all your influence cards immediately. Instant elimination.",
    },
];

function RuleRow({ name, role, color, desc }: { name: string; role?: string; color?: string; desc: string }) {
    const dotColor = color || (role ? ROLE_COLORS[role] : "var(--text-faint)");
    return (
        <div className="flex items-start gap-3">
            <div className="flex items-center gap-2 shrink-0 w-40 pt-0.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: dotColor }} />
                <span className="font-medium text-sm" style={{ color: "var(--text)" }}>
                    {name}
                </span>
            </div>
            <span className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {desc}
            </span>
        </div>
    );
}

function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const [tab, setTab] = useState<"standard" | "waukegan">("standard");

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4"
                    style={{ background: "rgba(0,0,0,0.4)" }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                >
                    <motion.div
                        className="w-full max-w-2xl max-h-[80vh] rounded-2xl overflow-hidden flex flex-col"
                        style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        transition={{ duration: 0.2 }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 pt-5 pb-3">
                            <h2 className="text-lg font-bold" style={{ color: "var(--text)" }}>How to Play</h2>
                            <button
                                onClick={onClose}
                                className="p-1 rounded-lg hover:bg-black/5 transition-colors"
                            >
                                <X size={18} color="var(--text-faint)" />
                            </button>
                        </div>

                        {/* How to play overview */}
                        <div className="px-6 pb-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                {[
                                    { step: "1", text: "Each player gets 2 hidden influence cards and 2 coins." },
                                    {
                                        step: "2",
                                        text: "On your turn, take an action — but you can claim any card, whether you have it or not.",
                                    },
                                    { step: "3", text: "Bluff, challenge, and eliminate. Last one standing wins." },
                                ].map((s) => (
                                    <div key={s.step} className="flex flex-col gap-1">
                                        <span className="text-xl font-bold" style={{ color: "var(--accent)" }}>
                                            {s.step}
                                        </span>
                                        <span className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                            {s.text}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Tabs */}
                        <div className="flex gap-1 px-6 pb-2">
                            <button
                                onClick={() => setTab("standard")}
                                className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all"
                                style={
                                    tab === "standard"
                                        ? { background: "var(--accent)", color: "#fff" }
                                        : { background: "var(--btn-bg)", color: "var(--text-muted)" }
                                }
                            >
                                Standard
                            </button>
                            <button
                                onClick={() => setTab("waukegan")}
                                className="px-4 py-1.5 rounded-lg text-sm font-semibold transition-all"
                                style={
                                    tab === "waukegan"
                                        ? { background: "#a855f7", color: "#fff" }
                                        : { background: "var(--btn-bg)", color: "var(--text-muted)" }
                                }
                            >
                                Waukegan
                            </button>
                        </div>

                        {/* Rules content */}
                        <div className="px-6 pb-6 overflow-y-auto flex flex-col gap-3">
                            {tab === "standard"
                                ? STANDARD_ACTIONS.map((a) => <RuleRow key={a.name} {...a} />)
                                : WAUKEGAN_RULES.map((r) => <RuleRow key={r.name} {...r} />)
                            }
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

export default function HomePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [showEndedBanner, setShowEndedBanner] = useState(false);
    const [showRules, setShowRules] = useState(false);

    useEffect(() => {
        if (searchParams.get("ended")) {
            setShowEndedBanner(true);
            setSearchParams({}, { replace: true });
        }
    }, []);

    return (
        <div
            className="min-h-screen flex flex-col items-center px-4"
            style={{ background: "var(--bg)", color: "var(--text)" }}
        >
            {showEndedBanner && (
                <div
                    className="w-full max-w-2xl mt-4 px-4 py-3 rounded-xl flex items-center justify-between"
                    style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                >
                    <span className="text-sm" style={{ color: "var(--text-muted)" }}>
                        The host ended the game.
                    </span>
                    <button
                        onClick={() => setShowEndedBanner(false)}
                        className="text-xs px-2 py-0.5 rounded"
                        style={{ color: "var(--text-faint)" }}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* Hero */}
            <div className="flex flex-col items-center pt-24 pb-16 relative">
                <div
                    className="absolute w-64 h-64 rounded-full blur-3xl opacity-15 -z-0"
                    style={{ background: "var(--accent)" }}
                />

                {/* Card fan behind title */}
                <div className="relative flex items-center justify-center mb-4" style={{ height: 120 }}>
                    <div className="absolute flex items-center justify-center">
                        {HERO_CARDS.map((card, i) => (
                            <motion.div
                                key={card.type}
                                className="absolute"
                                initial={{ opacity: 0, scale: 0.3, rotate: 0, x: 0, y: 40 }}
                                animate={{
                                    opacity: 1,
                                    scale: 1,
                                    rotate: card.rotate,
                                    x: (i - 2) * 52,
                                    y: card.y,
                                }}
                                transition={{
                                    delay: i * 0.07,
                                    duration: 0.5,
                                    ease: "easeOut",
                                }}
                            >
                                <motion.div
                                    animate={{ y: [0, -3, 0] }}
                                    transition={{
                                        duration: 2.5 + i * 0.3,
                                        repeat: Infinity,
                                        ease: "easeInOut",
                                        delay: i * 0.4,
                                    }}
                                >
                                    <GameCard
                                        cardType={card.type}
                                        className="!w-20 !h-28 !rounded-xl !text-xs shadow-xl"
                                    />
                                </motion.div>
                            </motion.div>
                        ))}
                    </div>
                </div>

                <motion.h1
                    className="text-8xl font-bold tracking-tight relative z-10"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3, duration: 0.5 }}
                >
                    bluph
                </motion.h1>
                <motion.p
                    className="mt-4 text-sm tracking-wide relative z-10"
                    style={{ color: "var(--text-muted)" }}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.45, duration: 0.5 }}
                >
                    Bluff, deceive, and outlast your friends.
                </motion.p>

                {/* CTAs */}
                <motion.div
                    className="flex gap-3 mt-10 relative z-10"
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6, duration: 0.5 }}
                >
                    <MotionLink
                        to="/create"
                        className="font-semibold px-8 py-3 rounded-xl text-sm"
                        style={{
                            background: "var(--accent)",
                            color: "#fff",
                        }}
                        whileHover={{ scale: 1.05, boxShadow: "0 8px 30px rgba(255, 95, 21, 0.3)" }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: "spring", stiffness: 400, damping: 17 }}
                    >
                        Create Game
                    </MotionLink>
                    <MotionLink
                        to="/join"
                        className="font-semibold px-8 py-3 rounded-xl text-sm"
                        style={{
                            background: "var(--card-bg)",
                            border: "1px solid var(--border)",
                            color: "var(--text)",
                        }}
                        whileHover={{ scale: 1.05, boxShadow: "0 8px 30px rgba(0, 0, 0, 0.1)" }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: "spring", stiffness: 400, damping: 17 }}
                    >
                        Join Game
                    </MotionLink>
                </motion.div>
            </div>

            {/* How to play button */}
            <motion.button
                onClick={() => setShowRules(true)}
                className="text-sm font-semibold underline underline-offset-4 decoration-1 mb-12"
                style={{ color: "var(--text-muted)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.8, duration: 0.5 }}
            >
                How to Play
            </motion.button>

            {/* Footer */}
            <motion.p
                className="text-xs text-center pb-8"
                style={{ color: "var(--text-very-faint)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.9, duration: 0.5 }}
            >
                Bluph is a fan-made adaptation of <span style={{ color: "var(--text-faint)" }}>Coup</span> by La
                Mame Games. Not affiliated with or endorsed by the original creators.
            </motion.p>

            <RulesModal open={showRules} onClose={() => setShowRules(false)} />
        </div>
    );
}
