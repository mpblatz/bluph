import { useCallback, useEffect, useRef, useState } from "react";
import { ActionType, GamePhase, type CardType, type GameState } from "../../../server/shared/types";

export interface CardAnimation {
    id: string;
    type: "deal" | "lose" | "exchange-draw" | "exchange-return";
    cardType: CardType | null;
    faceDown: boolean;
    flipToFaceUp: boolean;
    fromRef: string; // "deck" | "discard" | playerId
    toRef: string;
    delay: number;
    duration: number;
}

let animIdCounter = 0;
function nextAnimId() {
    return `anim-${++animIdCounter}`;
}

export function useCardAnimations(gameData: GameState | null) {
    const prevGameRef = useRef<GameState | null>(null);
    const [animations, setAnimations] = useState<CardAnimation[]>([]);
    const [hiddenPlayerCards, setHiddenPlayerCards] = useState<Set<string>>(new Set());
    const isFirstRender = useRef(true);

    const completeAnimation = useCallback((animId: string) => {
        setAnimations((prev) => prev.filter((a) => a.id !== animId));
    }, []);

    useEffect(() => {
        if (!gameData) {
            prevGameRef.current = null;
            return;
        }

        const prev = prevGameRef.current;
        prevGameRef.current = gameData;

        // Skip animations on first render (reconnection / page load)
        if (isFirstRender.current) {
            isFirstRender.current = false;
            return;
        }

        // Skip if no previous state (reconnection)
        if (!prev) return;

        const newAnims: CardAnimation[] = [];
        const newHidden = new Set<string>();

        // 1. Deal: phase changed from WAITING to PLAYING
        if (prev.phase === GamePhase.WAITING && gameData.phase === GamePhase.PLAYING) {
            let cardIndex = 0;
            for (const player of gameData.players) {
                if (!player.isAlive) continue;
                for (let i = 0; i < 2; i++) {
                    newAnims.push({
                        id: nextAnimId(),
                        type: "deal",
                        cardType: null,
                        faceDown: true,
                        flipToFaceUp: false,
                        fromRef: "deck",
                        toRef: player.id,
                        delay: cardIndex * 150,
                        duration: 0.4,
                    });
                    newHidden.add(`${player.id}-${i}`);
                    cardIndex++;
                }
            }
        }

        // 2. Card lost: new CARD_LOST entries in actionHistory
        const prevLostCount = prev.actionHistory.filter((a) => a.type === ActionType.CARD_LOST).length;
        const currLostEntries = gameData.actionHistory.filter((a) => a.type === ActionType.CARD_LOST);
        if (currLostEntries.length > prevLostCount) {
            const newEntries = currLostEntries.slice(prevLostCount);
            for (const entry of newEntries) {
                newAnims.push({
                    id: nextAnimId(),
                    type: "lose",
                    cardType: null,
                    faceDown: true,
                    flipToFaceUp: false,
                    fromRef: entry.playerId,
                    toRef: "discard",
                    delay: 0,
                    duration: 0.5,
                });
            }
        }

        // 3. Exchange draw: exchangeOptions appeared
        const prevHadExchange = prev.pendingAction?.exchangeOptions != null;
        const currHasExchange = gameData.pendingAction?.exchangeOptions != null;
        if (!prevHadExchange && currHasExchange && gameData.pendingAction?.action.type === ActionType.EXCHANGE) {
            const actorId = gameData.pendingAction.action.playerId;
            const actor = gameData.players.find((p) => p.id === actorId);
            const playerCardCount = actor ? ("cards" in actor ? actor.cards.length : actor.cardCount) : 0;
            const drawCount = (gameData.pendingAction.exchangeOptions?.length ?? 0) - playerCardCount;
            const count = Math.max(drawCount, 0) || 2;
            for (let i = 0; i < count; i++) {
                newAnims.push({
                    id: nextAnimId(),
                    type: "exchange-draw",
                    cardType: null,
                    faceDown: true,
                    flipToFaceUp: false,
                    fromRef: "deck",
                    toRef: actorId,
                    delay: i * 100,
                    duration: 0.4,
                });
            }
        }

        // 4. Exchange return: exchangeOptions cleared (exchange completed)
        if (prevHadExchange && !currHasExchange && prev.pendingAction?.action.type === ActionType.EXCHANGE) {
            const actorId = prev.pendingAction.action.playerId;
            const prevOptionCount = prev.pendingAction?.exchangeOptions?.length ?? 0;
            const actor = gameData.players.find((p) => p.id === actorId);
            const playerCardCount = actor ? ("cards" in actor ? actor.cards.length : actor.cardCount) : 0;
            const returnCount = Math.max(prevOptionCount - playerCardCount, 0);
            for (let i = 0; i < returnCount; i++) {
                newAnims.push({
                    id: nextAnimId(),
                    type: "exchange-return",
                    cardType: null,
                    faceDown: true,
                    flipToFaceUp: false,
                    fromRef: actorId,
                    toRef: "discard",
                    delay: i * 100,
                    duration: 0.3,
                });
            }
        }

        if (newAnims.length > 0) {
            setAnimations((prev) => [...prev, ...newAnims]);
        }
        if (newHidden.size > 0) {
            setHiddenPlayerCards(newHidden);
            const maxDelay = Math.max(...newAnims.filter((a) => a.type === "deal").map((a) => a.delay + a.duration * 1000));
            setTimeout(() => {
                setHiddenPlayerCards(new Set());
            }, maxDelay + 100);
        }
    }, [gameData]);

    return { animations, completeAnimation, hiddenPlayerCards };
}
