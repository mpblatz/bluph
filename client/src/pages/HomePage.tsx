import { Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import BluffFan from "../components/BluffFan";
import RulesDialog from "../components/RulesDialog";
import { useGame } from "../context/GameContext";
import { GamePhase } from "../../../server/shared/types";

const MotionLink = motion.create(Link);

const NOTICES: Record<string, string> = {
    "1": "The host ended the game.",
    gone: "That game is no longer running.",
};

const noticeActionClass = "inline-flex items-center min-h-11 px-3 rounded-lg text-sm";

export default function HomePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [notice, setNotice] = useState<string | null>(null);
    const [showRules, setShowRules] = useState(false);
    const { gameData, playerData } = useGame();

    const savedCode = gameData && playerData && gameData.phase !== GamePhase.ENDED ? gameData.code : null;

    useEffect(() => {
        const ended = searchParams.get("ended");
        if (ended) {
            setNotice(NOTICES[ended] ?? NOTICES["1"]);
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    return (
        <div
            className="min-h-dvh flex flex-col items-center p-2 sm:p-4 overflow-x-clip"
            style={{ background: "var(--bg)", color: "var(--text)" }}
        >
            {/* The same table you play on */}
            <main
                className="w-full flex-1 flex flex-col items-center px-3 rounded-[2.5rem] sm:rounded-[5rem] border-8"
                style={{ background: "var(--table)", borderColor: "var(--table-accent)" }}
            >
                {/* Always mounted, so screen readers announce a notice when it arrives. */}
                <div role="status" className="w-full max-w-2xl">
                    {(notice || savedCode) && (
                        <div
                            className="mt-4 pl-4 pr-2 py-1.5 rounded-xl flex flex-wrap items-center justify-between gap-x-4"
                            style={{ background: "var(--card-bg)", border: "1px solid var(--border)" }}
                        >
                            <span className="text-sm py-1.5">
                                {savedCode ? `You're still in game ${savedCode}.` : notice}
                            </span>
                            <span className="flex items-center -ml-3 sm:ml-0">
                                <Link
                                    to={savedCode ? "/game" : "/create"}
                                    className={`${noticeActionClass} underline underline-offset-4`}
                                    style={{ color: "var(--accent-text)" }}
                                >
                                    {savedCode ? "Return to game" : "Start your own"}
                                </Link>
                                {!savedCode && (
                                    <button
                                        type="button"
                                        onClick={() => setNotice(null)}
                                        className={noticeActionClass}
                                        style={{ color: "var(--text-muted)" }}
                                    >
                                        Dismiss
                                    </button>
                                )}
                            </span>
                        </div>
                    )}
                </div>

                {/* Hero */}
                <div className="flex-1 w-full flex flex-col items-center justify-center py-6">
                    <BluffFan />

                    <motion.h1
                        className="mt-8 text-8xl leading-none tracking-tight"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3, duration: 0.5 }}
                    >
                        bluph
                    </motion.h1>
                    <motion.div
                        className="mt-3 text-center text-balance"
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.45, duration: 0.5 }}
                    >
                        <p className="text-lg">Bluff, deceive, and outlast your friends.</p>
                        <p className="mt-1 text-sm">
                            A free card game for 2 to 6 players. Share a code and play.
                        </p>
                    </motion.div>

                    {/* CTAs */}
                    <motion.div
                        className="flex gap-3 mt-6"
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.6, duration: 0.5 }}
                    >
                        <MotionLink
                            to="/create"
                            className="px-4 min-[360px]:px-6 sm:px-8 py-3 rounded-xl text-base whitespace-nowrap"
                            style={{ background: "var(--text)", color: "#fff" }}
                            whileHover={{ scale: 1.05, boxShadow: "0 8px 30px rgba(0, 0, 0, 0.25)" }}
                            whileTap={{ scale: 0.97 }}
                            transition={{ type: "spring", stiffness: 400, damping: 17 }}
                        >
                            Create Game
                        </MotionLink>
                        <MotionLink
                            to="/join"
                            state={{ enterCode: true }}
                            className="px-4 min-[360px]:px-6 sm:px-8 py-3 rounded-xl text-base whitespace-nowrap"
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

                    <motion.button
                        type="button"
                        onClick={() => setShowRules(true)}
                        className="mt-2 min-h-11 px-4 text-sm underline underline-offset-4 decoration-1"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.8, duration: 0.5 }}
                    >
                        How to Play
                    </motion.button>
                </div>
            </main>

            <motion.footer
                className="text-xs text-center text-balance px-4 pt-3 pb-1 sm:pb-0 max-w-2xl"
                style={{ color: "var(--text-muted)" }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.9, duration: 0.5 }}
            >
                Bluph is a fan-made adaptation of Coup by La Mame Games. Not affiliated with or endorsed by the
                original creators.
            </motion.footer>

            <RulesDialog open={showRules} onClose={() => setShowRules(false)} />
        </div>
    );
}
