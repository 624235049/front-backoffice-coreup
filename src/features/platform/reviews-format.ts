/** What a shop may like in CoreUp: the keys the API stores (REVIEW_LIKES in @coreup/schema/reviews), words in `reviews.json`. */
export const REVIEW_LIKE_KEYS = [
  'easy',
  'ai_chat',
  'online_booking',
  'accurate_money',
  'good_team',
  'fast_support',
  'saves_time',
  'fair_price',
] as const;

/**
 * The LINE message the team sends with a shop's personal link. 3–4 short lines, the link alone on its own line (owner rule:
 * a link in a LINE message stays on one line), no company word.
 */
export function reviewLineMessage(shopName: string, link: string): string {
  const shop = shopName.startsWith('ร้าน') ? shopName : `ร้าน ${shopName}`;
  return [
    `สวัสดีค่ะ ${shop}`,
    'ขอบคุณที่ใช้ CoreUp นะคะ ช่วยให้คะแนนระบบและทีมที่ดูแลหน่อยนะคะ',
    'ใช้เวลาไม่ถึง 1 นาที กดลิงก์นี้ได้เลยค่ะ',
    link,
  ].join('\n');
}
