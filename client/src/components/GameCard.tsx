import type { CardType } from "../../../server/shared/types";

const CARD_COLORS: Record<string, string> = {
    duke: "bg-yellow-600 border-yellow-400 text-white",
    assassin: "bg-purple-700 border-purple-400 text-white",
    captain: "bg-blue-600 border-blue-400 text-white",
    ambassador: "bg-emerald-600 border-emerald-400 text-white",
    contessa: "bg-red-600 border-red-400 text-white",
};

interface GameCardProps {
    cardType?: CardType | null;
    faceDown?: boolean;
    empty?: boolean;
    className?: string;
    style?: React.CSSProperties;
}

export default function GameCard({ cardType, faceDown, empty, className = "", style }: GameCardProps) {
    if (empty) {
        return (
            <div
                className={`w-16 h-22 rounded-lg border border-dashed border-gray-600 opacity-30 ${className}`}
                style={style}
            />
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

    return (
        <div
            className={`w-16 h-22 rounded-lg border-2 shadow-lg flex flex-col items-center justify-center gap-0.5 ${CARD_COLORS[cardType] ?? "bg-gray-700 border-gray-500 text-white"} ${className}`}
            style={style}
        >
            <span className="text-[10px] font-bold capitalize leading-tight text-center px-0.5">
                {cardType}
            </span>
        </div>
    );
}
