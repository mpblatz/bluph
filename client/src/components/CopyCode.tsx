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

export default function CopyCode({ code }: { code: string }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = useCallback(async () => {
        const ok = await copyToClipboard(code);
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }, [code]);

    return (
        <div
            className="self-center flex items-center gap-1 rounded-xl pl-5 pr-1.5 py-1.5"
            style={{ background: "var(--divider)" }}
        >
            <span className="text-4xl tracking-widest select-text">{code}</span>
            <button
                type="button"
                onClick={handleCopy}
                aria-label={copied ? "Code copied" : "Copy code"}
                className="w-11 h-11 flex items-center justify-center rounded-lg hover:bg-(--divider)"
            >
                {copied ? <Check size={20} color="var(--ready)" /> : <Clipboard size={20} />}
            </button>
        </div>
    );
}
