import { useEffect, useId, useRef, useState } from "react";
import { FACES } from "../../../server/shared/faces";
import Face from "./Face";

interface NameFieldProps {
    name: string;
    onNameChange: (name: string) => void;
    /** Null until they pick one. */
    face: number | null;
    onFaceChange: (face: number) => void;
}

/** Your name and your face. The faces stay open until one is picked; press it to choose another. */
export default function NameField({ name, onNameChange, face, onFaceChange }: NameFieldProps) {
    const id = useId();
    const [choosing, setChoosing] = useState(true);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const trayRef = useRef<HTMLDivElement>(null);

    // Open with the current face in view.
    useEffect(() => {
        const tray = trayRef.current;
        const current = tray?.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (choosing && tray && current) tray.scrollTop = current.offsetTop - tray.clientHeight / 2 + 22;
    }, [choosing]);

    return (
        <div
            className="flex flex-col gap-1.5 text-sm"
            onKeyDown={(e) => {
                if (e.key !== "Escape" || !choosing || face === null) return;
                setChoosing(false);
                toggleRef.current?.focus();
            }}
        >
            <label htmlFor={`${id}-name`}>Your name</label>
            <div className="flex items-center gap-2.5">
                <button
                    ref={toggleRef}
                    type="button"
                    onClick={() => setChoosing(face === null || !choosing)}
                    aria-expanded={choosing}
                    aria-controls={`${id}-faces`}
                    aria-label={face === null ? "Pick your face" : `Your face: ${FACES[face].label}. Change it`}
                    className="shrink-0 rounded-lg transition-transform hover:scale-105"
                >
                    {face === null ? (
                        <span
                            aria-hidden="true"
                            className="w-13 h-13 rounded-lg border-2 border-dashed border-(--text-muted) flex items-center justify-center text-2xl"
                            style={{ color: "var(--text-muted)" }}
                        >
                            ?
                        </span>
                    ) : (
                        <Face face={face} className="w-13 h-13 border-2 border-(--text)" />
                    )}
                </button>
                <input
                    id={`${id}-name`}
                    type="text"
                    autoComplete="nickname"
                    value={name}
                    onChange={(e) => onNameChange(e.target.value)}
                    className="field flex-1 min-w-0"
                />
            </div>
            <div id={`${id}-faces`} role="group" aria-label="Choose your face" hidden={!choosing} className="mt-1">
                <p className="mb-1">Pick a face</p>
                <div
                    ref={trayRef}
                    className="relative grid grid-cols-6 justify-items-center max-h-39 overflow-y-auto overscroll-contain"
                >
                    {choosing &&
                        FACES.map((option, i) => (
                            <button
                                key={option.label}
                                type="button"
                                aria-label={option.label}
                                aria-pressed={i === face}
                                onClick={() => {
                                    onFaceChange(i);
                                    setChoosing(false);
                                    toggleRef.current?.focus();
                                }}
                                className="w-11 h-11 rounded-lg flex items-center justify-center transition-transform hover:scale-110"
                            >
                                <Face
                                    face={i}
                                    className={`w-9 h-9 border-2 ${i === face ? "border-(--text)" : "border-transparent"}`}
                                />
                            </button>
                        ))}
                </div>
            </div>
        </div>
    );
}
