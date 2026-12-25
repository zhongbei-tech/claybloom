import { sys } from 'cc';

export type Locale = 'zh-Hans' | 'en' | 'ja' | 'ko';

const LOCALE_ORDER: readonly Locale[] = ['zh-Hans', 'en', 'ja', 'ko'];
const LOCALE_STORAGE_KEY = 'claybloom_locale';

const MESSAGES: Record<Locale, Record<string, string>> = {
    'zh-Hans': {
        title: 'ClayBloom',
        start: '开始',
        continue: '继续 · 第 {level} 关',
        back: '返回',
        restart: '重开',
        pause: '暂停',
        pauseTitle: '已暂停',
        resume: '继续游戏',
        home: '返回主页',
        levels: '选关',
        levelsTitle: '选择关卡',
        levelLocked: '请先通关前置关卡',
        settings: '设置',
        settingsTitle: '设置',
        soundOn: '音效：开',
        soundOff: '音效：关',
        hapticsOn: '震动：开',
        hapticsOff: '震动：关',
        langName: '语言：简体中文',
        privacyTitle: '隐私政策',
        privacyBody:
            '无需注册，存档保存在设备上。\n\n您可自愿观看 AdMob 激励视频获取帮助。广告服务可能处理设备标识、IP 地址、互动与诊断信息。\n\n如有数据选项，您可分别授权 Firebase 使用游戏事件和设备信息改进体验，或收集崩溃报告排查故障。默认关闭，可随时更改。\n\n联系 hello@zhongbei.tech',
        dataOptions: '数据选项',
        gotIt: '我知道了',
        hud: '第 {level} 关  ·  花束 {bouquets}/{target}  ·  花瓣 {petals}',
        homeProgress: '第 {level} 关  ·  {theme}',
        homeMeta: '花瓣 {petals} · 花架 {unlocked}/{total}',
        winResult: '第 {level} 关完成',
        winSub: '花束 {bouquets}/{target}  ·  +{petals} 花瓣',
        nextLevel: '下一关',
        failResult: '空间不足 · 花束 {bouquets}/{target}',
        watchAdClear: '看广告清空 3 格',
        adLoading: '广告准备中，请稍后再试',
        combo: '连绽 ×{n}！',
        shelfUnlockedToast: '解锁新花架摆件！',
        pageInfo: '{page} / {total}',
        theme_1: '晨露花房',
        theme_2: '陶土工坊',
        theme_3: '向阳露台',
        theme_4: '微风花市',
        theme_5: '暮色温室',
        theme_6: '秘境花园',
    },
    en: {
        title: 'ClayBloom',
        start: 'Play',
        continue: 'Play · Lv.{level}',
        back: 'Back',
        restart: 'Restart',
        pause: 'Pause',
        pauseTitle: 'Paused',
        resume: 'Resume',
        home: 'Home',
        levels: 'Levels',
        levelsTitle: 'Select Level',
        levelLocked: 'Clear previous level to unlock',
        settings: 'Settings',
        settingsTitle: 'Settings',
        soundOn: 'Sound: ON',
        soundOff: 'Sound: OFF',
        hapticsOn: 'Haptics: ON',
        hapticsOff: 'Haptics: OFF',
        langName: 'Language: English',
        privacyTitle: 'Privacy Policy',
        privacyBody:
            'No account needed. Saves stay on this device.\n\nOptional AdMob videos provide help. Ads may use device IDs, IP address, interactions and diagnostics.\n\nWhere available, Data choices lets you separately allow Firebase usage events and device info to improve play, or crash reports to fix errors. Both are off by default. Change anytime.\n\nContact hello@zhongbei.tech',
        dataOptions: 'Data choices',
        gotIt: 'Got It',
        hud: 'Lv.{level}  ·  {bouquets}/{target}  ·  ✿ {petals}',
        homeProgress: 'Level {level}  ·  {theme}',
        homeMeta: 'Petals {petals} · Shelf {unlocked}/{total}',
        winResult: 'Level {level} Clear!',
        winSub: 'Bouquets {bouquets}/{target}  ·  +{petals} Petals',
        nextLevel: 'Next Level',
        failResult: 'No Space · {bouquets}/{target}',
        watchAdClear: 'Watch Ad: Clear 3',
        adLoading: 'Ad loading, please try again',
        combo: 'Bloom ×{n}!',
        shelfUnlockedToast: 'New Greenhouse Ornament Unlocked!',
        pageInfo: '{page} / {total}',
        theme_1: 'Morning Greenhouse',
        theme_2: 'Clay Workshop',
        theme_3: 'Sunlit Terrace',
        theme_4: 'Breezy Market',
        theme_5: 'Twilight Conservatory',
        theme_6: 'Secret Garden',
    },
    ja: {
        title: 'ClayBloom',
        start: 'スタート',
        continue: 'つづける · Lv.{level}',
        back: '戻る',
        restart: 'やり直し',
        pause: '一時停止',
        pauseTitle: '一時停止',
        resume: '再開',
        home: 'ホーム',
        levels: 'ステージ',
        levelsTitle: 'ステージ選択',
        levelLocked: '前のステージをクリアして解放',
        settings: '設定',
        settingsTitle: '設定',
        soundOn: 'サウンド：オン',
        soundOff: 'サウンド：オフ',
        hapticsOn: '振動：オン',
        hapticsOff: '振動：オフ',
        langName: '言語：日本語',
        privacyTitle: 'プライバシーポリシー',
        privacyBody:
            '登録は不要です。セーブデータは端末に保存されます。\n\n任意の AdMob 動画でヒントなどを得られます。広告には端末 ID、IP アドレス、操作や診断情報が使われる場合があります。\n\nデータ設定がある場合は、Firebase による改善用の利用統計と端末情報、障害調査用のクラッシュ報告を個別に許可できます。初期設定はオフで、いつでも変更できます。\n\n連絡先 hello@zhongbei.tech',
        dataOptions: 'データ設定',
        gotIt: '了解',
        hud: 'Lv.{level}  ·  花束 {bouquets}/{target}  ·  花びら {petals}',
        homeProgress: 'ステージ {level}  ·  {theme}',
        homeMeta: '花びら {petals} · 花棚 {unlocked}/{total}',
        winResult: 'ステージ {level} クリア！',
        winSub: '花束 {bouquets}/{target}  ·  +{petals} 花びら',
        nextLevel: '次のステージ',
        failResult: '空きなし · 花束 {bouquets}/{target}',
        watchAdClear: '広告で3マス消去',
        adLoading: '広告を準備中…もう一度お試しください',
        combo: 'コンボ ×{n}！',
        shelfUnlockedToast: '新しい花棚アイテム解放！',
        pageInfo: '{page} / {total}',
        theme_1: '朝露の温室',
        theme_2: '粘土工房',
        theme_3: '陽だまりテラス',
        theme_4: 'そよ風の花市',
        theme_5: '夕暮れの温室',
        theme_6: '秘密の花園',
    },
    ko: {
        title: 'ClayBloom',
        start: '시작',
        continue: '계속 · Lv.{level}',
        back: '뒤로',
        restart: '다시하기',
        pause: '일시정지',
        pauseTitle: '일시정지',
        resume: '계속하기',
        home: '홈으로',
        levels: '레벨',
        levelsTitle: '레벨 선택',
        levelLocked: '이전 레벨을 클리어해 주세요',
        settings: '설정',
        settingsTitle: '설정',
        soundOn: '사운드: 켜짐',
        soundOff: '사운드: 꺼짐',
        hapticsOn: '진동: 켜짐',
        hapticsOff: '진동: 꺼짐',
        langName: '언어: 한국어',
        privacyTitle: '개인정보 처리방침',
        privacyBody:
            '가입이 필요 없으며 진행 상황은 기기에 저장됩니다.\n\n선택한 AdMob 보상형 광고로 도움을 받을 수 있습니다. 광고에 기기 ID, IP 주소, 상호작용 및 진단 정보가 사용될 수 있습니다.\n\n데이터 설정이 있는 경우 Firebase에 게임 개선용 사용 통계 및 기기 정보, 오류 해결용 비정상 종료 보고서를 각각 허용할 수 있습니다. 기본값은 꺼짐이며 언제든 변경할 수 있습니다.\n\n문의 hello@zhongbei.tech',
        dataOptions: '데이터 설정',
        gotIt: '확인',
        hud: 'Lv.{level}  ·  꽃다발 {bouquets}/{target}  ·  꽃잎 {petals}',
        homeProgress: '레벨 {level}  ·  {theme}',
        homeMeta: '꽃잎 {petals} · 꽃선반 {unlocked}/{total}',
        winResult: '레벨 {level} 클리어!',
        winSub: '꽃다발 {bouquets}/{target}  ·  +{petals} 꽃잎',
        nextLevel: '다음 레벨',
        failResult: '공간 부족 · 꽃다발 {bouquets}/{target}',
        watchAdClear: '광고 보고 3칸 비우기',
        adLoading: '광고 준비 중입니다. 잠시 후 다시 시도하세요',
        combo: '콤보 ×{n}!',
        shelfUnlockedToast: '새 온실 장식 해금!',
        pageInfo: '{page} / {total}',
        theme_1: '아침 이슬 온실',
        theme_2: '점토 공방',
        theme_3: '햇살 테라스',
        theme_4: '산들바람 꽃시장',
        theme_5: '황혼의 온실',
        theme_6: '비밀의 정원',
    },
};

