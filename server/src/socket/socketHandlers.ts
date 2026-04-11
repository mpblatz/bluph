import { Server, Socket } from "socket.io";
import { ActionType, GamePhase, ResponseType, Ruleset } from "../../shared/types.js";
import { Game } from "../game/Game.js";
import { GameService } from "../services/GameService.js";
import { PlayerService } from "../services/PlayerService.js";
import crypto from "crypto";

const TURN_TIMER_MS = 20000;
const CHALLENGE_TIMER_MS = 10000;

function broadcastToGame(io: Server, game: Game, _playerService: PlayerService): void {
    io.to(game.code).emit("game-state-update", { gameState: game.getGameState() });
}

function startTurnTimer(io: Server, game: Game, playerService: PlayerService): void {
    if (game.turnTimerHandle) { clearTimeout(game.turnTimerHandle); game.turnTimerHandle = null; }
    if (game.phase !== GamePhase.PLAYING || game.pendingAction !== null) return;

    const currentPlayer = game.getCurrentPlayer();
    if (!currentPlayer) return;

    game.turnTimerHandle = setTimeout(() => {
        game.turnTimerHandle = null;
        const player = game.getCurrentPlayer();
        if (!player || game.phase !== GamePhase.PLAYING || game.pendingAction !== null) return;

        const canIncome = !(
            (game.ruleset === Ruleset.STANDARD && player.coins >= 10) ||
            (game.ruleset === Ruleset.WAUKEGAN && player.coins >= 10)
        );

        if (canIncome) {
            game.declareAction(player.id, ActionType.INCOME);
        } else {
            game.actionHistory.push({
                id: crypto.randomUUID(),
                type: ActionType.TURN_SKIPPED,
                playerId: player.id,
                timestamp: new Date(),
            });
            game.nextTurn();
        }

        broadcastToGame(io, game, playerService);
        startTurnTimer(io, game, playerService);
    }, TURN_TIMER_MS);
}

function cancelTurnTimer(game: Game): void {
    if (game.turnTimerHandle) { clearTimeout(game.turnTimerHandle); game.turnTimerHandle = null; }
}

function startChallengeTimer(io: Server, game: Game, playerService: PlayerService): void {
    cancelChallengeTimer(game);
    if (!game.pendingAction || (game.phase !== GamePhase.CHALLENGE_PHASE && game.phase !== GamePhase.BLOCK_PHASE)) return;

    game.challengeTimerHandle = setTimeout(() => {
        game.challengeTimerHandle = null;
        if (!game.pendingAction) return;

        if (game.phase === GamePhase.CHALLENGE_PHASE) {
            // Auto-allow all remaining responders
            const eligible = game.getAlivePlayers()
                .filter((p) => p.id !== game.pendingAction!.action.playerId)
                .map((p) => p.id);
            for (const id of eligible) {
                if (game.pendingAction.responses[id] === undefined) {
                    game.pendingAction.responses[id] = ResponseType.ALLOW;
                }
            }
            game.autoResolveAction();
        } else if (game.phase === GamePhase.BLOCK_PHASE && game.pendingAction.block) {
            // Auto-allow all remaining block responders
            const blockerId = game.pendingAction.block.blockerId;
            const eligible = game.getAlivePlayers()
                .filter((p) => p.id !== blockerId)
                .map((p) => p.id);
            for (const id of eligible) {
                if (game.pendingAction.block!.responses[id] === undefined) {
                    game.pendingAction.block!.responses[id] = ResponseType.ALLOW;
                }
            }
            // Block stands — action fails
            game.autoResolveBlock();
        }

        broadcastToGame(io, game, playerService);
        startTurnTimer(io, game, playerService);
    }, CHALLENGE_TIMER_MS);
}

function cancelChallengeTimer(game: Game): void {
    if (game.challengeTimerHandle) { clearTimeout(game.challengeTimerHandle); game.challengeTimerHandle = null; }
}

