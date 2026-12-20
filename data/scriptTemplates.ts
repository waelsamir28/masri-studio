export type TemplateCategory = 'ADS' | 'DRAMA' | 'PODCAST' | 'COMEDY' | 'GREETINGS';

export interface ScriptTemplate {
  id: string;
  category: TemplateCategory;
  titleAr: string;
  titleEn: string;
  text: string;
  recommendedPresetId?: string;
}

export const TEMPLATE_CATEGORIES: { id: 'ALL' | TemplateCategory; labelAr: string; labelEn: string }[] = [
  { id: 'ALL', labelAr: 'الكل', labelEn: 'All' },
  { id: 'ADS', labelAr: 'إعلانات', labelEn: 'Ads' },
  { id: 'DRAMA', labelAr: 'دراما', labelEn: 'Drama' },
  { id: 'PODCAST', labelAr: 'بودكاست', labelEn: 'Podcast' },
  { id: 'COMEDY', labelAr: 'كوميدي', labelEn: 'Comedy' },
  { id: 'GREETINGS', labelAr: 'ترحيب ورسائل', labelEn: 'Greetings' },
];

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  // ==================== إعلانات (ADS) ====================
  {
    id: 't_ads_flash',
    category: 'ADS',
    titleAr: 'عرض سريع وخصومات',
    titleEn: 'Flash Sale Promo',
    text: '(بمنتهى الحماس والطاقة) الحق يا باشا... العرض ده بجد مش هيتكرر تاني! خصومات بتوصل لـ ٥٠٪ على كل حاجة ولفترة محدودة أوي... اطلب دلوقتي وخلي الحاجة توصلك لحد باب البيت، والشحن كمان ببلاش!',
    recommendedPresetId: 'p_ads_1',
  },
  {
    id: 't_ads_food',
    category: 'ADS',
    titleAr: 'إعلان مطعم وأكل',
    titleEn: 'Restaurant & Food Ad',
    text: '(بنبرة دافية ومشوّقة) جعان؟ ومش قادر تفكر تاكل إيه دلوقتي؟ ... اسمع مني، أول ما تشم ريحة الأكل الطازة والتتبيلة اللي على أصولها... هتعرف يعني إيه مزاج بجد! اطلب أوردرك دلوقتي واستنى طعم حكاية.',
    recommendedPresetId: 'p_ads_6',
  },
  {
    id: 't_ads_fashion',
    category: 'ADS',
    titleAr: 'براند أزياء وشياكة',
    titleEn: 'Fashion & Style Spot',
    text: '(نبرة واثقة وقوية) الشياكة مش بس لبس... الشياكة حضور! الكوليكشن الجديد وصل دلوقتي بتفاصيل معموله عشان تليق بيك في كل مشوار... جرّبه النهارده وخلي الكل يسألك جايبه منين.',
    recommendedPresetId: 'p_promo',
  },
  {
    id: 't_ads_reel',
    category: 'ADS',
    titleAr: 'خطّاف لريلز وتيك توك',
    titleEn: 'Short Reel Hook',
    text: '(تكلم بسرعة) استنى استنى... ماتعملش سكرول! لو لسه بتدور على حل سهل وسريع يوفر عليك وقت ومجهود كل يوم... الفيديو ده معمول عشانك إنت بالذات!',
    recommendedPresetId: 'p_ads_3',
  },
  {
    id: 't_ads_realestate',
    category: 'ADS',
    titleAr: 'إعلان عقارات ومشروع فخم',
    titleEn: 'Luxury Real Estate',
    text: '(تكلم ببطء وتأكيد) تخيّل تصحى كل يوم على هدوء حقيقي... ومساحات خضرا حواليك من كل ناحية... ده مش حلم، ده مكانك الجديد اللي تستاهله. احجز وحدتك دلوقتي بأحسن نظام تقسيط.',
    recommendedPresetId: 'p_ads_4',
  },

  // ==================== دراما (DRAMA) ====================
  {
    id: 't_drama_emotional',
    category: 'DRAMA',
    titleAr: 'مواجهة ومشاعر تقيلة',
    titleEn: 'Emotional Confrontation',
    text: '(تنهيدة) بص بقى... أنا سكت كتير أوي عشان خاطرك، وعدّيت حاجات مكانش ينفع تعدّي أبداً... بس خلاص، اللي اتكسر المرة دي... مبقاش يرجع زي الأول تاني.',
    recommendedPresetId: 'p_sad',
  },
  {
    id: 't_drama_suspense',
    category: 'DRAMA',
    titleAr: 'تشويق وغموض',
    titleEn: 'Suspense & Mystery',
    text: '(همس) اسكت خالص... سامع الصوت اللي بره ده؟ ... أنا مش مطمن أبداً للمكان هنا. الباب كان مقفول بالمفتاح من خمس دقايق بس... إزاي اتفتح دلوقتي؟!',
    recommendedPresetId: 'p_secret',
  },
  {
    id: 't_drama_nostalgia',
    category: 'DRAMA',
    titleAr: 'حنين وذكريات',
    titleEn: 'Nostalgic Monologue',
    text: '(بهدوء وحنين) يااه... فاكر الشارع ده كان عامل إزاي زمان؟ ... كنا نقعد قدام القهوة لحد الفجر، نضحك على أي حاجة ومفيش همّ شايلينه... الدنيا اتغيرت أوي يا صاحبي.',
    recommendedPresetId: 'p_nostalgic',
  },
  {
    id: 't_drama_story',
    category: 'DRAMA',
    titleAr: 'بداية حكاية مشوّقة',
    titleEn: 'Storyteller Opener',
    text: '(نبرة تشويق وإثارة) القصة دي بدأت في ليلة شتوية هادية أوي في وسط البلد... مكالمة واحدة بس جت على التليفون في نص الليل... وغيرت حياة راجل كامل للأبد!',
    recommendedPresetId: 'p_storyteller',
  },

  // ==================== بودكاست (PODCAST) ====================
  {
    id: 't_pod_intro',
    category: 'PODCAST',
    titleAr: 'مقدمة حلقة بودكاست',
    titleEn: 'Podcast Episode Intro',
    text: 'أهلاً بيكم في حلقة جديدة من بودكاست كلام من القلب... اعملك كوباية شاي حلوة واقعد مستريح، عشان النهارده هنتكلم في موضوع كلنا بنمر بيه بس قليل أوي اللي بيتكلم فيه بصراحة!',
    recommendedPresetId: 'p_natural',
  },
  {
    id: 't_pod_reflect',
    category: 'PODCAST',
    titleAr: 'وقفة وتفكير هادي',
    titleEn: 'Thoughtful Reflection',
    text: '(تكلم ببطء وتأكيد) عمرك سألت نفسك... إحنا ليه دايماً مستعجلين؟ ... بنجري ورا بكرة وننسى نعيش النهارده. يمكن أهم خطوة تعملها الأسبوع ده... إنك تاخد نفس وتهدى شوية.',
    recommendedPresetId: 'p_confident',
  },
  {
    id: 't_pod_question',
    category: 'PODCAST',
    titleAr: 'سؤال للضيف',
    titleEn: 'Interview Question',
    text: '(نبرة استفهام) طب خليني أسألك سؤال صريح أوي... إيه اللحظة اللي حسيت فيها إنك خلاص مش قادر تكمل، وإيه اللي خلاك تقف على رجلك تاني وتبدأ من الأول؟',
    recommendedPresetId: 'p_natural',
  },
  {
    id: 't_pod_outro',
    category: 'PODCAST',
    titleAr: 'خاتمة حلقة بودكاست',
    titleEn: 'Podcast Episode Outro',
    text: '(ضحكة خفيفة) وبكده نكون وصلنا لآخر حلقتنا النهارده... لو الكلام لمسك أو فكرك بموقف، ابعته لصاحبك اللي محتاج يسمعه، واستنونا الحلقة الجاية في نفس المعاد!',
    recommendedPresetId: 'p_hopeful',
  },

  // ==================== كوميدي (COMEDY) ====================
  {
    id: 't_com_traffic',
    category: 'COMEDY',
    titleAr: 'زحمة ومواقف يومية',
    titleEn: 'Daily Traffic Rant',
    text: '(تنهيدة) يعني أنا خارج من البيت قبل المعاد بساعتين كاملين... عشان أبقى شاطر ومش متأخر... (ضحكة) وفي الآخر الإشارة تفتح دقيقتين وتقفل نص ساعة! هو إحنا بنروح الشغل ولا بنسافر محافظة تانية؟',
    recommendedPresetId: 'p_sarcastic',
  },
  {
    id: 't_com_coffee',
    category: 'COMEDY',
    titleAr: 'القهوة والمزاج',
    titleEn: 'Morning Coffee Joke',
    text: 'ماتكلمنيش قبل أول كوباية قهوة الصبح... (همس) بجد والله لمصلحتك! يعني أنا قبل القهوة دي ببقى في عالم تاني خالص، حتى اسمي ممكن أنساه... (ضحكة) خليني أفوق الأول وبعدين نتفاهم.',
    recommendedPresetId: 'p_sleepy',
  },
  {
    id: 't_com_diet',
    category: 'COMEDY',
    titleAr: 'الدايت اللي مبيخلصش',
    titleEn: 'Starting Diet Tomorrow',
    text: '(بمنتهى الحماس والطاقة) خلاص يا جماعة... من يوم السبت الجاي هبدأ دايت محترم وجيم كل يوم! ... (تنهيدة) بس النهارده بقى؟ هاتلي واحد حواوشي وسندوتش كبدة عشان نودّع الأكل بوداع يليق بيه!',
    recommendedPresetId: 'p_happy',
  },
  {
    id: 't_com_prank',
    category: 'COMEDY',
    titleAr: 'مقدمة مقلب وهزار',
    titleEn: 'Playful Prank Intro',
    text: '(ضحكة) يا مساااء الفل على كل الحبايب! النهارده بقى محضّرلكم مقلب صغير أوي في صاحبي اللي فاكر نفسه أذكى واحد في الشلة... خليكم معايا وهتشوفوا هيعمل إيه دلوقتي!',
    recommendedPresetId: 'p_star_ramez',
  },

  // ==================== ترحيب ورسائل (GREETINGS) ====================
  {
    id: 't_greet_welcome',
    category: 'GREETINGS',
    titleAr: 'رسالة ترحيب وخدمة عملاء',
    titleEn: 'Friendly Welcome / IVR',
    text: 'أهلاً بيك يا فندم، نوّرتنا! إحنا موجودين هنا عشان نساعدك ونرد على كل استفساراتك بأسرع وقت... اختار الخدمة اللي محتاجها وهنكون معاك حالاً.',
    recommendedPresetId: 'p_formal',
  },
  {
    id: 't_greet_eid',
    category: 'GREETINGS',
    titleAr: 'تهنئة بالعيد أو رمضان',
    titleEn: 'Ramadan / Eid Greeting',
    text: '(بمنتهى الحماس والطاقة) كل سنة وإنتو طيبين وبألف خير يا رب! ربنا يجعل الأيام دي مليانة فرحة ورزق ولمّة حلوة مع كل اللي بتحبوهم... عيدكم مبارك!',
    recommendedPresetId: 'p_hopeful',
  },
  {
    id: 't_greet_voice',
    category: 'GREETINGS',
    titleAr: 'رسالة صوتية قصيرة',
    titleEn: 'Quick Voice Note',
    text: 'إزيك يا بطل، عامل إيه؟ ... معلش والله اتشغلت شوية اليومين اللي فاتوا، بس افتكرتك وحبيت أطمن عليك... كلمني لما تفضى نرتب قعدة قريب!',
    recommendedPresetId: 'p_natural',
  },
];