export function detectLocale(lang?: string): Locale {
    let raw = lang ?? '';
    if (!raw && typeof navigator !== 'undefined' && navigator) {
        raw =
            navigator.language ||
            (Array.isArray(navigator.languages) && navigator.languages[0] ? navigator.languages[0] : '') ||
            '';
    }
    if (!raw) {
        raw = sys.languageCode || sys.language || '';
    }
    raw = String(raw).toLowerCase();

    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('ko')) return 'ko';
    if (raw.startsWith('zh')) return 'zh-Hans';
    if (raw.startsWith('en')) return 'en';
    return raw ? 'en' : 'zh-Hans';
}

let currentLocale: Locale = detectLocale();

export function initLocale(): Locale {
    try {
        const saved = sys.localStorage?.getItem(LOCALE_STORAGE_KEY) as Locale | null;
        if (saved && MESSAGES[saved]) {
            currentLocale = saved;
            return currentLocale;
        }
    } catch {
        // Ignore storage errors
    }
    currentLocale = detectLocale();
    return currentLocale;
}

export function getLocale(): Locale {
    return currentLocale;
}

export function setLocale(locale: Locale): void {
    if (MESSAGES[locale]) {
        currentLocale = locale;
        try {
            sys.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
        } catch {
            // Ignore storage errors
        }
    }
}

export function cycleLocale(): Locale {
    const idx = LOCALE_ORDER.indexOf(currentLocale);
    const next = LOCALE_ORDER[(idx + 1) % LOCALE_ORDER.length];
    setLocale(next);
    return next;
}

export function t(key: string, params?: Record<string, string | number>): string {
    const table = MESSAGES[currentLocale] || MESSAGES['zh-Hans'];
    let text = table[key] ?? MESSAGES['zh-Hans'][key] ?? key;
    if (params) {
        for (const [k, v] of Object.entries(params)) {
            text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
    }
    return text;
}
