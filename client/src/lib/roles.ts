import { Anchor, Crown, Handshake, Shield, Sword, type LucideIcon } from "lucide-react";
import type { CardType } from "../../../server/shared/types";

/** One color per role, shared by the cards and every reference to a role in the rules. */
export const ROLE_STYLES: Record<`${CardType}`, { card: string; dot: string; icon: LucideIcon }> = {
    duke: { card: "bg-yellow-700 border-yellow-400 text-white", dot: "bg-amber-500", icon: Crown },
    assassin: { card: "bg-purple-700 border-purple-400 text-white", dot: "bg-purple-400", icon: Sword },
    captain: { card: "bg-blue-600 border-blue-400 text-white", dot: "bg-blue-500", icon: Anchor },
    ambassador: { card: "bg-emerald-700 border-emerald-400 text-white", dot: "bg-emerald-500", icon: Handshake },
    contessa: { card: "bg-red-600 border-red-400 text-white", dot: "bg-red-500", icon: Shield },
};
