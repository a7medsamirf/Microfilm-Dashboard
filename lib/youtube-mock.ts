/**
 * Fixture data for local development and demos (YOUTUBE_MOCK=1).
 * Never used in production unless the env var is set explicitly.
 * Shapes mirror lib/youtube.ts. Numbers are invented samples in the
 * Arabic film-recap niche so every screen can be checked visually.
 */

import type { TrendingBundle, YtChannel, YtVideo } from "./youtube";

export const CHANNEL_ID = "UCmicrofilm000000000000";

const days = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();

/**
 * A publish time that varies per video, so the publish-hour and publish-day patterns on
 * the DNA page have something to find. Same shape as the real API: a full ISO timestamp.
 */
function stamp(ageDays: number, id: string): string {
  const at = new Date(Date.now() - ageDays * 86400_000);
  const seed = [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  at.setUTCHours(seed % 24, (seed * 7) % 60, 0, 0);
  return at.toISOString();
}

export const ownChannel: YtChannel = {
  id: CHANNEL_ID,
  title: "MicroFilm | ميكروفيلم",
  handle: "@MicroFilm",
  subscribers: 8842,
  views: 1_284_530,
  videoCount: 214,
  publishedAt: "2022-03-10T00:00:00Z",
  thumbnail: "",
};

export const channels: YtChannel[] = [
  ownChannel,
  {
    id: "UCcomp1",
    title: "سينما في دقائق",
    handle: "@cinema-min",
    subscribers: 15200,
    views: 3_410_200,
    videoCount: 310,
    publishedAt: "2021-06-01T00:00:00Z",
    thumbnail: "",
  },
  {
    id: "UCcomp2",
    title: "ملخصات أفلام HD",
    handle: "@movie-recap-hd",
    subscribers: 46000,
    views: 12_800_000,
    videoCount: 520,
    publishedAt: "2020-01-15T00:00:00Z",
    thumbnail: "",
  },
  {
    id: "UCcomp3",
    title: "حكاية فيلم",
    handle: "@hekayat-film",
    subscribers: 6100,
    views: 902_400,
    videoCount: 140,
    publishedAt: "2023-02-20T00:00:00Z",
    thumbnail: "",
  },
  {
    id: "UCcomp4",
    title: "Recap بالعربي",
    handle: "@recap-ar",
    subscribers: 98000,
    views: 41_000_000,
    videoCount: 890,
    publishedAt: "2019-09-05T00:00:00Z",
    thumbnail: "",
  },
];

const v = (
  id: string,
  title: string,
  channel: YtChannel,
  ageDays: number,
  views: number,
  extra: Partial<YtVideo> = {},
): YtVideo => ({
  id,
  title,
  channelId: channel.id,
  channelTitle: channel.title,
  publishedAt: stamp(ageDays, id),
  views,
  likes: Math.round(views * 0.03),
  comments: Math.round(views * 0.004),
  durationSec: 620,
  thumbnail: "/mock-thumb.svg",
  topics: ["Film"],
  description:
    "ملخص كامل للفيلم مع شرح النهاية.\n\n00:00 البداية\n02:10 القصة\n08:30 النهاية\n\n#ملخص_فيلم #افلام",
  tags: ["ملخص فيلم", "شرح نهاية", "افلام اجنبي", "ملخصات"],
  ...extra,
});

/** Own uploads, newest first. Deliberately uneven views so outliers show. */
export const ownUploads: YtVideo[] = [
  // Fresh uploads inside the 48-hour window: one well under the channel's pace, one above,
  // so the home page's 48-hour strip has both states to render in a sample build.
  v("own00a", "ملخص فيلم The End 2017 | الأسانسير اللي بقى أمان", ownChannel, 1, 120),
  v("own00b", "شرح نهاية فيلم The End 2017 في دقيقة", ownChannel, 1, 5900, { durationSec: 58 }),
  v("own01", "ملخص فيلم Substance | شرح النهاية الصادمة", ownChannel, 2, 21300),
  v("own02", "ملخص فيلم The Wild Robot | قصة كاملة", ownChannel, 5, 5400),
  v("own03", "فيلم رعب حقيقي؟ ملخص Terrifier 3", ownChannel, 8, 8900, { durationSec: 71 }),
  v("own04", "ملخص فيلم Smile 2 | النهاية غيرت كل حاجة", ownChannel, 11, 4200),
  v("own05", "ملخص فيلم Venom 3 | الرقصة الأخيرة", ownChannel, 14, 15100),
  v("own06", "شرح نهاية فيلم Heretic | هيو جرانت مرعب", ownChannel, 17, 3800),
  v("own07", "ملخص فيلم Anora | أغرب قصة حب السنة دي", ownChannel, 21, 6100),
  v("own08", "ملخص فيلم The Substance في دقيقة", ownChannel, 24, 44200, { durationSec: 59 }),
  v("own09", "ملخص فيلم Conclave | أسرار الفاتيكان", ownChannel, 27, 2900),
  v("own10", "ملخص فيلم Wicked | الجزء الأول كامل", ownChannel, 30, 7300),
  v("own11", "ملخص فيلم Gladiator 2 | الملحمة رجعت", ownChannel, 34, 9800),
  v("own12", "ملخص فيلم Nosferatu | مصاص الدماء الجديد", ownChannel, 41, 5600),
  v("own13", "شرح نهاية فيلم Longlegs | أغرب نهاية رعب", ownChannel, 48, 12400),
  v("own14", "ملخص فيلم Alien Romulus | العودة للجذور", ownChannel, 55, 18700),
  v("own15", "ملخص فيلم Trap | الفخ بتاع شامالان", ownChannel, 62, 3400),
];

/**
 * English channels and English videos, so a Latin query can be seen coming back with Latin
 * titles in mock mode.
 *
 * The keyword page used to keep only Arabic-titled results whatever the query was, so an
 * English search ("The Gorge 2025 recap") showed Arabic recaps and a line saying the
 * English ones had been "removed". These fixtures are that case: a Latin query returns
 * Latin titles, one Arabic-titled video about the same film rides along so the Arabic-name
 * block has something in it, and the numbers are big enough that the score panel has a
 * real spread to work with.
 */
const enA: YtChannel = {
  id: "UCen0001",
  title: "Film Recaps HQ",
  handle: "@filmrecapshq",
  subscribers: 412_000,
  views: 96_400_000,
  videoCount: 812,
  publishedAt: "2018-05-14T00:00:00Z",
  thumbnail: "",
};

const enB: YtChannel = {
  id: "UCen0002",
  title: "Ending Explained",
  handle: "@endingexplained",
  subscribers: 68_500,
  views: 21_300_000,
  videoCount: 430,
  publishedAt: "2020-11-02T00:00:00Z",
  thumbnail: "",
};

channels.push(enA, enB);

/** The Latin results for "The Gorge 2025 recap": long-form and Shorts, biggest first. */
function gorgeEnglish(): YtVideo[] {
  return [
    v("gorge01", "The Gorge 2025 Recap | Full Movie Explained in 18 Minutes", enA, 34, 2_840_000, {
      durationSec: 1080,
      tags: ["the gorge", "movie recap", "ending explained", "2025"],
      description: "The Gorge (2025) full recap and ending explained.\n\n#TheGorge #MovieRecap",
    }),
    v("gorge02", "The Gorge Ending Explained: What Is Really Down There?", enB, 29, 1_190_000, {
      durationSec: 845,
      tags: ["the gorge", "ending explained", "theory"],
      description: "The Gorge 2025 ending, explained scene by scene.\n\n#TheGorge #EndingExplained",
    }),
    v("gorge03", "THE GORGE 2025 Recap in 60 Seconds", enA, 12, 940_000, {
      durationSec: 59,
      tags: ["the gorge", "shorts", "movie recap"],
      description: "The whole film in one minute.\n\n#Shorts #TheGorge",
    }),
    v("gorge04", "The Gorge 2025 Review: Anya Taylor-Joy and Miles Teller Carry It", enB, 41, 386_000, {
      durationSec: 712,
      tags: ["the gorge", "review", "anya taylor-joy"],
      description: "A spoiler-free review of The Gorge (2025).\n\n#TheGorge #Review",
    }),
    v("gorge05", "The Gorge | Every Clue You Missed in the First 20 Minutes", enA, 8, 214_000, {
      durationSec: 933,
      tags: ["the gorge", "details", "breakdown"],
      description: "Small details in The Gorge 2025 that set up the ending.\n\n#TheGorge",
    }),
    v("gorge06", "The Gorge 2025: The Ending Nobody Expected", enB, 5, 96_000, {
      durationSec: 61,
      tags: ["the gorge", "shorts", "ending"],
      description: "Sixty seconds on the ending of The Gorge.\n\n#Shorts #TheGorge",
    }),
  ];
}

/**
 * Arabic-titled results about the same film, the way Arabic channels actually title them:
 * the film's name in Arabic, or the Latin name kept inside an Arabic sentence. A Latin
 * search must show these apart from its own results, not instead of them.
 */
function gorgeArabic(): YtVideo[] {
  return [
    v("gorgear01", "ملخص فيلم The Gorge 2025 | الشرخ اللي تحت الأرض", c2, 31, 1_640_000, {
      durationSec: 1020,
      tags: ["ملخص فيلم", "The Gorge", "شرح نهاية", "افلام اجنبي"],
      description: "ملخص كامل لفيلم The Gorge 2025 مع شرح النهاية.\n\n#ملخص_فيلم #افلام_اجنبي",
    }),
    v("gorgear02", "شرح نهاية فيلم ذا جورج | إيه اللي في القاع", c1, 22, 512_000, {
      durationSec: 780,
      tags: ["شرح نهاية", "ذا جورج", "تحليل فيلم"],
      description: "تحليل نهاية فيلم ذا جورج بالتفصيل.\n\n#شرح_النهاية #تحليل_فيلم",
    }),
    v("gorgear03", "ملخص فيلم ذا جورج في دقيقة", c4, 15, 268_000, {
      durationSec: 57,
      tags: ["شورت", "ملخص فيلم", "ذا جورج"],
      description: "الفيلم كله في دقيقة.\n\n#شورت #ملخص_فيلم",
    }),
  ];
}

const c1 = channels[1];
const c2 = channels[2];
const c3 = channels[3];
const c4 = channels[4];

/** Sample search results (any query returns these with light variation). */
export const videos: YtVideo[] = [
  v("srch01", "ملخص فيلم The Substance | وحشتي الجديدة", c2, 12, 412000, {
    tags: ["ملخص فيلم", "شرح نهاية", "افلام اجنبي", "ملخصات", "افلام رعب"],
    description: "ملخص كامل للفيلم.\n\n#ملخص_فيلم #افلام_رعب #TheSubstance",
  }),
  v("srch02", "ملخص فيلم The Substance كامل", c4, 26, 388000, {
    tags: ["ملخص فيلم", "افلام اجنبي", "ملخص فيلم كامل"],
    description: "الفيلم كامل بشرح النهاية.\n\n#ملخص_فيلم #افلام_اجنبي",
  }),
  v("srch03", "شرح نهاية فيلم The Substance", c1, 5, 96000, {
    tags: ["شرح نهاية", "تحليل فيلم", "ملخص فيلم"],
    description: "شرح النهاية الصادمة بالتفصيل.\n\n#شرح_النهاية #تحليل_فيلم",
  }),
  v("srch04", "فيلم The Substance | هل يستاهل المشاهدة؟", c3, 9, 21000, {
    tags: [],
    description: "رأيي في الفيلم من غير حرق.\n\n#مراجعة_افلام",
  }),
  v("srch05", "ملخص فيلم Substance في 60 ثانية", c2, 3, 154000, {
    durationSec: 58,
    tags: ["شورت", "ملخص فيلم", "افلام اجنبي"],
    description: "ملخص في دقيقة.\n\n#شورت #ملخص_فيلم",
  }),
  v("srch06", "ملخص فيلم ديمي مور الجديد", c4, 40, 67000, {
    tags: ["ملخص فيلم", "ديمي مور", "افلام 2025"],
    description: "ملخص الفيلم الجديد.\n\n#ملخص_فيلم #ديمي_مور",
  }),
  v("srch07", "The Substance ملخص وشرح النهاية بالتفصيل", c1, 18, 43500, {
    tags: ["ملخص فيلم", "شرح نهاية", "افلام اجنبي", "ملخصات"],
    description: "كل حاجة عن الفيلم.\n\n#ملخص_فيلم #افلام_اجنبي #شرح_النهاية",
  }),
  v("srch08", "ملخص فيلم الرعب الأجنبي الجديد", c3, 60, 12800, {
    tags: ["افلام رعب", "ملخص فيلم", "رعب 2025"],
    description: "أفضل أفلام الرعب.\n\n#افلام_رعب #رعب",
  }),
  v("srch09", "أفلام زي The Substance لازم تشوفها", c1, 2, 8400, {
    tags: ["افلام", "اقتراحات افلام"],
    description: "قائمة أفلام شبه الفيلم.\n\n#اقتراحات_افلام",
  }),
  v("srch11", "ملخص الفيلم في 45 ثانية | شورت", c3, 6, 240000, {
    durationSec: 45,
    tags: ["شورت", "ملخص فيلم"],
    description: "ملخص سريع.\n\n#شورت",
  }),
  v("srch12", "٣ حاجات مخيفة في فيلم الرعب ده | شورت", c4, 3, 91000, {
    durationSec: 52,
    tags: ["شورت", "افلام رعب"],
    description: "تلات حاجات.\n\n#شورت #رعب",
  }),
  v("srch10", "ملخص The Substance | تحليل الرموز", c2, 90, 30500, {
    tags: ["تحليل فيلم", "ملخص فيلم", "افلام اجنبي"],
    description: "تحليل رموز الفيلم.\n\n#تحليل_فيلم #ملخص_فيلم",
  }),
];

export const ownIdSet = new Set(ownUploads.map((x) => x.id));

/**
 * Fixture switch for the tests: with MOCK_QUOTA=1 every YouTube search fails the
 * way Google fails when the daily quota is gone. Mock mode only.
 */
export const FORCED_QUOTA = process.env.MOCK_QUOTA === "1";

/**
 * Two more test switches, mock mode only, so a page can be rendered with the answers a
 * live key can also give: nothing found (MOCK_EMPTY=1) and an API failure (MOCK_ERROR=1).
 */
export const FORCED_EMPTY = process.env.MOCK_EMPTY === "1";
export const FORCED_ERROR = process.env.MOCK_ERROR === "1";

/**
 * Films with very different coverage, so the opportunity finder and the film lookup have
 * a real spread to rank: one film everyone covered, one brand new, one thin.
 */
function discoveryVideos(): YtVideo[] {
  const rows: Array<{ film: string; tail: string; ageDays: number; views: number; channel: YtChannel; durationSec: number }> = [
    { film: "Sinners", tail: "الشر اللي جواه", ageDays: 4, views: 268_000, channel: c2, durationSec: 760 },
    { film: "Sinners", tail: "في دقيقة", ageDays: 9, views: 41_000, channel: c3, durationSec: 58 },
    { film: "Flow", tail: "قصة القطة اللي نجت", ageDays: 26, views: 76_000, channel: c1, durationSec: 505 },
    { film: "A Complete Unknown", tail: "حكاية بوب ديلان", ageDays: 96, views: 18_000, channel: c3, durationSec: 900 },
    { film: "A Complete Unknown", tail: "كل اللي فاتك", ageDays: 64, views: 24_000, channel: c1, durationSec: 660 },
    { film: "Heretic", tail: "هيو جرانت مرعب", ageDays: 118, views: 232_000, channel: c4, durationSec: 640 },
  ];
  return rows.map((row, i) =>
    v(`disc${i + 1}`, `ملخص فيلم ${row.film} | ${row.tail}`, row.channel, row.ageDays, row.views, {
      durationSec: row.durationSec,
    }),
  );
}

export function search(q: string): YtVideo[] {
  // Keep it deterministic but query-aware: reuse the sample list and
  // prepend the query words to the first title when they differ.
  // One Latin-only title rides along, the way a foreign result slips past relevanceLanguage,
  // so the Arabic filter can be seen working in a preview.
  const foreign: YtVideo = {
    ...videos[2],
    id: "mxf01",
    title: "Résumé du film The Mist | explication de la fin",
    views: 840000,
  };
  // A Latin query has to be able to come back with Latin titles. "The Gorge 2025 recap" is
  // the search he reported: it returned Arabic recaps and counted the English ones as
  // removed. Mock mode now answers it the way YouTube does, in the query's own language.
  if (/gorge/i.test(q)) {
    return /[\u0600-\u06FF]/.test(q) ? [...gorgeArabic(), ...gorgeEnglish()] : [...gorgeEnglish(), ...gorgeArabic()];
  }
  if (q && !q.toLowerCase().includes("substance")) {
    const first = videos[0];
    return [
      { ...first, title: `ملخص فيلم ${q} | شرح النهاية`, views: Math.round(first.views / 3) },
      ...videos.slice(1),
      ...discoveryVideos(),
      foreign,
    ];
  }
  return [...videos, ...discoveryVideos(), foreign];
}

export const trending: TrendingBundle[] = [
  {
    query: "ملخص فيلم",
    videos: [
      v("tr01", "ملخص فيلم Substance | شرح النهاية الصادمة", ownChannel, 2, 21300),
      v("tr02", "ملخص فيلم The Substance | وحشتي الجديدة", c2, 12, 412000),
      v("tr03", "ملخص فيلم Substance في 60 ثانية", c2, 3, 154000, { durationSec: 58 }),
    ],
  },
  {
    query: "شرح نهاية فيلم",
    videos: [
      v("tr04", "شرح نهاية فيلم The Substance", c1, 5, 96000),
      v("tr05", "شرح نهاية فيلم Heretic | هيو جرانت مرعب", ownChannel, 17, 3800),
    ],
  },
  {
    query: "ملخص فيلم رعب",
    videos: [
      v("tr06", "فيلم رعب حقيقي؟ ملخص Terrifier 3", ownChannel, 8, 8900, { durationSec: 71 }),
      v("tr07", "ملخص فيلم Nosferatu | مصاص الدماء الجديد", ownChannel, 41, 5600),
      v("tr08", "شرح نهاية فيلم Longlegs | أغرب نهاية رعب", ownChannel, 48, 12400),
    ],
  },
  {
    query: "قصة فيلم",
    videos: [
      v("tr09", "ملخص فيلم The Wild Robot | قصة كاملة", ownChannel, 5, 5400),
      v("tr10", "ملخص فيلم Anora | أغرب قصة حب السنة دي", ownChannel, 21, 6100),
    ],
  },
];

export const competitorLatest: Array<{ channel: YtChannel; video: YtVideo | null }> = [
  { channel: c1, video: v("cl01", "ملخص فيلم Heretic | النهاية", c1, 1, 31000) },
  { channel: c2, video: v("cl02", "ملخص فيلم Substance في 60 ثانية", c2, 3, 154000) },
  { channel: c3, video: v("cl03", "فيلم The Substance | هل يستاهل؟", c3, 9, 21000) },
  { channel: c4, video: v("cl04", "ملخص فيلم The Substance كامل", c4, 26, 388000) },
];

/** Every fixture video, for id lookups (getVideos). */
export const allVideos: YtVideo[] = [
  ...videos,
  ...ownUploads,
  ...trending.flatMap((b) => b.videos),
  ...competitorLatest.map((c) => c.video).filter((x): x is YtVideo => x !== null),
];
/**
 * One full videos.list + channels.list pair for the metadata page in mock mode.
 * Field names and shapes follow the real API response, including the parts the
 * other pages never read (status, topicDetails, localizations, player).
 */
export function metadataSample(requestedId: string): { video: Record<string, unknown>; channel: Record<string, unknown> } {
  const description = [
    "ملخص فيلم The Substance | شرح النهاية كاملة",
    "",
    "00:00 مقدمة",
    "01:12 البداية الغريبة",
    "04:35 أول تحول",
    "08:10 النهاية اللي الكل بيتكلم عنها",
    "12:05 رأيي الشخصي",
    "",
    "لو عجبك الفيديو اعمل لايك واشترك: @MicroFilm",
    "المصادر واللينكات: https://example.com/sources",
    "",
    "#ملخص_فيلم #TheSubstance #سينما",
  ].join("\n");

  const thumb = (w: number, h: number, name: string) => ({
    url: `https://i.ytimg.com/vi/${requestedId}/${name}.jpg`,
    width: w,
    height: h,
  });

  return {
    video: {
      kind: "youtube#video",
      etag: "mock-etag-video",
      id: requestedId,
      snippet: {
        publishedAt: days(9),
        channelId: CHANNEL_ID,
        title: "ملخص فيلم The Substance | شرح النهاية كاملة",
        description,
        thumbnails: {
          default: thumb(120, 90, "default"),
          medium: thumb(320, 180, "mqdefault"),
          high: thumb(480, 360, "hqdefault"),
          standard: thumb(640, 480, "sddefault"),
          maxres: thumb(1280, 720, "maxresdefault"),
        },
        channelTitle: "MicroFilm | ميكروفيلم",
        tags: [
          "ملخص فيلم",
          "The Substance",
          "شرح نهاية فيلم",
          "ملخصات أفلام",
          "سينما",
          "فيلم رعب",
          "Demi Moore",
          "ملخص فيلم رعب",
        ],
        categoryId: "24",
        liveBroadcastContent: "none",
        defaultLanguage: "ar",
        defaultAudioLanguage: "ar",
        localized: {
          title: "ملخص فيلم The Substance | شرح النهاية كاملة",
          description: "ملخص كامل لفيلم The Substance مع شرح النهاية.",
        },
      },
      contentDetails: {
        duration: "PT12M48S",
        dimension: "2d",
        definition: "hd",
        caption: "true",
        licensedContent: true,
        projection: "rectangular",
        hasCustomThumbnail: true,
      },
      statistics: {
        viewCount: "41280",
        likeCount: "2941",
        favoriteCount: "0",
        commentCount: "386",
      },
      status: {
        uploadStatus: "processed",
        privacyStatus: "public",
        license: "youtube",
        embeddable: true,
        publicStatsViewable: true,
        madeForKids: false,
      },
      topicDetails: {
        topicIds: ["/m/02vxn", "/m/0bzvm2"],
        topicCategories: [
          "https://en.wikipedia.org/wiki/Film",
          "https://en.wikipedia.org/wiki/Horror_film",
        ],
      },
      localizations: {
        ar: { title: "ملخص فيلم The Substance | شرح النهاية كاملة", description: "ملخص كامل مع شرح النهاية." },
        en: { title: "The Substance explained in Arabic", description: "Full recap and ending explained." },
      },
      recordingDetails: { recordingDate: "2026-11-18T00:00:00Z" },
      player: { embedHtml: `<iframe width="640" height="360" src="https://www.youtube.com/embed/${requestedId}" frameborder="0" allowfullscreen></iframe>` },
    },
    channel: {
      kind: "youtube#channel",
      etag: "mock-etag-channel",
      id: CHANNEL_ID,
      snippet: {
        title: "MicroFilm | ميكروفيلم",
        description: "ملخصات وشرح أفلام بالعربي، كل أسبوع فيلم جديد.",
        customUrl: "@MicroFilm",
        publishedAt: "2022-03-10T00:00:00Z",
        thumbnails: {
          default: thumb(88, 88, "default"),
          medium: thumb(240, 240, "mqdefault"),
          high: thumb(800, 800, "hqdefault"),
        },
        country: "EG",
        localized: { title: "MicroFilm | ميكروفيلم", description: "ملخصات وشرح أفلام بالعربي." },
      },
      statistics: {
        viewCount: "1284530",
        subscriberCount: "8842",
        hiddenSubscriberCount: false,
        videoCount: "214",
      },
      contentDetails: {
        relatedPlaylists: { likes: "", uploads: "UUmicrofilm000000000000", watchHistory: "HL", watchLater: "WL" },
      },
      brandingSettings: {
        channel: {
          title: "MicroFilm | ميكروفيلم",
          description: "ملخصات وشرح أفلام بالعربي.",
          keywords: "\"ملخص فيلم\" \"شرح نهاية فيلم\" سينما",
          country: "EG",
          defaultLanguage: "ar",
          unsubscribedTrailer: "own01",
        },
        image: { bannerExternalUrl: "https://yt3.googleusercontent.com/mock-banner" },
      },
      topicDetails: {
        topicCategories: ["https://en.wikipedia.org/wiki/Film", "https://en.wikipedia.org/wiki/Entertainment"],
      },
      status: { madeForKids: false, privacyStatus: "public", isLinked: true, longUploadsStatus: "eligible" },
    },
  };
}

/* ------------------------------------------------- uploads playlists */

/**
 * The uploads playlist of a channel is always the channel id with UC -> UU.
 * The real API only answers this through channels.list(contentDetails); the
 * fixture just derives it so mock mode needs no extra endpoint.
 */
export function uploadsPlaylistId(channelId: string): string | null {
  if (!channelId.startsWith("UC")) return null;
  return `UU${channelId.slice(2)}`;
}

const RECAP_TITLES = [
  "ملخص فيلم {t} | شرح النهاية كاملة",
  "ملخص فيلم {t} في 10 دقايق",
  "{t} | كل اللي فاتك في الفيلم",
  "شرح نهاية {t} | النظرية اللي محدش شافها",
  "ملخص فيلم {t} | الجزء الأول",
  "أغرب 5 مشاهد في {t}",
  "ملخص فيلم {t} بالعربي",
  "{t} | هل الفيلم يستاهل؟",
  "ملخص فيلم {t} في دقيقة",
  "قصة فيلم {t} من البداية للنهاية",
  "ملخص فيلم {t} | الرعب الحقيقي",
  "{t} | أسرار الكواليس",
];

const MOVIES = ["The Batman", "Dune 2", "Oppenheimer", "Barbie", "John Wick 4", "Interstellar", "Joker", "Sicario", "Prisoners", "Arrival", "Whiplash", "Nightcrawler"];

/** Deterministic sample uploads for any competitor channel (never for the owner). */
function generatedUploads(channel: YtChannel): YtVideo[] {
  const seed = [...channel.id].reduce((s, c) => s + c.charCodeAt(0), 0);
  let state = seed || 7;
  const rnd = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  const base = Math.max(1200, Math.round(channel.subscribers * 0.08));
  return RECAP_TITLES.map((pattern, i) => {
    const ageDays = 2 + i * 5 + Math.round(rnd() * 3);
    // Three deliberate outliers, so a channel has enough breakouts to summarise.
    const spike = i === 4 || i === 9 ? 5.5 : i === 1 ? 3.4 : 1;
    const views = Math.round(base * (0.25 + rnd() * 1.4) * spike * Math.pow(0.94, i));
    const short = i === 8;
    return v(
      `${channel.id.slice(0, 6)}${String(i + 1).padStart(2, "0")}`,
      pattern.replace("{t}", MOVIES[(seed + i) % MOVIES.length]),
      channel,
      ageDays,
      views,
      short ? { durationSec: 58 } : { durationSec: 420 + Math.round(rnd() * 900) },
    );
  });
}

const competitorUploadCache = new Map<string, YtVideo[]>();

/** Uploads of one channel, newest first (own channel uses the curated fixture). */
export function channelUploads(channelId: string): YtVideo[] {
  if (channelId === CHANNEL_ID) return ownUploads;
  const cached = competitorUploadCache.get(channelId);
  if (cached) return cached;
  const channel = channels.find((c) => c.id === channelId);
  if (!channel) return [];
  const list = generatedUploads(channel).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  competitorUploadCache.set(channelId, list);
  return list;
}

/** Resolve a fixture uploads playlist back to its channel and return the uploads. */
export function playlistVideos(playlistId: string): YtVideo[] {
  if (!playlistId.startsWith("UU")) return [];
  return channelUploads(`UC${playlistId.slice(2)}`);
}
