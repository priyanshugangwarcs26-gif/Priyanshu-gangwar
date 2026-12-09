export interface EventCoverOption {
  id: string;
  label: string;
  url: string;
}

export const EVENT_COVER_OPTIONS: EventCoverOption[] = [
  {
    id: 'systems',
    label: 'Systems & Coding Lab',
    url: '/src/assets/images/event_systems_workshop_1796796900413.jpg',
  },
  {
    id: 'robotics',
    label: 'Robotics & Hardware',
    url: '/src/assets/images/event_robotics_sprint_1796796900960.jpg',
  },
  {
    id: 'design',
    label: 'Design Studio Critique',
    url: '/src/assets/images/event_design_critique_1796796900994.jpg',
  },
  {
    id: 'symposium',
    label: 'Auditorium Symposium',
    url: '/src/assets/images/event_auditorium_symposium_1796796901894.jpg',
  },
  {
    id: 'hackathon',
    label: 'Hackathon & CTF Contest',
    url: '/src/assets/images/event_cybersecurity_ctf_1796796901759.jpg',
  },
  {
    id: 'pitch',
    label: 'Pitch & Campus Seminar',
    url: '/src/assets/images/event_entrepreneurship_pitch_1796796902606.jpg',
  },
  {
    id: 'music',
    label: 'Music & Band Night',
    url: '/src/assets/images/cultural_music_fest_1796799561076.jpg',
  },
  {
    id: 'dance',
    label: 'Classical & Folk Dance',
    url: '/src/assets/images/cultural_dance_night_1796799561960.jpg',
  },
  {
    id: 'theatre',
    label: 'Theatre & Drama Stage',
    url: '/src/assets/images/cultural_drama_theatre_1796799561659.jpg',
  },
  {
    id: 'arts',
    label: 'Fine Arts & Photo Gallery',
    url: '/src/assets/images/cultural_art_exhibition_1796799562875.jpg',
  },
  {
    id: 'literary',
    label: 'Literary & Poetry Open Mic',
    url: '/src/assets/images/cultural_literary_openmic_1796799563119.jpg',
  },
  {
    id: 'carnival',
    label: 'Cultural Heritage Carnival',
    url: '/src/assets/images/cultural_heritage_carnival_1796799562831.jpg',
  },
];

export function resolveEventImage(title: string, explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl;
  const t = title.toLowerCase();

  // Cultural event categories
  if (
    t.includes('music') ||
    t.includes('band') ||
    t.includes('concert') ||
    t.includes('crescendo') ||
    t.includes('swarang') ||
    t.includes('tarang') ||
    t.includes('unplugged')
  ) {
    return EVENT_COVER_OPTIONS[6].url;
  }
  if (
    t.includes('dance') ||
    t.includes('nritya') ||
    t.includes('choreo') ||
    t.includes('rhythm') ||
    t.includes('folk')
  ) {
    return EVENT_COVER_OPTIONS[7].url;
  }
  if (
    t.includes('drama') ||
    t.includes('theatre') ||
    t.includes('theater') ||
    t.includes('rangmanch') ||
    t.includes('natak') ||
    t.includes('street play')
  ) {
    return EVENT_COVER_OPTIONS[8].url;
  }
  if (
    t.includes('fine art') ||
    t.includes('painting') ||
    t.includes('photography') ||
    t.includes('kalakriti') ||
    t.includes('kala ') ||
    t.includes('exhibition') ||
    t.includes('canvas')
  ) {
    return EVENT_COVER_OPTIONS[9].url;
  }
  if (
    t.includes('poetry') ||
    t.includes('literary') ||
    t.includes('literature') ||
    t.includes('open mic') ||
    t.includes('open-mic') ||
    t.includes('kavyanjali') ||
    t.includes('sukhan') ||
    t.includes('zine')
  ) {
    return EVENT_COVER_OPTIONS[10].url;
  }
  if (
    t.includes('cultural') ||
    t.includes('carnival') ||
    t.includes('heritage') ||
    t.includes('sanskriti') ||
    t.includes('utsav') ||
    t.includes('mela') ||
    t.includes('fest')
  ) {
    return EVENT_COVER_OPTIONS[11].url;
  }

  // Academic & technical event categories
  if (t.includes('robot') || t.includes('embedded') || t.includes('hardware')) {
    return EVENT_COVER_OPTIONS[1].url;
  }
  if (
    t.includes('hci') ||
    t.includes('design thinking') ||
    t.includes('product critique studio') ||
    t.includes('interaction')
  ) {
    return EVENT_COVER_OPTIONS[2].url;
  }
  if (
    t.includes('symposium') ||
    t.includes('colloquium') ||
    t.includes('seminar') ||
    t.includes('ecology')
  ) {
    return EVENT_COVER_OPTIONS[3].url;
  }
  if (
    t.includes('cyber') ||
    t.includes('ctf') ||
    t.includes('programming') ||
    t.includes('code sprint') ||
    t.includes('contest')
  ) {
    return EVENT_COVER_OPTIONS[4].url;
  }
  if (t.includes('pitch') || t.includes('startup') || t.includes('portfolio')) {
    return EVENT_COVER_OPTIONS[5].url;
  }
  return EVENT_COVER_OPTIONS[0].url;
}
