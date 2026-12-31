import type { CardType } from "../../../server/shared/types";
import { ROLE_STYLES } from "../lib/roles";

interface GameCardProps {
    cardType?: CardType | null;
    faceDown?: boolean;
    empty?: boolean;
    /**
     * "hero" puts the name in the corner that stays visible when cards are fanned.
     * "hand" is your own cards in a game; "mini" is everyone else's, icon only.
     */
    size?: "table" | "hero" | "hand" | "mini";
    className?: string;
    style?: React.CSSProperties;
}

export default function GameCard({ cardType, faceDown, empty, size = "table", className = "", style }: GameCardProps) {
    const small = {
        table: "w-16 h-22 rounded-lg",
        hand: "w-22 h-30 rounded-xl snug:w-19 snug:h-22",
        mini: "w-9 h-12.5 rounded-md",
        hero: "",
    }[size];

    if (empty) {
        return (
            <div
                className={`${small} border border-dashed border-current opacity-40 ${className}`}
                style={style}
            />
        );
    }

    const heroShape = "w-[min(7rem,20vw)] aspect-[5/7] rounded-xl border-2 shadow-xl";

    if ((faceDown || !cardType) && size === "hero") {
        return (
            <div className={`${heroShape} border-[#a98560] bg-[#15100d] p-[14%] ${className}`} style={style}>
                <div className="w-full h-full rounded-md border border-[#a88c77] flex items-center justify-center">
                    <div className="w-1/3 aspect-square rounded-full border border-[#c4a88f]" />
                </div>
            </div>
        );
    }

    if (faceDown || !cardType) {
        return (
            <div
                className={`${small} border-2 border-[#a98560] bg-[#15100d] shadow-lg flex items-center justify-center ${className}`}
                style={style}
            >
                <div className="w-[45%] h-1/2 rounded border border-[#a88c77] opacity-50 flex items-center justify-center">
                    <div className="w-2/5 aspect-square rounded-full border border-[#c4a88f] opacity-60" />
                </div>
            </div>
        );
    }

    const colors = ROLE_STYLES[cardType]?.card ?? "bg-gray-700 border-[#a88c77] text-white";

    const Icon = ROLE_STYLES[cardType]?.icon;

    if (size === "hero") {
        return (
            <div
                className={`${heroShape} relative px-[6%] pt-[8%] ${colors} ${className}`}
                style={style}
            >
                <span className="block text-[clamp(0.625rem,2.9vw,1rem)] capitalize leading-tight">
                    {cardType}
                </span>
                {Icon && (
                    <Icon
                        aria-hidden="true"
                        strokeWidth={1.75}
                        className="absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 w-[46%] h-auto"
                    />
                )}
            </div>
        );
    }

    return (
        <div
            className={`${small} border-2 shadow-md flex flex-col items-center justify-center gap-2 ${colors} ${className}`}
            style={style}
            {...(size === "mini" && { role: "img", "aria-label": cardType, title: cardType })}
        >
            {Icon && <Icon aria-hidden="true" strokeWidth={1.75} className={size === "hand" ? "w-9 h-9 snug:w-7 snug:h-7" : "w-5 h-5"} />}
            {size !== "mini" && (
                <span className={`capitalize leading-none ${size === "hand" ? "text-[13px] snug:text-xs snug:tracking-tight" : "text-[11px]"}`}>
                    {cardType}
                </span>
            )}
        </div>
    );
}
