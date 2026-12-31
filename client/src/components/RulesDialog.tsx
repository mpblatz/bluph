import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { modeOf } from "../lib/modes";
import { ROLE_STYLES } from "../lib/roles";
import { DISCARD_DESC, HOW_TO_PLAY, STANDARD_ACTIONS, WAUKEGAN_RULES, type Rule } from "../lib/rules";
import ModePicker from "./ModePicker";

function RuleRow({ name, role, desc }: Rule) {
    // "Double Duke" already names its role; "Tax" needs it spelled out.
    const showRole = role && !name.toLowerCase().split(" ").includes(role);
    return (
        <div className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[13rem_1fr]">
            <dt className="flex items-baseline gap-2 text-sm">
                <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${role ? ROLE_STYLES[role].dot : "bg-gray-400"}`}
                />
                <span>
                    {name}
                    {showRole && (
                        <span style={{ color: "var(--text-muted)" }}>
                            {" "}
                            (<span className="capitalize">{role}</span>)
                        </span>
                    )}
                </span>
            </dt>
            <dd className="pl-4 sm:pl-0 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {desc}
            </dd>
        </div>
    );
}

interface RulesDialogProps {
    open: boolean;
    onClose: () => void;
    /** Which rule set to show first. */
    initialMode?: string;
    /** Stays visible in the header, e.g. the turn timer. */
    status?: ReactNode;
}

export default function RulesDialog({ open, onClose, initialMode = "standard", status }: RulesDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [mode, setMode] = useState(initialMode);

    // The native dialog supplies Escape, the focus trap and focus return.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby="rules-title"
            className="rules-dialog m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[85dvh] rounded-2xl overflow-y-auto overscroll-contain"
            onClose={onClose}
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <div>
                <div
                    className="sticky top-0 z-10 flex items-center justify-between pl-6 pr-3 pt-3 pb-1"
                    style={{ background: "var(--card-bg)" }}
                >
                    <h2 id="rules-title" className="text-lg font-bold">
                        How to Play
                    </h2>
                    <span className="ml-auto mr-2">{status}</span>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-(--divider) transition-colors"
                    >
                        <X size={18} color="var(--text-muted)" aria-hidden="true" />
                    </button>
                </div>

                <div className="px-6 pb-6">
                    <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                        {HOW_TO_PLAY.map((text, i) => (
                            <li key={text} className="flex items-baseline gap-3">
                                <span
                                    aria-hidden="true"
                                    className="text-xl font-bold w-3 shrink-0"
                                    style={{ color: "var(--accent-text)" }}
                                >
                                    {i + 1}
                                </span>
                                <span className="text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                    {text}
                                </span>
                            </li>
                        ))}
                    </ol>
                    <p className="mt-4 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        You have 20 seconds to take your turn, 10 to challenge or block, and 15 to give up a card.
                    </p>
                    <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        {DISCARD_DESC}
                    </p>

                    <div className="mt-6">
                        <ModePicker legend="See the rules for" value={mode} onChange={setMode} />
                    </div>

                    <div className="mt-5">
                        <h3 aria-live="polite" className="sr-only">
                            {modeOf(mode).label} rules
                        </h3>
                        <dl className="flex flex-col gap-3">
                            {(mode === "standard" ? STANDARD_ACTIONS : WAUKEGAN_RULES).map((rule) => (
                                <RuleRow key={rule.name} {...rule} />
                            ))}
                        </dl>
                    </div>
                </div>
            </div>
        </dialog>
    );
}
