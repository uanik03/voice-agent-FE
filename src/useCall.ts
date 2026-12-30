import { useCallback, useEffect, useRef, useState } from "react";

export type CallStatus = "idle" | "connecting" | "connected";

/** What the server sends over the data channel. */
interface ServerMessage {
  type: "transcript";
  text: string;
}

interface ActiveCall {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  microphone?: MediaStream;
}

function microphoneError(error: unknown): Error {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return new Error("Allow microphone access to start a call.");
  if (name === "NotFoundError") return new Error("No microphone was found.");
  return new Error("The microphone could not be opened.");
}

/** The offer is sent once, so it must already contain the browser's network routes. */
async function gatherRoutes(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return;
  await new Promise<void>((resolve) => {
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") resolve();
    });
    setTimeout(resolve, 3000); // go ahead with the routes found so far
  });
}

async function sendOffer(offer: RTCSessionDescription | null): Promise<RTCSessionDescriptionInit> {
  const response = await fetch("/api/offer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(offer),
  }).catch(() => null);
  if (!response?.ok) throw new Error("The server could not start the call. Is it running?");
  return response.json();
}

export function useCall() {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string[]>([]);
  const active = useRef<ActiveCall | null>(null);

  const hangUp = useCallback(() => {
    const call = active.current;
    active.current = null;
    call?.microphone?.getTracks().forEach((track) => track.stop());
    call?.pc.close();
    if (call) call.audio.srcObject = null;
    setStatus("idle");
  }, []);

  const start = useCallback(async () => {
    if (active.current) return;
    const pc = new RTCPeerConnection();
    const call: ActiveCall = { pc, audio: new Audio() };
    active.current = call;
    // The caller can hang up during any of the waits below.
    const ended = () => active.current !== call;
    const fail = (message: string) => {
      if (ended()) return;
      hangUp();
      setError(message);
    };

    setError(null);
    setTranscript([]);
    setStatus("connecting");
    call.audio.autoplay = true;
    pc.ontrack = ({ track }) => {
      call.audio.srcObject = new MediaStream([track]);
    };
    // Created before the offer, so the offer includes it.
    pc.createDataChannel("events").onmessage = ({ data }) => {
      if (ended()) return;
      const message: ServerMessage = JSON.parse(data);
      if (message.type === "transcript") setTranscript((lines) => [...lines, message.text]);
    };
    pc.onconnectionstatechange = () => {
      if (ended()) return;
      if (pc.connectionState === "connected") setStatus("connected");
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        fail("The call was disconnected.");
      }
    };

    try {
      const microphone = await navigator.mediaDevices
        .getUserMedia({ audio: true })
        .catch((e: unknown) => {
          throw microphoneError(e);
        });
      if (ended()) {
        microphone.getTracks().forEach((track) => track.stop());
        return;
      }
      call.microphone = microphone;
      microphone.getTracks().forEach((track) => pc.addTrack(track, microphone));

      await pc.setLocalDescription();
      await gatherRoutes(pc);
      if (ended()) return;
      const answer = await sendOffer(pc.localDescription);
      if (ended()) return;
      await pc.setRemoteDescription(answer);
    } catch (e) {
      fail(e instanceof Error ? e.message : "The call could not be started.");
    }
  }, [hangUp]);

  useEffect(() => hangUp, [hangUp]);

  return { status, error, transcript, start, hangUp };
}
