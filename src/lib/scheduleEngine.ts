import { BroadcastSchedule, LayoutDesign, Playlist, PublishedDisplaySnapshot } from '../types/signage';

export function resolveScheduledBroadcast(
  snapshot: PublishedDisplaySnapshot,
  now: Date = new Date()
): { layout: LayoutDesign; playlist: Playlist | null } {
  const currentDay = now.getDay(); // 0-6
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayStr = `${yyyy}-${mm}-${dd}`;
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const currentTime = `${hh}:${min}`;

  const matchingSchedules: BroadcastSchedule[] = (snapshot.schedules || [])
    .filter((s) => {
      if (!s.enabled) return false;
      if (s.daysOfWeek.length > 0 && !s.daysOfWeek.includes(currentDay)) return false;
      if (s.startDate && todayStr < s.startDate) return false;
      if (s.endDate && todayStr > s.endDate) return false;
      if (s.startTime && currentTime < s.startTime) return false;
      if (s.endTime && currentTime > s.endTime) return false;
      return true;
    })
    .sort((a, b) => b.priority - a.priority);

  const activeRule = matchingSchedules[0];
  const resolvedLayout =
    (activeRule && snapshot.layouts.find((l) => l.id === activeRule.layoutId)) ||
    snapshot.activeLayout ||
    snapshot.layouts[0];

  const resolvedPlaylist =
    (activeRule && snapshot.playlists.find((p) => p.id === activeRule.playlistId)) ||
    snapshot.playlists.find((p) => p.isActive) ||
    snapshot.playlists[0] ||
    null;

  return {
    layout: resolvedLayout,
    playlist: resolvedPlaylist,
  };
}
