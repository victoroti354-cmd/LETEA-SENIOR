'use client';

import { useState } from 'react';

type PathwayOption = { id: string; name: string };
type TrackOption = { id: string; name: string; pathway_id: string };

export default function PathwayTrackFields({
  pathways,
  tracks,
  initialPathwayId = '',
  initialTrackId = '',
}: {
  pathways: PathwayOption[];
  tracks: TrackOption[];
  initialPathwayId?: string;
  initialTrackId?: string;
}) {
  const [pathwayId, setPathwayId] = useState(initialPathwayId);
  const [trackId, setTrackId] = useState(initialTrackId);
  const availableTracks = tracks.filter((track) => track.pathway_id === pathwayId);

  function renderTrackOptions() {
    if (pathwayId) {
      return availableTracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>);
    }

    return pathways.map((pathway) => {
      const pathwayTracks = tracks.filter((track) => track.pathway_id === pathway.id);
      return pathwayTracks.length ? (
        <optgroup key={pathway.id} label={pathway.name}>
          {pathwayTracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}
        </optgroup>
      ) : null;
    });
  }

  return (
    <>
      <select
        name="pathway_id"
        aria-label="Pathway"
        value={pathwayId}
        onChange={(event) => {
          setPathwayId(event.target.value);
          setTrackId('');
        }}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
      >
        <option value="">No pathway</option>
        {pathways.map((pathway) => <option key={pathway.id} value={pathway.id}>{pathway.name}</option>)}
      </select>
      <select
        name="track_id"
        aria-label="Track"
        value={trackId}
        onChange={(event) => {
          const nextTrackId = event.target.value;
          const track = tracks.find((option) => option.id === nextTrackId);
          setTrackId(nextTrackId);
          if (track) setPathwayId(track.pathway_id);
        }}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
      >
        <option value="">No track (optional)</option>
        {renderTrackOptions()}
      </select>
    </>
  );
}
