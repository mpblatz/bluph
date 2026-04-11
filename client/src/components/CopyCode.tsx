import { useState, useCallback } from "react";
import { Clipboard, Check } from "lucide-react";

async function copyToClipboard(text: string): Promise<boolean> {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // fall through to execCommand
        }
    }
    try {
        const el = document.createElement("textarea");
        el.value = text;
        el.style.position = "fixed";
        el.style.opacity = "0";
        document.body.appendChild(el);
        el.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(el);
        return ok;
    } catch {
        return false;
    }
}

export default function CopyCode({ code, size = "sm" }: { code: string; size?: "sm" | "lg" }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = useCallback(async () => {
        const ok = await copyToClipboard(code);
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }, [code]);

    if (size === "lg") {
        return (
            <div className="text-center">
                <p
                    className="text-xs uppercase tracking-widest mb-1"
                    style={{ color: "var(--text-faint)", letterSpacing: "0.08em" }}
                >
                    Game Code
                </p>
                <div
                    className="inline-flex items-center gap-2 font-mono text-3xl font-bold tracking-widest mt-1 px-3 py-1 rounded-lg"
                    style={{ color: "var(--accent)", background: "var(--btn-bg)", border: "1px solid var(--border)" }}
                >
                    <span style={{ userSelect: "text" }}>{code}</span>
                    <button onClick={handleCopy} className="flex items-center shrink-0">
                        {copied ? (
                            <Check size={18} color="#22c55e" />
                        ) : (
                            <Clipboard size={18} color="var(--text-muted)" />
                        )}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div
            className="flex items-center gap-1.5 font-mono text-xs font-bold tracking-widest px-3 py-1 rounded-lg"
            style={{ color: "var(--accent)", background: "var(--btn-bg)", border: "1px solid var(--border)" }}
        >
            <span style={{ userSelect: "text" }}>{code}</span>
            <button onClick={handleCopy} className="flex items-center shrink-0">
                {copied ? <Check size={13} color="#22c55e" /> : <Clipboard size={13} color="var(--text-muted)" />}
            </button>
        </div>
    );
}
