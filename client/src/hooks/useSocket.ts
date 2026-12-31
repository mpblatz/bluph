import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

export const useSocket = (serverUrl: string) => {
    const [socket, setSocket] = useState<Socket | null>(null);

    useEffect(() => {
        const newSocket = io(serverUrl, {
            transports: ["websocket", "polling"],
        });

        setSocket(newSocket);

        return () => {
            newSocket.disconnect();
        };
    }, [serverUrl]);

    return { socket };
};
