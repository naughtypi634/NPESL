/** 详情页正文的三种显示来源：原来的课程、跟随新数字的分析、算不出时的回退。 */
export type LessonViewPhase = 'original' | 'live' | 'fallback';

export function lessonViewPhase(edited: boolean, hasAnalysis: boolean): LessonViewPhase {
  if (!edited) return 'original';
  return hasAnalysis ? 'live' : 'fallback';
}
