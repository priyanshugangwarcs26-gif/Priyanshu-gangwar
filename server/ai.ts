export type DescriptionSource = 'gemini' | 'mock';

export interface DraftDescriptionResult {
  description: string;
  source: DescriptionSource;
}

const AI_RATE_LIMIT_WINDOW_MS = 60_000;
const AI_RATE_LIMIT_MAX = 15;

const userRequestTimestamps = new Map<string, number[]>();

export function buildMockDescription(title: string, venue: string): string {
  const cleanTitle = title.trim() || 'this campus session';
  const cleanVenue = venue.trim() || 'the main campus venue';
  const t = cleanTitle.toLowerCase();

  if (
    t.includes('music') ||
    t.includes('band') ||
    t.includes('concert') ||
    t.includes('dance') ||
    t.includes('drama') ||
    t.includes('theatre') ||
    t.includes('cultural') ||
    t.includes('fest') ||
    t.includes('carnival') ||
    t.includes('poetry')
  ) {
    return `Join fellow students at ${cleanVenue} for "${cleanTitle}". Experience live campus performances, cultural showcases, and creative student talent in a welcoming setting. Please arrive 15 minutes early for entry and seat check-in.`;
  }

  if (
    t.includes('hackathon') ||
    t.includes('ctf') ||
    t.includes('programming') ||
    t.includes('robot') ||
    t.includes('sprint') ||
    t.includes('contest')
  ) {
    return `Join fellow students at ${cleanVenue} for "${cleanTitle}". Expect hands-on problem solving, live technical challenges, and collaborative peer feedback led by student organizers. Please bring your student ID and arrive 10 minutes early for check-in.`;
  }

  return `Join fellow students at ${cleanVenue} for "${cleanTitle}". Expect an interactive session featuring practical walkthroughs, peer discussion, and Q&A with student organizers. Please arrive 10 minutes early for check-in.`;
}

function checkAndRecordAiQuota(userId: string): boolean {
  const now = Date.now();
  const recent = (userRequestTimestamps.get(userId) ?? []).filter(
    (ts) => now - ts < AI_RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= AI_RATE_LIMIT_MAX) {
    userRequestTimestamps.set(userId, recent);
    return false;
  }
  recent.push(now);
  userRequestTimestamps.set(userId, recent);
  return true;
}

export async function draftEventDescription(
  userId: string,
  title: string,
  venue: string
): Promise<{ result?: DraftDescriptionResult; rateLimited?: boolean }> {
  if (!checkAndRecordAiQuota(userId)) {
    return { rateLimited: true };
  }

  const cleanTitle = title.trim().slice(0, 160) || 'Campus Event';
  const cleanVenue = venue.trim().slice(0, 160) || 'Main Campus Venue';

  return {
    result: {
      description: buildMockDescription(cleanTitle, cleanVenue),
      source: 'mock',
    },
  };
}
