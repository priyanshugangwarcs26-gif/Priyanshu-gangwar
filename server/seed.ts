import type Database from 'better-sqlite3';
import { pathToFileURL } from 'node:url';
import 'dotenv/config';
import { ALL_UNIVERSITIES } from '../src/data/nirfInstitutions';
import { EVENT_COVER_OPTIONS, resolveEventImage } from '../src/utils/eventImages';
import type { EventRecord, Registration, User } from '../src/types';
import { createDatabase } from './db';

function daysFromNowIso(daysOffset: number, hour = 16, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const SEED_USERS: User[] = [
  {
    id: 'user-org-1',
    name: 'Rohan Mehta',
    roll_no: 'ORG-DTU-01',
    email: 'rohan.mehta@dtu.ac.in',
    university_id: 'u1',
    role: 'organizer',
  },
  {
    id: 'user-org-2',
    name: 'Meera Kulkarni',
    roll_no: 'ORG-PIT-02',
    email: 'meera.kulkarni@pit.edu.in',
    university_id: 'u3',
    role: 'organizer',
  },
  {
    id: 'user-stu-1',
    name: 'Asha Verma',
    roll_no: '21CS045',
    email: 'asha.verma@dtu.ac.in',
    university_id: 'u1',
    role: 'student',
  },
  {
    id: 'user-stu-2',
    name: 'Kabir Nair',
    roll_no: '22ME108',
    email: 'kabir.nair@dtu.ac.in',
    university_id: 'u1',
    role: 'student',
  },
  {
    id: 'user-stu-3',
    name: 'Diya Sharma',
    roll_no: '23EC019',
    email: 'diya.sharma@dtu.ac.in',
    university_id: 'u1',
    role: 'student',
  },
  {
    id: 'user-stu-4',
    name: 'Ishaan Kapoor',
    roll_no: '21CE082',
    email: 'ishaan.kapoor@dtu.ac.in',
    university_id: 'u1',
    role: 'student',
  },
  {
    id: 'user-stu-5',
    name: 'Neha Bansal',
    roll_no: '22IT034',
    email: 'neha.bansal@dtu.ac.in',
    university_id: 'u1',
    role: 'student',
  },
  {
    id: 'user-stu-6',
    name: 'Arjun Tiwari',
    roll_no: '21BA114',
    email: 'arjun.tiwari@lsu.ac.in',
    university_id: 'u2',
    role: 'student',
  },
  {
    id: 'user-stu-7',
    name: 'Sneha Patel',
    roll_no: '22CS077',
    email: 'sneha.patel@lsu.ac.in',
    university_id: 'u2',
    role: 'student',
  },
  {
    id: 'user-stu-8',
    name: 'Vikram Joshi',
    roll_no: '21IT032',
    email: 'vikram.joshi@pit.edu.in',
    university_id: 'u3',
    role: 'student',
  },
  {
    id: 'user-stu-9',
    name: 'Riya Deshmukh',
    roll_no: '23CS091',
    email: 'riya.deshmukh@pit.edu.in',
    university_id: 'u3',
    role: 'student',
  },
  {
    id: 'user-stu-10',
    name: 'Ananya Iyer',
    roll_no: '23PH014',
    email: 'ananya.iyer@csc.ac.in',
    university_id: 'u4',
    role: 'student',
  },
  {
    id: 'user-stu-11',
    name: 'Siddharth Rao',
    roll_no: '22BT056',
    email: 'siddharth.rao@csc.ac.in',
    university_id: 'u4',
    role: 'student',
  },
];

interface TrackTemplate {
  title: string;
  venue: string;
  capacity: number;
  open_to_all: boolean;
  description: string;
  image_url: string;
}

const TECH_EVENT_TRACKS: TrackTemplate[] = [
  {
    title: 'Applied Systems & Cloud Architecture Workshop',
    venue: 'Computer Centre · Lab 2',
    capacity: 35,
    open_to_all: false,
    description:
      'Hands-on collaborative build sprint covering distributed architectures, testing workflows, and cloud tooling.',
    image_url: EVENT_COVER_OPTIONS[0].url,
  },
  {
    title: 'Inter-Collegiate Robotics & Embedded Systems Showcase',
    venue: 'Central Seminar Hall',
    capacity: 50,
    open_to_all: true,
    description:
      'Live hardware demonstrations, autonomous rover trials, and Q&A with student robotics teams.',
    image_url: EVENT_COVER_OPTIONS[1].url,
  },
  {
    title: 'Design Thinking & Product Critique Studio',
    venue: 'Innovation & Design Studio',
    capacity: 28,
    open_to_all: false,
    description:
      'Peer-led studio review for campus product prototypes, usability testing, and accessible interface design.',
    image_url: EVENT_COVER_OPTIONS[2].url,
  },
  {
    title: 'Annual Tech & Systems Engineering Colloquium',
    venue: 'Main Auditorium',
    capacity: 60,
    open_to_all: true,
    description:
      'Inter-campus keynote sessions, student research lightning talks, and live technical demos hosted on campus.',
    image_url: EVENT_COVER_OPTIONS[3].url,
  },
  {
    title: 'Cybersecurity & Capture-the-Flag Qualifier',
    venue: 'Information Technology Wing · Lab 4',
    capacity: 40,
    open_to_all: true,
    description:
      'Timed security challenge spanning web forensics, cryptography puzzles, and network defence.',
    image_url: EVENT_COVER_OPTIONS[4].url,
  },
  {
    title: 'Campus Entrepreneurship & Startup Pitch Day',
    venue: 'Incubation Centre · Seminar Hall',
    capacity: 55,
    open_to_all: false,
    description:
      'Early-stage student founders pitch prototypes to alumni mentors and campus innovation fellows.',
    image_url: EVENT_COVER_OPTIONS[5].url,
  },
];

const CULTURAL_EVENT_TRACKS: TrackTemplate[] = [
  {
    title: 'Swarang Live Campus Music & Band Night',
    venue: 'Open-Air Amphitheatre',
    capacity: 120,
    open_to_all: true,
    description:
      'Evening outdoor concert featuring college indie bands, acoustic sets, and student vocal ensembles under courtyard lights.',
    image_url: EVENT_COVER_OPTIONS[6].url,
  },
  {
    title: 'Nritya Inter-Collegiate Dance & Choreography Showcase',
    venue: 'Cultural Auditorium · Main Stage',
    capacity: 95,
    open_to_all: true,
    description:
      'Vibrant showcase of classical, folk, and contemporary group choreography presented by campus dance collectives.',
    image_url: EVENT_COVER_OPTIONS[7].url,
  },
  {
    title: 'Rangmanch Theatre & Nukkad Natak Festival',
    venue: 'Black Box Cultural Stage',
    capacity: 65,
    open_to_all: false,
    description:
      'Student-directed stage plays, improv skits, and socially resonant street theatre performances.',
    image_url: EVENT_COVER_OPTIONS[8].url,
  },
  {
    title: 'Kalakriti Fine Arts & Photography Exhibition',
    venue: 'Fine Arts Gallery Atrium',
    capacity: 75,
    open_to_all: true,
    description:
      'Curated campus gallery displaying student paintings, charcoal sketches, ceramic crafts, and street photography.',
    image_url: EVENT_COVER_OPTIONS[9].url,
  },
  {
    title: 'Kavyanjali Literary Fest & Poetry Open Mic',
    venue: 'Stone Courtyard Amphitheatre',
    capacity: 55,
    open_to_all: true,
    description:
      'Twilight open-mic session for student poets, bilingual storytellers, and literary club spoken-word performers.',
    image_url: EVENT_COVER_OPTIONS[10].url,
  },
  {
    title: 'Sanskriti Annual Cultural Heritage Carnival',
    venue: 'Central Campus Quad',
    capacity: 150,
    open_to_all: true,
    description:
      'Festive campus carnival celebrating regional crafts, folk music booths, cultural showcases, and student food stalls.',
    image_url: EVENT_COVER_OPTIONS[11].url,
  },
];

function buildSeedEventsAndRegistrations(): {
  events: EventRecord[];
  registrations: Registration[];
} {
  const events: EventRecord[] = [
    {
      id: 'evt-1',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Applied Systems Design & Latency Lab',
      venue: 'Engineering Block B · Room 302',
      start_at: daysFromNowIso(2, 16, 0),
      capacity: 5,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[0].url,
      description:
        'Hands-on architecture clinic covering queue backpressure, distributed caching patterns, and p99 profiling with live student benchmarks.',
    },
    {
      id: 'evt-2',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Autonomous Robotics Build Sprint',
      venue: 'Mechatronics Hangar · Bay 2',
      start_at: daysFromNowIso(3, 14, 30),
      capacity: 4,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[1].url,
      description:
        'Team assembly and PID tuning sprint for line-following and obstacle-avoidance rovers. Soldering stations and microcontroller kits provided.',
    },
    {
      id: 'evt-3',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Human-Computer Interaction Studio Critique',
      venue: 'Design Annex · Studio 104',
      start_at: daysFromNowIso(4, 17, 0),
      capacity: 3,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[2].url,
      description:
        'Small-group critique session for student prototypes focusing on accessibility, spatial hierarchy, and keyboard navigation flows.',
    },
    {
      id: 'evt-4',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title:
        'Inter-University Annual Symposium on Sustainable Urban Infrastructure, Smart Grids, Renewable Micro-Systems, and Resilient Campus Architecture 2026',
      venue: 'Central Convocation Auditorium',
      start_at: daysFromNowIso(6, 10, 0),
      capacity: 40,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[3].url,
      description:
        'Full-day inter-university keynote panels, faculty research showcases, and student poster demonstrations on sustainable campus engineering.',
    },
    {
      id: 'evt-5',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Open Source Tooling & Git Workflows Workshop',
      venue: 'Computer Centre · Lab 1',
      start_at: daysFromNowIso(-6, 15, 0),
      capacity: 30,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[0].url,
      description:
        'Practical walkthrough of branching models, interactive rebasing, CI checks, and contributing first pull requests to campus OSS repositories.',
    },
    {
      id: 'evt-6',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Competitive Programming Mock Contest',
      venue: 'Academic Complex · Hall 201',
      start_at: daysFromNowIso(8, 18, 0),
      capacity: 20,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[4].url,
      description:
        'Two-hour timed algorithmic round featuring graph traversal, dynamic programming, and interactive problem sets followed by editorial walkthroughs.',
    },
    {
      id: 'evt-7',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Product Critique & Portfolio Review Night',
      venue: 'Innovation Hub · Seminar Room A',
      start_at: daysFromNowIso(11, 17, 30),
      capacity: 18,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[5].url,
      description:
        'Bring your case studies, shipped side projects, or technical portfolios for structured peer review and recruiter-style feedback.',
    },
    {
      id: 'evt-8',
      organizer_id: 'user-org-1',
      university_id: 'u2',
      title: 'Modern Literature & Campus Zine Collective',
      venue: 'Arts Pavilion · Reading Hall',
      start_at: daysFromNowIso(5, 16, 30),
      capacity: 25,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[10].url,
      description:
        'Collaborative zine editing, bilingual poetry readings, and risograph print planning for the winter semester student anthology.',
    },
    {
      id: 'evt-9',
      organizer_id: 'user-org-2',
      university_id: 'u3',
      title: 'National Collegiate Cybersecurity CTF Finals',
      venue: 'Main Auditorium · Cyber Arena',
      start_at: daysFromNowIso(7, 11, 0),
      capacity: 50,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[4].url,
      description:
        'Inter-campus jeopardy-style Capture the Flag covering web exploitation, reverse engineering, cryptography, and digital forensics.',
    },
    {
      id: 'evt-10',
      organizer_id: 'user-org-2',
      university_id: 'u3',
      title: 'Quantitative Modelling & Risk Seminar',
      venue: 'School of Computing · Room 410',
      start_at: daysFromNowIso(9, 15, 0),
      capacity: 30,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[3].url,
      description:
        'Introduction to stochastic simulations, backtesting pitfalls, and numerical stability in Python and Julia notebooks.',
    },
    {
      id: 'evt-11',
      organizer_id: 'user-org-2',
      university_id: 'u4',
      title: 'Coastal Ecology & Bio-Acoustics Field Briefing',
      venue: 'Life Sciences Annex · Theatre 2',
      start_at: daysFromNowIso(12, 9, 30),
      capacity: 24,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[3].url,
      description:
        'Pre-expedition orientation on hydrophone deployment, estuarine biodiversity transects, and open-data field logging protocols.',
    },
    // Cultural events across the 4 primary anchor universities
    {
      id: 'evt-12',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Tarang Annual Cultural Music & Band Night',
      venue: 'DTU Open-Air Amphitheatre',
      start_at: daysFromNowIso(5, 18, 30),
      capacity: 120,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[6].url,
      description:
        'Flagship campus music evening featuring college rock bands, indie acoustic sets, and student soloists under courtyard lights.',
    },
    {
      id: 'evt-13',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Nritya Classical & Folk Dance Showcase',
      venue: 'BR Ambedkar Auditorium',
      start_at: daysFromNowIso(9, 17, 0),
      capacity: 4,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[7].url,
      description:
        'Celebrating classical, folk, and fusion choreography by campus dance societies with live percussion accompaniment.',
    },
    {
      id: 'evt-14',
      organizer_id: 'user-org-1',
      university_id: 'u1',
      title: 'Kala Fine Arts & Campus Photography Exhibition',
      venue: 'Exhibition Atrium · Central Block',
      start_at: daysFromNowIso(10, 11, 30),
      capacity: 6,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[9].url,
      description:
        'Student-curated visual arts showcase featuring oil paintings, campus photojournalism, and interactive sculpture installations.',
    },
    {
      id: 'evt-15',
      organizer_id: 'user-org-1',
      university_id: 'u2',
      title: 'Rangmanch Theatre & Street Play Festival',
      venue: 'LSU Cultural Drama Hall',
      start_at: daysFromNowIso(4, 17, 15),
      capacity: 4,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[8].url,
      description:
        'Inter-department stage drama, experimental one-act plays, and courtyard nukkad natak performances.',
    },
    {
      id: 'evt-16',
      organizer_id: 'user-org-1',
      university_id: 'u2',
      title: 'Utsav Campus Heritage Carnival & Cultural Mela',
      venue: 'Lotus Quad Courtyard',
      start_at: daysFromNowIso(7, 15, 30),
      capacity: 140,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[11].url,
      description:
        'Afternoon cultural carnival with traditional craft pavilions, folk performances, and international student club stalls.',
    },
    {
      id: 'evt-17',
      organizer_id: 'user-org-2',
      university_id: 'u3',
      title: 'Sukhan Acoustic Poetry & Open-Mic Evening',
      venue: 'Stone Steps Amphitheatre',
      start_at: daysFromNowIso(3, 18, 0),
      capacity: 4,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[10].url,
      description:
        'Twilight gathering for spoken word, ghazals, acoustic guitars, and student literary performances.',
    },
    {
      id: 'evt-18',
      organizer_id: 'user-org-2',
      university_id: 'u3',
      title: 'Rhythm & Folk Fusion Dance Night',
      venue: 'PIT Main Cultural Stage',
      start_at: daysFromNowIso(13, 18, 0),
      capacity: 90,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[7].url,
      description:
        'High-energy group choreography showcase blending regional folk traditions with contemporary stage lighting.',
    },
    {
      id: 'evt-19',
      organizer_id: 'user-org-2',
      university_id: 'u4',
      title: 'Crescendo Unplugged Campus Concert',
      venue: 'Crescent Lawn Stage',
      start_at: daysFromNowIso(6, 18, 15),
      capacity: 110,
      open_to_all: true,
      image_url: EVENT_COVER_OPTIONS[6].url,
      description:
        'Live student bands and unplugged acoustic vocal ensembles performing under evening courtyard lights.',
    },
    {
      id: 'evt-20',
      organizer_id: 'user-org-2',
      university_id: 'u4',
      title: 'Canvas & Shutter Visual Arts Salon',
      venue: 'CSC Heritage Atrium',
      start_at: daysFromNowIso(8, 13, 0),
      capacity: 4,
      open_to_all: false,
      image_url: EVENT_COVER_OPTIONS[9].url,
      description:
        'Annual exhibition of student illustrations, architectural sketches, and documentary photography.',
    },
  ];

  const registrations: Registration[] = [
    // evt-1: capacity 5, 4 registered -> 1 seat left
    { event_id: 'evt-1', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-1', user_id: 'user-stu-3', status: 'registered', checked_in_at: null },
    { event_id: 'evt-1', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },
    { event_id: 'evt-1', user_id: 'user-stu-5', status: 'registered', checked_in_at: null },

    // evt-2: capacity 4, 4 registered + 2 waitlisted
    { event_id: 'evt-2', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-2', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },
    { event_id: 'evt-2', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-2', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-2', user_id: 'user-stu-3', status: 'waitlisted', checked_in_at: null },
    { event_id: 'evt-2', user_id: 'user-stu-6', status: 'waitlisted', checked_in_at: null },

    // evt-3: capacity 3, 3 registered + 2 waitlisted (Asha is #2 on waitlist)
    { event_id: 'evt-3', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-3', user_id: 'user-stu-3', status: 'registered', checked_in_at: null },
    { event_id: 'evt-3', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },
    { event_id: 'evt-3', user_id: 'user-stu-5', status: 'waitlisted', checked_in_at: null },
    { event_id: 'evt-3', user_id: 'user-stu-1', status: 'waitlisted', checked_in_at: null },

    // evt-4: very long title, open to all
    { event_id: 'evt-4', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-4', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },
    { event_id: 'evt-4', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-4', user_id: 'user-stu-11', status: 'registered', checked_in_at: null },

    // evt-5: past event with check-ins
    {
      event_id: 'evt-5',
      user_id: 'user-stu-1',
      status: 'registered',
      checked_in_at: daysFromNowIso(-6, 15, 4),
    },
    {
      event_id: 'evt-5',
      user_id: 'user-stu-2',
      status: 'registered',
      checked_in_at: daysFromNowIso(-6, 15, 11),
    },
    {
      event_id: 'evt-5',
      user_id: 'user-stu-3',
      status: 'registered',
      checked_in_at: daysFromNowIso(-6, 15, 18),
    },
    { event_id: 'evt-5', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },

    // evt-6: upcoming DTU event (Asha registered)
    { event_id: 'evt-6', user_id: 'user-stu-1', status: 'registered', checked_in_at: null },
    { event_id: 'evt-6', user_id: 'user-stu-3', status: 'registered', checked_in_at: null },
    { event_id: 'evt-6', user_id: 'user-stu-5', status: 'registered', checked_in_at: null },

    // evt-7: upcoming DTU event (Asha cancelled)
    { event_id: 'evt-7', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-7', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },
    { event_id: 'evt-7', user_id: 'user-stu-1', status: 'cancelled', checked_in_at: null },

    // evt-8: LSU only
    { event_id: 'evt-8', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },
    { event_id: 'evt-8', user_id: 'user-stu-7', status: 'registered', checked_in_at: null },

    // evt-9: PIT open to all (Asha registered)
    { event_id: 'evt-9', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-9', user_id: 'user-stu-9', status: 'registered', checked_in_at: null },
    { event_id: 'evt-9', user_id: 'user-stu-1', status: 'registered', checked_in_at: null },

    // evt-10: PIT only
    { event_id: 'evt-10', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-10', user_id: 'user-stu-9', status: 'registered', checked_in_at: null },

    // evt-11: CSC open to all
    { event_id: 'evt-11', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-11', user_id: 'user-stu-11', status: 'registered', checked_in_at: null },

    // evt-12: Open cultural music night
    { event_id: 'evt-12', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-12', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },

    // evt-13: DTU dance showcase — full (capacity 4) + 2 waitlisted
    { event_id: 'evt-13', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-13', user_id: 'user-stu-3', status: 'registered', checked_in_at: null },
    { event_id: 'evt-13', user_id: 'user-stu-4', status: 'registered', checked_in_at: null },
    { event_id: 'evt-13', user_id: 'user-stu-5', status: 'registered', checked_in_at: null },
    { event_id: 'evt-13', user_id: 'user-stu-7', status: 'waitlisted', checked_in_at: null },
    { event_id: 'evt-13', user_id: 'user-stu-8', status: 'waitlisted', checked_in_at: null },

    // evt-14: DTU art exhibition — few seats left (4 of 6)
    { event_id: 'evt-14', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-14', user_id: 'user-stu-3', status: 'registered', checked_in_at: null },
    { event_id: 'evt-14', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },
    { event_id: 'evt-14', user_id: 'user-stu-9', status: 'registered', checked_in_at: null },

    // evt-15: LSU theatre festival — full (capacity 4) + 2 waitlisted
    { event_id: 'evt-15', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },
    { event_id: 'evt-15', user_id: 'user-stu-7', status: 'registered', checked_in_at: null },
    { event_id: 'evt-15', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-15', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-15', user_id: 'user-stu-3', status: 'waitlisted', checked_in_at: null },
    { event_id: 'evt-15', user_id: 'user-stu-11', status: 'waitlisted', checked_in_at: null },

    // evt-17: PIT poetry evening — full (capacity 4) + 2 waitlisted
    { event_id: 'evt-17', user_id: 'user-stu-8', status: 'registered', checked_in_at: null },
    { event_id: 'evt-17', user_id: 'user-stu-9', status: 'registered', checked_in_at: null },
    { event_id: 'evt-17', user_id: 'user-stu-2', status: 'registered', checked_in_at: null },
    { event_id: 'evt-17', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-17', user_id: 'user-stu-4', status: 'waitlisted', checked_in_at: null },
    { event_id: 'evt-17', user_id: 'user-stu-7', status: 'waitlisted', checked_in_at: null },

    // evt-19: CSC concert — open
    { event_id: 'evt-19', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-19', user_id: 'user-stu-11', status: 'registered', checked_in_at: null },

    // evt-20: CSC visual arts — full (capacity 4) + 1 waitlisted
    { event_id: 'evt-20', user_id: 'user-stu-10', status: 'registered', checked_in_at: null },
    { event_id: 'evt-20', user_id: 'user-stu-11', status: 'registered', checked_in_at: null },
    { event_id: 'evt-20', user_id: 'user-stu-5', status: 'registered', checked_in_at: null },
    { event_id: 'evt-20', user_id: 'user-stu-6', status: 'registered', checked_in_at: null },
    { event_id: 'evt-20', user_id: 'user-stu-9', status: 'waitlisted', checked_in_at: null },
  ];

  // Generate 3 varied events (1 tech/academic + 2 distinct cultural events) for every remaining university.
  // Each university gets a balanced mix of Open, Few seats left, and Full - Waitlist events,
  // and prime-stride scheduling keeps cover images varied in "All universities" listings.
  const studentPool = SEED_USERS.filter((u) => u.role === 'student');
  const existingCounts = new Map<string, number>();
  for (const evt of events) {
    existingCounts.set(evt.university_id, (existingCounts.get(evt.university_id) ?? 0) + 1);
  }

  ALL_UNIVERSITIES.forEach((uni, uniIdx) => {
    const currentCount = existingCounts.get(uni.id) ?? 0;
    if (currentCount >= 3) return;

    const needed = 3 - currentCount;
    for (let slot = 0; slot < needed; slot++) {
      // Slot 0 picks an academic/tech track, slots 1 & 2 pick two distinct cultural tracks
      const track =
        slot === 0
          ? TECH_EVENT_TRACKS[(uniIdx * 5 + 1) % TECH_EVENT_TRACKS.length]
          : CULTURAL_EVENT_TRACKS[(uniIdx * 5 + slot * 2) % CULTURAL_EVENT_TRACKS.length];

      const eventId = `evt-${uni.id}-${slot + 1}`;
      const dayOffset = ((uniIdx * 7 + slot * 11) % 29) + 1;
      const hour = 10 + ((uniIdx * 5 + slot * 3) % 9);
      const minute = (uniIdx * 13 + slot * 17) % 60;
      const isOpenToAll = slot === 0 ? false : track.open_to_all;

      // Rotate availability across slots: 0 -> Open, 1 -> Full - Waitlist, 2 -> Few seats left
      const availabilityMode = (uniIdx + slot) % 3;
      let eventCapacity = track.capacity;
      let regCount = 3 + ((uniIdx + slot) % 4);
      let waitCount = 0;

      if (availabilityMode === 1) {
        eventCapacity = 5 + ((uniIdx + slot) % 2);
        regCount = eventCapacity;
        waitCount = 2 + ((uniIdx + slot) % 2);
      } else if (availabilityMode === 2) {
        eventCapacity = 7;
        regCount = 5;
      }

      events.push({
        id: eventId,
        organizer_id: uniIdx % 2 === 0 ? 'user-org-1' : 'user-org-2',
        university_id: uni.id,
        title: track.title,
        venue: track.venue,
        start_at: daysFromNowIso(dayOffset, hour, minute),
        capacity: eventCapacity,
        open_to_all: isOpenToAll,
        image_url: track.image_url,
        description: `${track.description} Hosted at ${uni.name}.`,
      });

      const totalStudents = Math.min(studentPool.length, regCount + waitCount);
      for (let r = 0; r < totalStudents; r++) {
        const student = studentPool[(uniIdx + slot + r) % studentPool.length];
        if (student) {
          registrations.push({
            event_id: eventId,
            user_id: student.id,
            status: r < regCount ? 'registered' : 'waitlisted',
            checked_in_at: null,
          });
        }
      }
    }
  });

  return { events, registrations };
}

export function seedDatabase(
  db: Database.Database,
  options: { reset?: boolean } = {}
): { seeded: boolean; universities: number; users: number; events: number; registrations: number } {
  const existingCount = (
    db.prepare('SELECT COUNT(*) AS count FROM universities').get() as { count: number }
  ).count;

  if (!options.reset && existingCount > 0) {
    return {
      seeded: false,
      universities: existingCount,
      users: (db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count,
      events: (db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number }).count,
      registrations: (
        db.prepare('SELECT COUNT(*) AS count FROM registrations').get() as { count: number }
      ).count,
    };
  }

  const { events, registrations } = buildSeedEventsAndRegistrations();
  const nowIso = new Date().toISOString();
  const baseCreatedAt = Date.now() - registrations.length * 10;

  const insertUni = db.prepare('INSERT INTO universities (id, name) VALUES (?, ?)');
  const insertUser = db.prepare(
    'INSERT INTO users (id, name, roll_no, email, university_id, role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertEvent = db.prepare(
    'INSERT INTO events (id, organizer_id, university_id, title, venue, start_at, capacity, open_to_all, description, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const insertRegistration = db.prepare(
    'INSERT INTO registrations (event_id, user_id, status, checked_in_at, details_name, details_course, details_branch, details_roll_no, created_at) VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, ?)'
  );

  const runSeedTx = db.transaction(() => {
    if (options.reset) {
      db.prepare('DELETE FROM registrations').run();
      db.prepare('DELETE FROM events').run();
      db.prepare('DELETE FROM users').run();
      db.prepare('DELETE FROM universities').run();
    }

    for (const uni of ALL_UNIVERSITIES) {
      insertUni.run(uni.id, uni.name);
    }

    for (const user of SEED_USERS) {
      insertUser.run(
        user.id,
        user.name,
        user.roll_no,
        user.email.toLowerCase(),
        user.university_id,
        user.role,
        nowIso
      );
    }

    for (const evt of events) {
      insertEvent.run(
        evt.id,
        evt.organizer_id,
        evt.university_id,
        evt.title,
        evt.venue,
        evt.start_at,
        evt.capacity,
        evt.open_to_all ? 1 : 0,
        evt.description ?? null,
        resolveEventImage(evt.title, evt.image_url),
        nowIso
      );
    }

    registrations.forEach((reg, idx) => {
      insertRegistration.run(
        reg.event_id,
        reg.user_id,
        reg.status,
        reg.checked_in_at,
        baseCreatedAt + idx
      );
    });
  });

  runSeedTx();

  return {
    seeded: true,
    universities: ALL_UNIVERSITIES.length,
    users: SEED_USERS.length,
    events: events.length,
    registrations: registrations.length,
  };
}

// Run directly when invoked via `npm run seed` or `npm run seed:reset`
const invokedScriptUrl = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (invokedScriptUrl === import.meta.url) {
  const reset = process.argv.includes('--reset');
  const db = createDatabase();
  const result = seedDatabase(db, { reset });
  console.log(
    result.seeded
      ? `Seeded database (${reset ? 'reset' : 'initial'}): ${result.universities} universities, ${result.users} users, ${result.events} events, ${result.registrations} registrations.`
      : `Database already seeded (${result.universities} universities, ${result.events} events). Pass --reset to wipe and reseed.`
  );
  db.close();
}
