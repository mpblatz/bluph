import type { CardType } from "../../../server/shared/types";
import { ROLE_STYLES } from "../lib/roles";

interface GameCardProps {
    cardType?: CardType | null;
    faceDown?: boolean;
    empty?: boolean;
    /** "hero" puts the name in the corner that stays visible when cards are fanned. */
    size?: "table" | "hero";
    className?: string;
    style?: React.CSSProperties;
}

export default function GameCard({ cardType, faceDown, empty, size = "table", className = "", style }: GameCardProps) {
    if (empty) {
        return (
            <div
                className={`w-16 h-22 rounded-lg border border-dashed border-gray-600 opacity-30 ${className}`}
                style={style}
            />
        );
    }

    const heroShape = "w-[min(7rem,20vw)] aspect-[5/7] rounded-xl border-2 shadow-xl";

    if ((faceDown || !cardType) && size === "hero") {
        return (
            <div className={`${heroShape} border-gray-600 bg-gray-800 p-[14%] ${className}`} style={style}>
                <div className="w-full h-full rounded-md border border-gray-500 flex items-center justify-center">
                    <div className="w-1/3 aspect-square rounded-full border border-gray-400" />
                </div>
            </div>
        );
    }

    if (faceDown || !cardType) {
        return (
            <div
                className={`w-16 h-22 rounded-lg border-2 border-gray-600 bg-gray-800 shadow-lg flex items-center justify-center ${className}`}
                style={style}
            >
                <div className="w-7 h-11 rounded border border-gray-500 opacity-50 flex items-center justify-center">
                    <div className="w-3 h-3 rounded-full border border-gray-400 opacity-60" />
                </div>
            </div>
        );
    }

    const colors = ROLE_STYLES[cardType]?.card ?? "bg-gray-700 border-gray-500 text-white";

    if (size === "hero") {
        const Icon = ROLE_STYLES[cardType]?.icon;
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
            className={`w-16 h-22 rounded-lg border-2 shadow-lg flex flex-col items-center justify-center gap-0.5 ${colors} ${className}`}
            style={style}
        >
            <span className="text-[10px] capitalize leading-tight text-center px-0.5">
                {cardType}
            </span>
        </div>
    );
}
