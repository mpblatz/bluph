import type { ReactNode } from "react";

/** The orange game table that every page outside a game sits on. */
export default function TableLayout({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
    return (
        <div
            className="min-h-dvh flex flex-col items-center p-2 sm:p-4 overflow-x-clip"
            style={{ background: "var(--bg)", color: "var(--text)" }}
        >
            <main
                className="w-full flex-1 flex flex-col items-center px-3 rounded-[2.5rem] sm:rounded-[5rem] border-8"
                style={{ background: "var(--table)", borderColor: "var(--table-accent)" }}
            >
                {children}
            </main>
            {footer}
        </div>
    );
}
