import { Anchor, Crown, Handshake, Shield, Sword, type LucideIcon } from "lucide-react";
import type { CardType } from "../../../server/shared/types";

/** One color per role, shared by the cards and every reference to a role in the rules. */
export const ROLE_STYLES: Record<`${CardType}`, { card: string; dot: string; icon: LucideIcon }> = {
    duke: { card: "bg-yellow-700 border-yellow-400 text-white", dot: "bg-yellow-700", icon: Crown },
    assassin: { card: "bg-purple-700 border-purple-400 text-white", dot: "bg-purple-700", icon: Sword },
    captain: { card: "bg-blue-600 border-blue-400 text-white", dot: "bg-blue-600", icon: Anchor },
    ambassador: { card: "bg-emerald-700 border-emerald-400 text-white", dot: "bg-emerald-700", icon: Handshake },
    contessa: { card: "bg-red-600 border-red-400 text-white", dot: "bg-red-600", icon: Shield },
};
