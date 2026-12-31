import { FACES } from "../../../server/shared/faces";

/**
 * A player's picture. Decorative: their name is always next to it.
 * The art is 32px, so keep the inside of the border at a multiple of 16px or the pixels turn uneven.
 */
export default function Face({ face, className = "" }: { face: number; className?: string }) {
    const { color, src } = FACES[face] ?? FACES[0];
    return (
        <span
            aria-hidden="true"
            className={`block shrink-0 rounded-lg overflow-hidden ${className}`}
            style={{ background: color }}
        >
            <img src={src} alt="" draggable={false} className="block w-full h-full [image-rendering:pixelated]" />
        </span>
    );
}
