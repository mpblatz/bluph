/** True when the server says a saved game can't be rejoined, as opposed to a passing server error. */
export function isGameGone(error?: string): boolean {
    return error === "Game not found" || error === "Cannot reconnect";
}

export const SERVER_UNREACHABLE = "Couldn't reach the game server. Try again in a moment.";
