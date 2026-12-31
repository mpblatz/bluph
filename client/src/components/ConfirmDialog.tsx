import { useEffect, useRef } from "react";

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    body: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onClose: () => void;
}

export default function ConfirmDialog(props: ConfirmDialogProps) {
    const { open, title, body, confirmLabel, cancelLabel, onConfirm, onClose } = props;
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby="confirm-title"
            aria-describedby="confirm-body"
            className="rules-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl p-5"
            onClose={onClose}
            onClick={(e) => e.target === e.currentTarget && onClose()}
        >
            <h2 id="confirm-title" className="text-lg">
                {title}
            </h2>
            <p id="confirm-body" className="mt-1 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
                {body}
            </p>
            {/* The safe choice comes first, so it gets focus when the dialog opens. */}
            <div className="mt-5 flex flex-col gap-2">
                <button type="button" onClick={onClose} className="primary-button">
                    {cancelLabel}
                </button>
                <button
                    type="button"
                    onClick={onConfirm}
                    className="min-h-12 rounded-xl hover:bg-(--divider)"
                    style={{ color: "var(--error)" }}
                >
                    {confirmLabel}
                </button>
            </div>
        </dialog>
    );
}
