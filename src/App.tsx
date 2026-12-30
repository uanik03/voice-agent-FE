import { useEffect, useState } from "react";
import { type CallStatus, useCall } from "./useCall";

type ServerStatus = "checking" | "connected" | "not reachable";

const CALL_LABELS: Record<CallStatus, string> = {
  idle: "Not in a call",
  connecting: "Connecting…",
  connected: "In a call",
};

export function App() {
  const [server, setServer] = useState<ServerStatus>("checking");
  const { status, error, transcript, start, hangUp } = useCall();

  useEffect(() => {
    fetch("/api/health")
      .then((response) => setServer(response.ok ? "connected" : "not reachable"))
      .catch(() => setServer("not reachable"));
  }, []);

  return (
    <main>
      <h1>Voice bot</h1>
      <p>Server: {server}</p>
      <p role="status">{CALL_LABELS[status]}</p>
      {status === "idle" ? (
        <button onClick={start}>Call</button>
      ) : (
        <button onClick={hangUp}>Hang up</button>
      )}
      {error && <p role="alert">{error}</p>}
      <h2>You said</h2>
      <div role="log">
        {transcript.map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </div>
    </main>
  );
}
