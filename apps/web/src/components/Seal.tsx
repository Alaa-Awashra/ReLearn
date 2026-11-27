import { useId } from "react";

export type Mood =
  | "welcome" | "happy" | "excited" | "correct" | "incorrect" | "celebrate"
  | "encourage" | "thinking" | "curious" | "comfort" | "proud"
  | "studying" | "sleeping" | "returning" | "offline" | "syncing"
  | "milestone";

const lines: Record<Mood, string> = {
  welcome: "أهلاً! أنا سيل، صديقك في رحلة استعادة المعرفة.",
  happy: "أحسنت! خطوة جديدة نحو هدفك!",
  excited: "أنا متحمس للخطوة القادمة معك!",
  correct: "أحسنت! كنت أعرف أنك تستطيع!",
  incorrect: "لا بأس، الأخطاء جزء من التعلّم.",
  celebrate: "رائع! خطوة جديدة نحو هدفك!",
  encourage: "خذ وقتك، أنا معك.",
  thinking: "خذ وقتك، كل محاولة تقرّبنا من الحل.",
  curious: "ما رأيك أن نجرب طريقة أخرى؟",
  comfort: "لا بأس، الأخطاء جزء من التعلّم.",
  proud: "أنا فخور بتقدمك!",
  studying: "يلا نكمل رحلتنا من حيث توقفنا.",
  sleeping: "استرح قليلاً، سنكمل عندما تكون مستعداً.",
  returning: "اشتقت لك! لنكمل من حيث توقفنا.",
  offline: "انقطع الإنترنت؟ ولا يهمك، نقدر نكمل مع بعض!",
  syncing: "عاد الاتصال! سأحفظ تقدمك على حسابك.",
  milestone: "وصلت إلى محطة جديدة في رحلتك!",
};

export function Seal({ mood = "welcome", message, small = false }: {
  mood?: Mood;
  message?: string;
  small?: boolean;
}) {
  const gradient = `seal-fur-${useId().replace(/:/g, "")}`;
  const smiling = ["happy", "excited", "correct", "celebrate", "proud", "milestone"].includes(mood);
  const sleepy = mood === "sleeping";
  const thinking = mood === "thinking" || mood === "curious";
  const stars = ["excited", "correct", "celebrate", "milestone"].includes(mood);
  return (
    <div className={`seal seal-${mood} ${small ? "seal-small" : ""}`}>
      <svg className="seal-art" viewBox="0 0 320 300" role="img" aria-label={`سيل، فقمة ReLearn: ${lines[mood]}`}>
        <defs><linearGradient id={gradient} x2=".7" y2="1"><stop stopColor="#d7c4f0"/><stop offset="1" stopColor="#a988d0"/></linearGradient></defs>
        <ellipse cx="160" cy="275" rx="99" ry="12" fill="#c6b0d9" opacity=".35" />
        <g className="seal-flipper-left"><path d="M93 182C68 174 46 190 47 214c1 23 29 27 54 11" fill="#a78bcf" stroke="#8266b1" strokeWidth="5" /></g>
        <g className="seal-flipper-right"><path d="M227 182c25-8 47 8 46 32-1 23-29 27-54 11" fill="#a78bcf" stroke="#8266b1" strokeWidth="5" /></g>
        <path d="M160 44c-69 0-111 55-111 133 0 63 49 94 111 94s111-31 111-94C271 99 229 44 160 44Z" fill={`url(#${gradient})`} stroke="#8266b1" strokeWidth="5" />
        <ellipse cx="160" cy="203" rx="72" ry="58" fill="#fff8eb" />
        {sleepy ? <g fill="none" stroke="#30243d" strokeWidth="5" strokeLinecap="round"><path d="M106 143q13 11 26 0"/><path d="M188 143q13 11 26 0"/></g>
          : smiling ? <g fill="none" stroke="#30243d" strokeWidth="6" strokeLinecap="round"><path d="M107 142q12-11 24 0"/><path d="M189 142q12-11 24 0"/></g>
          : <g><ellipse cx="119" cy="139" rx="12" ry="17" fill="#30243d"/><ellipse cx="201" cy="139" rx="12" ry="17" fill="#30243d"/><circle cx="123" cy="134" r="4" fill="white"/><circle cx="205" cy="134" r="4" fill="white"/></g>}
        {thinking && <path d="M189 112q14-9 27-2" fill="none" stroke="#6e516d" strokeWidth="4" strokeLinecap="round" />}
        <ellipse cx="87" cy="174" rx="18" ry="10" fill="#efacbb" opacity=".7" />
        <ellipse cx="233" cy="174" rx="18" ry="10" fill="#efacbb" opacity=".7" />
        <path d="M147 166q13-10 26 0-5 12-13 12t-13-12Z" fill="#6e516d" />
        {smiling ? <path d="M140 182q20 24 40 0" fill="none" stroke="#6e516d" strokeWidth="4" strokeLinecap="round" />
          : <path d="M160 178q-10 14-23 2m23-2q10 14 23 2" fill="none" stroke="#6e516d" strokeWidth="4" strokeLinecap="round" />}
        <path d="M85 169 50 163m38 13-39 2m183-9 38-6m-38 13 39 2" stroke="#8266b1" strokeWidth="3" strokeLinecap="round" />
        <path d="M122 61q38-25 79 0" fill="none" stroke="#eee3fb" strokeWidth="9" strokeLinecap="round" />
        {stars && <g className="seal-stars" fill="#e8b957"><path d="m40 62 5 11 11 5-11 5-5 11-5-11-11-5 11-5Z"/><path d="m270 45 4 9 9 4-9 4-4 9-4-9-9-4 9-4Z"/></g>}
        {mood === "syncing" && <circle className="seal-sync-ring" cx="160" cy="150" r="139" fill="none" stroke="#9272c4" strokeWidth="4" strokeDasharray="18 10" />}
      </svg>
      <div className="speech">{message || lines[mood]}</div>
    </div>
  );
}
