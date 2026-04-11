import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";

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

function RulesSection({
    title,
    badge,
    borderColor,
    children,
}: {
    title: string;
    badge?: React.ReactNode;
    borderColor?: string;
    children: React.ReactNode;
}) {
    return (
        <details
            className="w-full rounded-xl group"
            style={{ background: "var(--card-bg)", border: `1px solid ${borderColor || "var(--border)"}` }}
        >
            <summary className="cursor-pointer select-none p-5 flex items-center gap-3 list-none [&::-webkit-details-marker]:hidden">
                <span
                    className="text-xs uppercase tracking-widest font-semibold"
                    style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}
                >
                    {title}
                </span>
                {badge}
                <ChevronRight size={14} className="ml-auto transition-transform group-open:rotate-90" color="var(--text-very-faint)" />
            </summary>
            <div className="px-5 pb-5 flex flex-col gap-3">{children}</div>
        </details>
    );
}

export default function HomePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [showEndedBanner, setShowEndedBanner] = useState(false);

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
                <h1 className="text-8xl font-bold tracking-tight relative z-10">bluph</h1>
                <p className="mt-4 text-sm tracking-wide relative z-10" style={{ color: "var(--text-muted)" }}>
                    Bluff, deceive, and outlast your friends.
                </p>

                {/* CTAs */}
                <div className="flex gap-3 mt-10 relative z-10">
                    <Link
                        to="/create"
                        className="font-semibold px-8 py-3 rounded-xl transition-all text-sm"
                        style={{
                            background: "var(--accent)",
                            color: "#fff",
                        }}
                    >
                        Create Game
                    </Link>
                    <Link
                        to="/join"
                        className="font-semibold px-8 py-3 rounded-xl transition-all text-sm"
                        style={{
                            background: "var(--card-bg)",
                            border: "1px solid var(--border)",
                            color: "var(--text)",
                        }}
                    >
                        Join Game
                    </Link>
                </div>
            </div>

            {/* How to play */}
            <div className="w-full max-w-2xl flex flex-col items-center gap-5 pb-16">
                <div
                    className="w-full rounded-xl p-6 flex flex-col gap-4"
                    style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                >
                    <p
                        className="text-xs uppercase tracking-widest font-semibold"
                        style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}
                    >
                        How to Play
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {[
                            { step: "1", text: "Each player gets 2 hidden influence cards and 2 coins." },
                            {
                                step: "2",
                                text: "On your turn, take an action — but you can claim any card, whether you have it or not.",
                            },
                            { step: "3", text: "Bluff, challenge, and eliminate. Last one standing wins." },
                        ].map((s) => (
                            <div key={s.step} className="flex flex-col gap-2">
                                <span className="text-2xl font-bold" style={{ color: "var(--accent)" }}>
                                    {s.step}
                                </span>
                                <span className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                    {s.text}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Standard Rules */}
                <RulesSection title="Standard Rules">
                    {STANDARD_ACTIONS.map((a) => (
                        <RuleRow key={a.name} {...a} />
                    ))}
                </RulesSection>

                {/* Waukegan Rules */}
                <RulesSection
                    title="Waukegan Rules"
                    borderColor="rgba(168, 85, 247, 0.15)"
                    badge={
                        <span
                            className="text-xs font-semibold px-2 py-0.5 rounded"
                            style={{
                                background: "rgba(168, 85, 247, 0.1)",
                                border: "1px solid rgba(168, 85, 247, 0.2)",
                                color: "#a855f7",
                            }}
                        >
                            Variant
                        </span>
                    }
                >
                    {WAUKEGAN_RULES.map((r) => (
                        <RuleRow key={r.name} {...r} />
                    ))}
                </RulesSection>

                {/* Footer */}
                <p className="text-xs text-center pt-4 pb-8" style={{ color: "var(--text-very-faint)" }}>
                    Bluph is a fan-made adaptation of <span style={{ color: "var(--text-faint)" }}>Coup</span> by La
                    Mame Games. Not affiliated with or endorsed by the original creators.
                </p>
            </div>
        </div>
    );
}
