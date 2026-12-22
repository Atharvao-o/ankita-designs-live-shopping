"use client";

import { LiveKitRoom, RoomAudioRenderer, VideoTrack, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";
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
    </LiveKitRoom>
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
