export const STAGES = [
  {
    id: 'opening',
    order: 1,
    name: 'פתיחה וברכות השמש',
    shortName: 'פתיחה וברכות שמש',
    sanskrit: 'Sūryanamaskāra',
    color: 'amber',
    description:
      'התרגול נפתח במנטרת הפתיחה ובעמידת סמאסטיתי, וממשיך בחימום הדינמי של ברכות השמש A ו-B (חמש חזרות מכל אחת) המבנות חום פנימי (טאפאס) ומסנכרנות נשימה ותנועה.',
  },
  {
    id: 'standing',
    order: 2,
    name: 'רצף העמידה',
    shortName: 'עמידה',
    sanskrit: 'Utthita Sthiti',
    color: 'teal',
    description:
      'שש תנוחות הבסיס של העמידה ובהמשך תנוחות הפישוק, הפירמידה, שיווי המשקל והלוחמים. שלב זה מייצב את הרגליים, מאזן את האגן ומהווה את היסוד לכל הסדרות באשטנגה.',
  },
  {
    id: 'seated',
    order: 3,
    name: 'רצף הישיבה',
    shortName: 'ישיבה',
    sanskrit: 'Upaviṣṭa Sthiti',
    color: 'sky',
    description:
      'ליבת הסדרה הראשונה (יוגה צ׳יקיטסה). תנוחות כפיפה לפנים, פתיחת מפרקי ירך, פיתולים עמוקים, כוח ליבה ואיזון על הידיים, המחוברות ביניהן בוויניאסות מעבר.',
  },
  {
    id: 'finishing',
    order: 4,
    name: 'רצף הסיום',
    shortName: 'סיום',
    sanskrit: 'Samāpana',
    color: 'violet',
    description:
      'סדרת הקירור והאיזון: הקשתות לאחור, רצף ההיפוכים (עמידת כתפיים ועמידת ראש), תנוחות הלוטוס החותמות את התרגול והרפיה סופית בשוואסאנה לפני מנטרת הסיום.',
  },
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));

export const AUTHORITATIVE_SOURCES = [
  {
    title: 'Yoga Mala',
    author: 'Sri K. Pattabhi Jois',
    note: 'הספר המכונן של הסדרה הראשונה (יוגה צ׳יקיטסה), כולל ספירת הוויניאסות והווריאציות המסורתיות.',
  },
  {
    title: 'Ashtanga Yoga Anusthana',
    author: 'R. Sharath Jois (KPJAYI / SYC)',
    note: 'מדריך הרצף הרשמי של מסורת מייסור, הדרישטי, הנשימות ורצף הסיום.',
  },
  {
    title: 'Ashtanga Yoga: The Practice Manual',
    author: 'David Swenson',
    note: 'פירוט מעשי של סדר התנוחות, מעברי הוויניאסה והבחנה בין הווריאציות.',
  },
  {
    title: 'Ashtanga Yoga: Practice and Philosophy',
    author: 'Gregor Maehle',
    note: 'אטימולוגיה סנסקריטית מדויקת, אנטומיה יישומית ומבנה התנוחות בסדרה הראשונה.',
  },
];
