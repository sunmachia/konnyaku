/*
 * アンケートの設問定義
 *
 * survey/index.html（回答画面）と survey/admin/index.html（管理画面）で共有します。
 * value は GAS（gas/Code.gs）の許可リストと一致させてください。
 */
window.KONNYAKU_SURVEY = window.KONNYAKU_SURVEY || {};
window.KONNYAKU_SURVEY.questions = [
  {
    id: 'age',
    no: '01',
    group: 'profile',
    eyebrow: 'ABOUT YOU',
    navLabel: '年齢',
    title: '年齢',
    hint: 'あてはまるものを選んでください。',
    accent: 'sky',
    required: true,
    options: [
      { value: 'under_10', label: '10代未満', color: '#6faabd' },
      { value: '10s', label: '10代', color: '#2f7f9b' },
      { value: '20s', label: '20代', color: '#4f7656' },
      { value: '30s', label: '30代', color: '#82a583' },
      { value: '40s', label: '40代', color: '#c9b47a' },
      { value: '50s', label: '50代', color: '#cf8f5e' },
      { value: '60s_over', label: '60代以上', color: '#8a7f9e' }
    ]
  },
  {
    id: 'gender',
    no: '02',
    group: 'profile',
    eyebrow: 'ABOUT YOU',
    navLabel: '性別',
    title: '性別',
    hint: '回答は任意です。選ばなくても送信できます。',
    accent: 'leaf',
    required: false,
    options: [
      { value: 'female', label: '女性', color: '#cf4f5e' },
      { value: 'male', label: '男性', color: '#2f7f9b' },
      { value: 'other', label: 'その他', color: '#8a7f9e' },
      { value: 'no_answer', label: '回答しない', color: '#d9d3c5' }
    ]
  },
  {
    id: 'taste',
    no: '03',
    eyebrow: 'TASTE',
    navLabel: '味',
    title: 'このクレープの味はいかがでしたか？',
    hint: '味の印象を、ひとつ選んでください。',
    accent: 'berry',
    required: true,
    options: [
      { value: 'very_tasty', label: 'とてもおいしい', color: '#4f7656' },
      { value: 'tasty', label: 'おいしい', color: '#82a583' },
      { value: 'neutral', label: 'ふつう', color: '#d9d3c5' },
      { value: 'not_very_tasty', label: '少し好みに合わなかった', color: '#b8ab97', tint: '#f5f1ea', muted: true },
      { value: 'not_tasty', label: '好みに合わなかった', color: '#8a8175', tint: '#f0ede7', muted: true }
    ]
  },
  {
    id: 'texture',
    no: '04',
    eyebrow: 'TEXTURE',
    navLabel: '食感',
    title: 'クレープの食感はいかがでしたか？',
    hint: '生地の食感の印象を教えてください。',
    accent: 'leaf',
    required: true,
    options: [
      { value: 'very_good', label: 'とても良い', color: '#4f7656' },
      { value: 'good', label: '良い', color: '#82a583' },
      { value: 'neutral', label: 'ふつう', color: '#d9d3c5' },
      { value: 'not_very_good', label: 'あまり良くない', color: '#e6a7a0' },
      { value: 'not_good', label: '良くない', color: '#cf4f5e' }
    ]
  },
  {
    id: 'aroma',
    no: '05',
    eyebrow: 'AROMA',
    navLabel: 'こんにゃくの香り',
    title: 'こんにゃく特有の香りをどの程度感じましたか？',
    hint: '香りの強さを、ひとつ選んでください。',
    accent: 'sky',
    required: true,
    options: [
      { value: 'not_at_all', label: 'まったく感じない', color: '#dceff6' },
      { value: 'hardly', label: 'あまり感じない', color: '#a9d4df' },
      { value: 'slightly', label: '少し感じる', color: '#6faabd' },
      { value: 'noticeable', label: '感じる', color: '#3d869c' },
      { value: 'strongly', label: '強く感じる', color: '#22343e' }
    ]
  },
  {
    id: 'konnyakuTaste',
    no: '06',
    eyebrow: 'KONNYAKU TASTE',
    navLabel: 'こんにゃくの味',
    title: 'こんにゃく特有の味をどの程度感じましたか？',
    hint: '味の強さを、ひとつ選んでください。',
    accent: 'sky',
    required: true,
    options: [
      { value: 'not_at_all', label: 'まったく感じない', color: '#dceff6' },
      { value: 'hardly', label: 'あまり感じない', color: '#a9d4df' },
      { value: 'slightly', label: '少し感じる', color: '#6faabd' },
      { value: 'noticeable', label: '感じる', color: '#3d869c' },
      { value: 'strongly', label: '強く感じる', color: '#22343e' }
    ]
  },
  {
    id: 'textureDifference',
    no: '07',
    eyebrow: 'COMPARE',
    navLabel: '食感の違い',
    title: '普段のクレープと比べて、食感の違いを感じましたか？',
    hint: 'ふだん食べるクレープと比べて選んでください。',
    accent: 'sun',
    required: true,
    options: [
      { value: 'clear', label: 'はっきり感じた', color: '#2f7f9b' },
      { value: 'slight', label: '少し感じた', color: '#7db7c8' },
      { value: 'none', label: '感じなかった', color: '#d9d3c5' },
      { value: 'hard_to_compare', label: '普段のクレープと比べにくい', color: '#c9b47a' }
    ]
  },
  {
    id: 'eatAgain',
    no: '08',
    eyebrow: 'AGAIN',
    navLabel: 'また食べたいか',
    title: '機会があれば、また食べたいと思いますか？',
    hint: '率直な気持ちで選んでください。',
    accent: 'berry',
    required: true,
    options: [
      { value: 'definitely', label: 'ぜひ食べたい', color: '#4f7656' },
      { value: 'yes', label: '食べたい', color: '#8fb08e' },
      { value: 'maybe', label: 'どちらともいえない', color: '#d9c27a' },
      { value: 'not_really', label: 'あまり食べたくない', color: '#e6a7a0' },
      { value: 'no', label: '食べたくない', color: '#cf4f5e' }
    ]
  }
];
