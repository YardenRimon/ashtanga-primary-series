export const STAGES = [
  {
    id: 'opening',
    order: 1,
    name: 'פתיחה וברכות השמש',
    shortName: 'ברכות השמש',
    englishName: 'Opening & Sun Salutations',
    sanskrit: 'Surya Namaskara A & B',
    color: 'amber',
    description:
      'התרגול נפתח במנטרת הפתיחה ובעמידת Samasthiti, וממשיך בחימום הדינמי של Surya Namaskara A (9 ויניאסות, 5 חזרות) ו-Surya Namaskara B (17 ויניאסות, 5 חזרות). כאן מוצגים כל המנחים המרכיבים את ברכות השמש לצד פירוט מלא של ספירות הוויניאסה.',
  },
  {
    id: 'standing',
    order: 2,
    name: 'רצף העמידה',
    shortName: 'עמידה',
    englishName: 'Standing Sequence',
    sanskrit: 'Utthita Sthiti',
    color: 'teal',
    description:
      'תנוחות הבסיס של העמידה, ארבע הווריאציות של Prasarita Padottanasana, תנוחות הפירמידה, שיווי המשקל והלוחמים (Virabhadrasana A & B) — היסוד המשותף לכל סדרות האשטנגה.',
  },
  {
    id: 'seated',
    order: 3,
    name: 'רצף הישיבה',
    shortName: 'ישיבה',
    englishName: 'Seated Sequence',
    sanskrit: 'Upavista Sthiti',
    color: 'sky',
    description:
      'ליבת הסדרה הראשונה (Yoga Chikitsa): כפיפות לפנים, פתיחות ירך, פיתולים עמוקים (Marichyasana A–D), כוח ליבה ואיזון על הידיים — המחוברות בוויניאסות מעבר בין התנוחות והצדדים.',
  },
  {
    id: 'finishing',
    order: 4,
    name: 'רצף הסיום',
    shortName: 'סיום',
    englishName: 'Finishing Sequence',
    sanskrit: 'Samapana',
    color: 'violet',
    description:
      'הקשתות לאחור (Urdhva Dhanurasana) ותנוחת נגד, רצף ההיפוכים (עמידת כתפיים ועמידת ראש), תנוחות הלוטוס החותמות את התרגול ומנוחה סופית ב-Savasana.',
  },
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));

export const AUTHORITATIVE_SOURCES = [
  {
    title: 'Yoga Mala',
    author: 'Sri K. Pattabhi Jois',
    note: 'הספר המכונן של הסדרה הראשונה (Yoga Chikitsa), ספירות הוויניאסה והווריאציות המסורתיות.',
  },
  {
    title: 'Ashtanga Yoga Anusthana',
    author: 'R. Sharath Jois (KPJAYI / SYC)',
    note: 'סילבוס מייסור הרשמי: סדר התנוחות, הדרישטי, הנשימות ורצף הסיום.',
  },
  {
    title: 'Ashtanga Yoga: The Practice Manual',
    author: 'David Swenson',
    note: 'פירוט מעשי של סדר התנוחות, מעברי הוויניאסה וההבחנה בין הווריאציות.',
  },
  {
    title: 'Ashtanga Yoga: Practice and Philosophy',
    author: 'Gregor Maehle',
    note: 'אטימולוגיה סנסקריטית מדויקת, אנטומיה יישומית ומבנה התנוחות.',
  },
];
