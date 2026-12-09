/**
 * أهداف القناة اللي كل الأرقام بتتحسب عليها.
 *
 * دي أرقامك إنت، مفيش أي مصدر تاني بيقراها: عدّل اللي تحت وخلاص، وأول ما تعمل
 * deploy كل الصفحات هتتحسب على الأرقام الجديدة.
 *
 * The numbers the dashboard measures against. They are his own goals, not read
 * from anywhere: edit the values here and every page follows.
 */
export const GOALS = {
  /** شرط الربح الكامل: 1,000 مشترك */
  fullSubscribers: 1000,
  /** شرط الربح الكامل: 4,000 ساعة مشاهدة للفيديوهات الطويلة في آخر 12 شهر */
  fullHours: 4000,
  /** الوصول المبكر (500 مشترك) */
  earlySubscribers: 500,
  /** الوصول المبكر (3,000 ساعة) */
  earlyHours: 3000,
} as const;

export const FULL_SUBS = GOALS.fullSubscribers;
export const FULL_HOURS = GOALS.fullHours;
export const EARLY_SUBS = GOALS.earlySubscribers;
export const EARLY_HOURS = GOALS.earlyHours;