function handleCreateGame(socket: Socket, _io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { playerName, ruleset } = data;
            if (!playerName || typeof playerName !== "string") {
                return callback({ success: false, error: "Invalid player name" });
            }
            const player = playerService.createPlayer(playerName, socket.id);
            const gameCode = gameService.createGame(player.id, ruleset);
            const game = gameService.getGame(gameCode);
            if (game && game.addPlayer(player)) {
                playerService.setPlayerGame(player.id, gameCode);
                socket.join(gameCode);
                callback({
                    success: true,
                    gameCode,
                    gameState: game.getGameState(player.id),
                    playerState: player.getPrivateState(),
                });
            } else {
                callback({ success: false, error: "Failed to create game" });
            }
        } catch (error) {
            console.error("Error creating game:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleJoinGame(socket: Socket, _io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode, playerName } = data;
            if (!gameCode || !playerName) {
                return callback({ success: false, error: "Missing required fields" });
            }
            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const player = playerService.createPlayer(playerName, socket.id);
            if (game.addPlayer(player)) {
                playerService.setPlayerGame(player.id, gameCode);
                socket.join(gameCode);
                socket.to(gameCode).emit("player-joined", {
                    player: player.getPublicState(),
                    gameState: game.getGameState(),
                });
                callback({
                    success: true,
                    gameState: game.getGameState(player.id),
                    playerState: player.getPrivateState(),
                });
            } else {
                callback({ success: false, error: "Cannot join game" });
            }
        } catch (error) {
            console.error("Error joining game:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleStartGame(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });
            if (game.hostPlayerId !== player.id) {
                return callback({ success: false, error: "Only host can start game" });
            }
            const nonHostPlayers = game.players.filter((p) => p.id !== game.hostPlayerId);
            if (nonHostPlayers.length > 0 && !nonHostPlayers.every((p) => p.isReady)) {
                return callback({ success: false, error: "Not all players are ready" });
            }
            if (game.startGame()) {
                // Emit game-started to all players in the room so they can navigate to the game page
                io.to(gameCode).emit("game-started", game.getGameState());
                startTurnTimer(io, game, playerService);
                callback({ success: true });
            } else {
                callback({ success: false, error: "Cannot start game" });
            }
        } catch (error) {
            console.error("Error starting game:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleDisconnect(socket: Socket, _io: Server, _gameService: GameService, playerService: PlayerService) {
    return () => {
        try {
            const player = playerService.getPlayerBySocket(socket.id);
            if (player) {
                player.setConnectionStatus(false);
                player.updateLastSeen();
                const gameCode = playerService.getPlayerGameCode(player.id);
                if (gameCode) {
                    socket.to(gameCode).emit("player-disconnected", player.name);
                }
                console.log(`Player ${player.name} disconnected`);
            }
        } catch (error) {
            console.error("Error handling disconnect:", error);
        }
    };
}

function handleReconnect(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { playerId, gameCode } = data;
            if (!playerId || !gameCode) {
                return callback({ success: false, error: "Missing reconnection data" });
            }
            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            if (game.reconnectPlayer(playerId, socket.id)) {
                playerService.updatePlayerSocket(playerId, socket.id);
                socket.join(gameCode);
                // Broadcast personalized state to every player so no one loses their cards
                broadcastToGame(io, game, playerService);
                callback({ success: true, gameState: game.getGameState(playerId), chatHistory: game.chatHistory });
            } else {
                callback({ success: false, error: "Cannot reconnect" });
            }
        } catch (error) {
            console.error("Error handling reconnect:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleGetGameState(socket: Socket, _io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            callback({
                success: true,
                gameCode,
                gameState: game.getGameState(player.id),
                chatHistory: game.chatHistory,
            });
        } catch (error) {
            console.error("Error getting game state:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handlePerformAction(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { actionType, targetId, isDouble, coupTargetCard } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const result = game.declareAction(player.id, actionType, targetId, isDouble, coupTargetCard);
            if (!result.success) return callback({ success: false, error: result.error });

            broadcastToGame(io, game, playerService);
            if (result.immediate) {
                startTurnTimer(io, game, playerService);
            } else {
                cancelTurnTimer(game);
                startChallengeTimer(io, game, playerService);
            }
            callback({ success: true, immediate: result.immediate });
        } catch (error) {
            console.error("Error performing action:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleRespondToAction(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { response, cardClaimed, isDouble, redirectTargetId } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const result = game.respondToAction(player.id, response as ResponseType, cardClaimed, isDouble, redirectTargetId);
            if (!result.success) return callback({ success: false, error: result.error });

            // When all players allowed, finalize the action
            if (result.event === "action_resolved") {
                cancelChallengeTimer(game);
                game.finalizePendingResolution();
            } else if (result.event === "block_declared") {
                // Reset timer for the block challenge phase
                if (game.pendingAction) game.pendingAction.startedAt = Date.now();
                startChallengeTimer(io, game, playerService);
            } else if (result.event === "challenge_resolved") {
                cancelChallengeTimer(game);
            }

            broadcastToGame(io, game, playerService);
            startTurnTimer(io, game, playerService);
            callback({ success: true, event: result.event });
        } catch (error) {
            console.error("Error responding to action:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleRespondToBlock(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { response } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const result = game.respondToBlock(player.id, response as ResponseType);
            if (!result.success) return callback({ success: false, error: result.error });

            cancelChallengeTimer(game);

            // When all players allowed the block (block stands, action fails), finalize
            if (result.event === "block_stands") {
                game.finalizePendingResolution();
            } else if (result.event === "challenge_resolved" && !result.needsCardLoss?.length) {
                // Dylan's Gambit: player already eliminated, finalize immediately
                game.finalizePendingResolution();
            }

            broadcastToGame(io, game, playerService);
            startTurnTimer(io, game, playerService);
            callback({ success: true, event: result.event });
        } catch (error) {
            console.error("Error responding to block:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleChooseCardToLose(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { cardId } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const result = game.loseCard(player.id, cardId);
            if (!result.success) return callback({ success: false, error: result.error });

            // finalizePendingResolution is called internally by loseCard when no more pending losses
            broadcastToGame(io, game, playerService);
            startTurnTimer(io, game, playerService);
            callback({ success: true, eliminated: result.eliminated, gameOver: result.gameOver });
        } catch (error) {
            console.error("Error choosing card to lose:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleChooseExchangeCards(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { keepCardIds } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const result = game.performExchange(player.id, keepCardIds);
            if (!result.success) return callback({ success: false, error: result.error });

            broadcastToGame(io, game, playerService);
            startTurnTimer(io, game, playerService);
            callback({ success: true });
        } catch (error) {
            console.error("Error choosing exchange cards:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleResetGame(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            cancelTurnTimer(game);
            cancelChallengeTimer(game);
            game.resetGame();
            io.to(gameCode).emit("game-state-update", { gameState: game.getGameState() });
            callback({ success: true });
        } catch (error) {
            console.error("Error resetting game:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleEndGame(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });
            if (game.hostPlayerId !== player.id) {
                return callback({ success: false, error: "Only host can end game" });
            }

            cancelTurnTimer(game);
            cancelChallengeTimer(game);
            game.endGame();
            io.to(gameCode).emit("game-ended");
            gameService.removeGame(gameCode);
            callback({ success: true });
        } catch (error) {
            console.error("Error ending game:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleChatMessage(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return (data: any, callback: Function) => {
        try {
            const { text } = data;
            if (!text || typeof text !== "string" || text.trim().length === 0) {
                return callback({ success: false, error: "Invalid message" });
            }
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const message = {
                id: `${Date.now()}-${Math.random()}`,
                playerId: player.id,
                playerName: player.name,
                text: text.trim().slice(0, 200),
                timestamp: new Date(),
            };
            game.chatHistory.push(message);
            if (game.chatHistory.length > 200) game.chatHistory.shift();

            io.to(gameCode).emit("chat-message", message);
            callback({ success: true });
        } catch (error) {
            console.error("Error sending chat message:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleReadyUp(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { ready } = data;
            const player = playerService.getPlayerBySocket(socket.id);
            if (!player) return callback({ success: false, error: "Player not found" });

            const gameCode = playerService.getPlayerGameCode(player.id);
            if (!gameCode) return callback({ success: false, error: "Not in a game" });

            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            if (!game.setPlayerReady(player.id, !!ready)) {
                return callback({ success: false, error: "Cannot ready up" });
            }

            broadcastToGame(io, game, playerService);
            callback({ success: true });
        } catch (error) {
            console.error("Error readying up:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

export function registerGameHandlers(
    socket: Socket,
    io: Server,
    gameService: GameService,
    playerService: PlayerService,
) {
    // Lobby events
    socket.on("create-game", handleCreateGame(socket, io, gameService, playerService));
    socket.on("join-game", handleJoinGame(socket, io, gameService, playerService));
    socket.on("start-game", handleStartGame(socket, io, gameService, playerService));
    socket.on("ready-up", handleReadyUp(socket, io, gameService, playerService));

    // Game action events
    socket.on("perform-action", handlePerformAction(socket, io, gameService, playerService));
    socket.on("respond-to-action", handleRespondToAction(socket, io, gameService, playerService));
    socket.on("respond-to-block", handleRespondToBlock(socket, io, gameService, playerService));
    socket.on("choose-card-to-lose", handleChooseCardToLose(socket, io, gameService, playerService));
    socket.on("choose-exchange-cards", handleChooseExchangeCards(socket, io, gameService, playerService));
    socket.on("reset-game", handleResetGame(socket, io, gameService, playerService));
    socket.on("end-game", handleEndGame(socket, io, gameService, playerService));

    // Chat events
    socket.on("send-chat-message", handleChatMessage(socket, io, gameService, playerService));

    // Connection events
    socket.on("disconnect", handleDisconnect(socket, io, gameService, playerService));
    socket.on("reconnect-to-game", handleReconnect(socket, io, gameService, playerService));
    socket.on("get-game-state", handleGetGameState(socket, io, gameService, playerService));

    console.log(`Registered game handlers for socket ${socket.id}`);
}
