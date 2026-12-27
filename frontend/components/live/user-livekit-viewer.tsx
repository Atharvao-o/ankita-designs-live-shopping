"use client";

import { useEffect } from "react";
import { LiveKitRoom, RoomAudioRenderer, VideoTrack, useAudioPlayback, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
import { VolumeX } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import { LiveKitConnection } from "@/lib/types";

export function UserLiveKitViewer({
  connection,
  className
}: {
  connection: LiveKitConnection;
  className?: string;
}) {
  if (connection.mode !== "real" || !connection.url || !connection.token) {
    return null;
  }

  return (
    <LiveKitRoom
      token={connection.token}
      serverUrl={connection.url}
      connect
      video={false}
      audio={false}
      data-lk-theme="default"
      className={className}
    >
      <VendorOnlyVideo />
      <RoomAudioRenderer />
      <SoundPrompt />
    </LiveKitRoom>
  );
}

/** Browsers, phones above all, keep sound off until the viewer taps. Any tap on the page counts. */
function SoundPrompt() {
  const { canPlayAudio, startAudio } = useAudioPlayback();

  useEffect(() => {
    if (canPlayAudio) return;
    // A refused attempt leaves the button up, so the next tap tries again.
    const start = () => void startAudio().catch(() => undefined);
    document.addEventListener("click", start);
    return () => document.removeEventListener("click", start);
  }, [canPlayAudio, startAudio]);

  if (canPlayAudio) return null;
  return (
    <button type="button" className={buttonStyles("primary", "absolute left-1/2 top-24 z-10 -translate-x-1/2 gap-2 whitespace-nowrap shadow-lg")}>
      <VolumeX className="h-5 w-5" aria-hidden />
      Tap for sound
    </button>
  );
}

function VendorOnlyVideo() {
  const mediaTracks = useTracks([Track.Source.ScreenShare, Track.Source.Camera], { onlySubscribed: true });
  const screenShareTrack =
    mediaTracks.find((trackRef) => !trackRef.participant.isLocal && trackRef.participant.identity.startsWith("vendor_") && trackRef.source === Track.Source.ScreenShare) ??
    mediaTracks.find((trackRef) => !trackRef.participant.isLocal && trackRef.source === Track.Source.ScreenShare);
  const cameraTrack =
    mediaTracks.find((trackRef) => !trackRef.participant.isLocal && trackRef.participant.identity.startsWith("vendor_") && trackRef.source === Track.Source.Camera) ??
    mediaTracks.find((trackRef) => !trackRef.participant.isLocal && trackRef.source === Track.Source.Camera);
  const vendorTrack =
    screenShareTrack ??
    cameraTrack;
  const isScreenShare = vendorTrack?.source === Track.Source.ScreenShare;

  if (!vendorTrack) {
    return (
      <div className="grid h-full place-items-center p-6 text-center" role="status">
        <div className="max-w-sm">
          <p className="text-xl font-bold text-white">The vendor is setting up</p>
          <p className="mt-2 text-sm leading-6 text-white/80">You&apos;re connected. The video starts as soon as they turn on the camera.</p>
        </div>
      </div>
    );
  }

  return (
    <VideoTrack
      trackRef={vendorTrack}
      className={`h-full w-full bg-black ${isScreenShare ? "object-contain" : "object-cover"}`}
      playsInline
    />
  );
}
