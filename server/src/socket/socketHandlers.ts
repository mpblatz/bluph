import { Server, Socket } from "socket.io";
import { GamePhase, ResponseType } from "../../shared/types.js";
import { runBots } from "../game/botRunner.js";
import { Game } from "../game/Game.js";
import { Player } from "../game/Player.js";
import { GameService } from "../services/GameService.js";
import { PlayerService } from "../services/PlayerService.js";

/** Long enough that a page change or refresh never flashes "Disconnected". */
const DISCONNECT_GRACE_MS = 1500;

/** Sends each player their own view. Never emit game state to the whole room: it holds hidden cards. */
function emitToPlayers(io: Server, game: Game, event: string, payload: (playerId: string) => unknown): void {
    for (const player of game.players) {
        if (!player.hasLeft && !player.isBot) io.to(player.socketId).emit(event, payload(player.id));
    }
}

/** Keeps the clock and the AI players matched to what the game is waiting for. */
function keepMoving(io: Server, game: Game): void {
    game.syncTimer(() => sync(io, game));
    runBots(game, () => sync(io, game));
}

/** Call after every change: keeps the game moving, then updates everyone. */
function sync(io: Server, game: Game): void {
    keepMoving(io, game);
    emitToPlayers(io, game, "game-state-update", (id) => ({ gameState: game.getGameState(id) }));
}

