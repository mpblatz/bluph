import { forwardRef, useImperativeHandle, useRef } from "react";
import GameCard from "./GameCard";

export interface CardPilesRef {
    deckEl: HTMLDivElement | null;
    discardEl: HTMLDivElement | null;
}

interface CardPilesProps {
    deckCount: number;
    discardCount: number;
}

const CardPiles = forwardRef<CardPilesRef, CardPilesProps>(({ deckCount, discardCount }, ref) => {
    const deckRef = useRef<HTMLDivElement>(null);
    const discardRef = useRef<HTMLDivElement>(null);

    useImperativeHandle(ref, () => ({
        get deckEl() { return deckRef.current; },
        get discardEl() { return discardRef.current; },
    }));

    return (
        <div className="flex items-center gap-4">
            {/* Deck */}
            <div ref={deckRef} className="relative flex items-center justify-center">
                {deckCount > 0 ? (
                    <div className="relative">
                        {deckCount >= 3 && (
                            <div className="absolute top-[3px] left-[3px]">
                                <GameCard faceDown />
                            </div>
                        )}
                        {deckCount >= 2 && (
                            <div className="absolute top-[1.5px] left-[1.5px]">
                                <GameCard faceDown />
                            </div>
                        )}
                        <div className="relative">
                            <GameCard faceDown />
                        </div>
                        <div className="absolute -top-2 -right-2 bg-gray-700 border border-gray-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shadow">
                            {deckCount}
                        </div>
                    </div>
                ) : (
                    <GameCard empty />
                )}
            </div>

            {/* Discard */}
            <div ref={discardRef} className="relative flex items-center justify-center">
                {discardCount > 0 ? (
                    <div className="relative">
                        {discardCount >= 3 && (
                            <div className="absolute top-[3px] left-[2px] rotate-[-4deg]">
                                <GameCard faceDown />
                            </div>
                        )}
                        {discardCount >= 2 && (
                            <div className="absolute top-[1.5px] left-[1px] rotate-[-2deg]">
                                <GameCard faceDown />
                            </div>
                        )}
                        <div className="relative">
                            <GameCard faceDown />
                        </div>
                        {discardCount > 1 && (
                            <div className="absolute -top-2 -right-2 bg-red-700 border border-red-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center shadow">
                                {discardCount}
                            </div>
                        )}
                    </div>
                ) : (
                    <GameCard empty />
                )}
            </div>
        </div>
    );
});

CardPiles.displayName = "CardPiles";

export default CardPiles;
