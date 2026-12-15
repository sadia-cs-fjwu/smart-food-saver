import { useEffect, useState } from "react";
import { io } from "socket.io-client";

const API_URL = import.meta.env.VITE_API_URL || "/api";
const API_ORIGIN = /^https?:\/\//i.test(API_URL)
  ? API_URL.replace(/\/api\/?$/, "")
  : undefined;
const socket = io(import.meta.env.VITE_SOCKET_URL || API_ORIGIN, {
  autoConnect: false,
  withCredentials: true,
});
let subscriberCount = 0;

export function useMarketplaceUpdates(onUpdate) {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    function handleUpdate(update) {
      if (!update || typeof update.listingId !== "string") return;
      onUpdate(update);
    }
    function handleConnect() {
      setConnected(true);
    }
    function handleDisconnect() {
      setConnected(false);
    }
    function handleConnectionError() {
      setConnected(false);
    }

    socket.on("listing:updated", handleUpdate);
    socket.on("order:placed", handleUpdate);
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectionError);
    subscriberCount += 1;
    if (subscriberCount === 1) socket.connect();

    return () => {
      socket.off("listing:updated", handleUpdate);
      socket.off("order:placed", handleUpdate);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectionError);
      subscriberCount -= 1;
      if (subscriberCount === 0) socket.disconnect();
    };
  }, [onUpdate]);

  return connected;
}