function handleCreateGame(socket: Socket, _io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { playerName, ruleset, face } = data;
            if (!playerName || typeof playerName !== "string") {
                return callback({ success: false, error: "Invalid player name" });
            }
            const player = playerService.createPlayer(playerName, socket.id, face);
            const gameCode = gameService.createGame(player.id, ruleset);
            const game = gameService.getGame(gameCode);
            if (game && game.addPlayer(player)) {
                playerService.setPlayerGame(player.id, gameCode);
                socket.join(gameCode);
                callback({
                    success: true,
                    gameCode,
                    gameState: game.getGameState(player.id),
                    playerState: { ...player.getPrivateState(), token: player.token },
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

function handleJoinGame(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return async (data: any, callback: Function) => {
        try {
            const { gameCode, playerName, face } = data;
            if (!gameCode || !playerName) {
                return callback({ success: false, error: "Missing required fields" });
            }
            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const player = playerService.createPlayer(playerName, socket.id, face);
            if (game.addPlayer(player)) {
                playerService.setPlayerGame(player.id, gameCode);
                socket.join(gameCode);
                emitToPlayers(io, game, "player-joined", (id) => ({
                    player: player.getPublicState(),
                    gameState: game.getGameState(id),
                }));
                callback({
                    success: true,
                    gameState: game.getGameState(player.id),
                    playerState: { ...player.getPrivateState(), token: player.token },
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
            // Someone whose browser is gone shouldn't hold up the table, or be dealt in.
            const isHere = (p: Player) => p.isConnected || p.id === game.hostPlayerId;
            const present = game.players.filter(isHere);
            if (!present.every((p) => p.isReady || p.id === game.hostPlayerId)) {
                return callback({ success: false, error: "Not everyone is ready." });
            }
            if (present.length < 2) {
                return callback({ success: false, error: "You need at least one more player." });
            }
            if (game.phase === GamePhase.WAITING) {
                for (const absent of game.players.filter((p) => !isHere(p))) {
                    game.removePlayer(absent.id);
                    playerService.removePlayerFromGame(absent.id);
                    playerService.removePlayer(absent.id);
                }
            }
            if (game.startGame()) {
                // Tells everyone in the lobby to move to the game page
                keepMoving(io, game);
                emitToPlayers(io, game, "game-started", (id) => game.getGameState(id));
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

function handleDisconnect(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return () => {
        try {
            const player = playerService.getPlayerBySocket(socket.id);
            if (player) {
                player.setConnectionStatus(false);
                player.updateLastSeen();
                const gameCode = playerService.getPlayerGameCode(player.id);
                const game = gameCode ? gameService.getGame(gameCode) : null;
                if (game) {
                    setTimeout(() => {
                        if (!player.isConnected) sync(io, game);
                    }, DISCONNECT_GRACE_MS);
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
            const { playerId, gameCode, token } = data;
            if (!playerId || !gameCode) {
                return callback({ success: false, error: "Missing reconnection data" });
            }
            const game = gameService.getGame(gameCode);
            if (!game) return callback({ success: false, error: "Game not found" });

            const returning = game.getPlayerById(playerId);
            if (returning && !returning.hasLeft && token === returning.token) {
                playerService.updatePlayerSocket(playerId, socket.id);
                game.reconnectPlayer(playerId, socket.id);
                socket.join(gameCode);
                sync(io, game);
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

            sync(io, game);
            callback({ success: true, immediate: result.immediate });
        } catch (error) {
            console.error("Error performing action:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

function handleStartNamingCoup(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return (data: any) => {
        try {
            const player = playerService.getPlayerBySocket(socket.id);
            const gameCode = player && playerService.getPlayerGameCode(player.id);
            const game = gameCode && gameService.getGame(gameCode);
            if (!player || !game) return;
            if (game.startNamingCoup(player.id, data?.targetId).success) sync(io, game);
        } catch (error) {
            console.error("Error starting to name a Coup:", error);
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

            const result = game.answerClaim(player.id, response as ResponseType, cardClaimed, isDouble, redirectTargetId);
            if (!result.success) return callback({ success: false, error: result.error });

            sync(io, game);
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

            const result = game.answerBlock(player.id, response as ResponseType);
            if (!result.success) return callback({ success: false, error: result.error });

            sync(io, game);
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
            sync(io, game);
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

            sync(io, game);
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

            if (!game.getPlayerById(player.id)) return callback({ success: false, error: "Not in a game" });
            if (game.phase !== GamePhase.ENDED) {
                return callback({ success: false, error: "This game isn't over yet." });
            }
            if (game.hostPlayerId !== player.id) {
                // Only the host resets, unless they're gone: then whoever asks takes over.
                if (game.getPlayerById(game.hostPlayerId)?.isConnected) {
                    return callback({ success: false, error: "Only the host can start a new game." });
                }
                game.hostPlayerId = player.id;
            }
            game.resetGame();
            sync(io, game);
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

function handleLeaveGame(socket: Socket, io: Server, gameService: GameService, playerService: PlayerService) {
    return (_data: any, callback: Function) => {
        try {
            const player = playerService.getPlayerBySocket(socket.id);
            const gameCode = player && playerService.getPlayerGameCode(player.id);
            const game = gameCode ? gameService.getGame(gameCode) : null;
            if (player && gameCode && game) {
                game.leave(player.id);
                socket.leave(gameCode);
                playerService.removePlayerFromGame(player.id);
                playerService.removePlayer(player.id);
                if (game.isDeserted()) {
                    game.clearTimer();
                    gameService.removeGame(gameCode);
                } else {
                    sync(io, game);
                }
            }
            callback({ success: true });
        } catch (error) {
            console.error("Error leaving game:", error);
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

            sync(io, game);
            callback({ success: true });
        } catch (error) {
            console.error("Error readying up:", error);
            callback({ success: false, error: "Server error" });
        }
    };
}

/** The host adds an AI player to the lobby, or takes one out. */
function handleChangeBots(
    socket: Socket,
    io: Server,
    gameService: GameService,
    playerService: PlayerService,
    change: (game: Game, data: any) => boolean,
) {
    return (data: any, callback: Function) => {
        try {
            const player = playerService.getPlayerBySocket(socket.id);
            const gameCode = player && playerService.getPlayerGameCode(player.id);
            const game = gameCode ? gameService.getGame(gameCode) : null;
            if (!player || !game) return callback({ success: false, error: "Game not found" });
            if (game.hostPlayerId !== player.id) {
                return callback({ success: false, error: "Only the host can change the AI players." });
            }
            if (!change(game, data)) return callback({ success: false, error: "You can't change that right now." });
            sync(io, game);
            callback({ success: true });
        } catch (error) {
            console.error("Error changing AI players:", error);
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

    const changeBots = (change: (game: Game, data: any) => boolean) =>
        handleChangeBots(socket, io, gameService, playerService, change);
    socket.on("add-bot", changeBots((game) => !!game.addBot()));
    socket.on("remove-bot", changeBots((game, data) => game.removeBot(data?.botId)));

    // Game action events
    socket.on("perform-action", handlePerformAction(socket, io, gameService, playerService));
    socket.on("start-naming-coup", handleStartNamingCoup(socket, io, gameService, playerService));
    socket.on("respond-to-action", handleRespondToAction(socket, io, gameService, playerService));
    socket.on("respond-to-block", handleRespondToBlock(socket, io, gameService, playerService));
    socket.on("choose-card-to-lose", handleChooseCardToLose(socket, io, gameService, playerService));
    socket.on("choose-exchange-cards", handleChooseExchangeCards(socket, io, gameService, playerService));
    socket.on("reset-game", handleResetGame(socket, io, gameService, playerService));
    socket.on("end-game", handleEndGame(socket, io, gameService, playerService));

    socket.on("leave-game", handleLeaveGame(socket, io, gameService, playerService));

    // Chat events
    socket.on("send-chat-message", handleChatMessage(socket, io, gameService, playerService));

    // Connection events
    socket.on("disconnect", handleDisconnect(socket, io, gameService, playerService));
    socket.on("reconnect-to-game", handleReconnect(socket, io, gameService, playerService));
    socket.on("get-game-state", handleGetGameState(socket, io, gameService, playerService));

    console.log(`Registered game handlers for socket ${socket.id}`);
}
