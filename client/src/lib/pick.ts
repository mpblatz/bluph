import type { ActionType } from "../../../server/shared/types";

export interface PickState {
    /** An action waiting for its target. */
    action: ActionType | null;
    /** Waukegan Coup: the chosen player, while naming a card. */
    coupTargetId: string | null;
    redirecting: boolean;
    double: boolean;
    keep: string[];
}

export const NO_PICK: PickState = { action: null, coupTargetId: null, redirecting: false, double: false, keep: [] };
