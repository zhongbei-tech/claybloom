import { GameData } from './GameData';
import {
    _decorator,
    BlockInputEvents,
    Camera,
    Color,
    Component,
    director,
    dynamicAtlasManager,
    EventTouch,
    Graphics,
    ImageAsset,
    Label,
    LabelShadow,
    Layers,
    Node,
    profiler,
    ResolutionPolicy,
    resources,
    screen,
    Sprite,
    SpriteFrame,
    sys,
    Texture2D,
    TTFFont,
    tween,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
    view,
} from 'cc';
import { AdService } from './AdService';
import { BOARD_CENTER_Y, CellCoord, GridModel, HEX_RADIUS, HEX_WIDTH } from './GridModel';
import { cycleLocale, getLocale, initLocale, Locale, setLocale, t } from './i18n';
import { getLevelConfig, getPotColorName, LEVELS, POT_COLORS, randomPotColor, TOTAL_LEVELS } from './LevelData';
import { AudioKit } from './shared/AudioKit';
import { HapticsKit } from './shared/HapticsKit';
import { LifecycleGuard } from './shared/LifecycleGuard';
import { RewardedAdService } from './shared/RewardedAdService';
import { SafeAreaAdapter } from './shared/SafeAreaAdapter';
import { StorageKit, StorageSchema } from './shared/StorageKit';
import { Toast } from './shared/Toast';

const { ccclass } = _decorator;

const SHELF_THRESHOLDS: readonly number[] = [30, 60, 100, 150, 220, 300];
const SHELF_COUNT = SHELF_THRESHOLDS.length;

function calcShelfUnlocked(petals: number): number {
    let unlocked = 0;
    for (const threshold of SHELF_THRESHOLDS) {
        if (petals >= threshold) unlocked += 1;
    }
    return unlocked;
}

interface ClayBloomSave {
    highestLevel: number;
    lastLevel: number;
    levelBouquets: number;
    petals: number;
    shelfUnlocked: number;
}

const SAVE_SCHEMA: StorageSchema<ClayBloomSave> = {
    key: 'claybloom_save',
    version: 3,
    createDefault: (): ClayBloomSave => ({
        highestLevel: 1,
        lastLevel: 1,
        levelBouquets: 0,
        petals: 0,
        shelfUnlocked: 0,
    }),
    migrate: (oldData: any): ClayBloomSave => {
        const rawHighest = Number(oldData?.highestLevel ?? oldData?.level ?? 1) || 1;
        const rawLast = Number(oldData?.lastLevel ?? oldData?.level ?? rawHighest) || rawHighest;
        const highestLevel = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(Math.max(rawHighest, rawLast))));
        const lastLevel = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawLast)));
        const petals = Math.max(0, Math.floor(Number(oldData?.petals ?? 0) || 0));
        const rawUnlocked = Math.max(
            0,
            Math.min(SHELF_COUNT, Math.floor(Number(oldData?.shelfUnlocked ?? 0) || 0)),
        );
        return {
            highestLevel,
            lastLevel,
            levelBouquets: Math.max(0, Math.floor(Number(oldData?.levelBouquets ?? 0) || 0)),
            petals,
            shelfUnlocked: Math.max(rawUnlocked, calcShelfUnlocked(petals)),
        };
    },
};

const DESIGN_W = 750;
const DESIGN_H = 1334;
const BG_ART_W = 750;
const BG_ART_H = 1624;
const HUD_BTN_SIZE = 76;
const TRAY_Y = -492;
const TRAY_SLOT_XS = [-168, 0, 168];
const TRAY_HIT_RADIUS = 82;
const DRAG_LIFT_OFFSET_Y = 68;
const COMBO_WINDOW_MS = 4500;

const BOARD_PLATE_W = 720;
const BOARD_PLATE_H = 770;
const BOARD_POT_SPRITE_SIZE = 70;
const TRAY_POT_SPRITE_SIZE = 84;
const DRAG_POT_SPRITE_SIZE = 92;
const BOUQUET_SPRITE_SIZE = 116;
const MODAL_CARD_W = 580;
const MODAL_CARD_H = 330;

const HOME_HERO_SIZE = 480;
const HOME_HERO_Y = 178;
const SHELF_ROW_Y = -138;
const SHELF_SLOT_SIZE = 104;
const SHELF_SLOT_SPACING = 96;
const SHELF_SPRITE_SIZE = 84;

const SHELF_SILHOUETTE_COLOR = new Color(0x5A, 0x48, 0x3B, 52);
const SHELF_LOCKED_FILL = new Color(0xFB, 0xF7, 0xF2, 0x55);

const BG_COLOR = new Color(0xF6, 0xF0, 0xE8, 0xFF);
const INK_DARK = new Color(0x52, 0x3F, 0x2F, 0xFF);
const INK_MUTED = new Color(0x88, 0x73, 0x5F, 0xFF);
const PLATE_FALLBACK_SHADOW = new Color(0x5E, 0x48, 0x35, 0x3A);
const PLATE_FALLBACK_FILL = new Color(0xB4, 0x99, 0x7D, 0xFF);
const HEX_RECESS_FILL = new Color(0x9E, 0x7F, 0x60, 0x9E);
const HEX_RECESS_INNER_STROKE = new Color(0xEA, 0xDD, 0xCE, 0xB8);
const TRAY_FILL = new Color(0xF2, 0xE9, 0xDC, 0xF5);
const TRAY_SHADOW = new Color(0x9B, 0x82, 0x6B, 0x36);
const BTN_PRIMARY_BG = new Color(0xE2, 0x76, 0x7C, 0xFF);
const CARD_BG = new Color(0xFC, 0xF7, 0xEE, 0xFF);
const CARD_INNER_BG = new Color(0xF2, 0xE9, 0xDB, 0xFF);
const HERO_MAT_BG = new Color(0xFC, 0xF8, 0xF0, 0xFF);
const HERO_SHADOW_BG = new Color(0x9A, 0x80, 0x67, 0x3E);
const HUD_PILL_BG = new Color(0xF2, 0xE8, 0xDA, 0xEB);
const BACKDROP_COLOR = new Color(0x36, 0x2A, 0x20, 0xA8);
const WHITE = new Color(0xFF, 0xFF, 0xFF, 0xFF);
const SYSTEM_ROUNDED_FONT = 'Hiragino Maru Gothic ProN, PingFang SC, Apple SD Gothic Neo, sans-serif';

type ScreenMode = 'home' | 'play';
type PlayStatus = 'playing' | 'won' | 'failed';

interface ArtRegistry {
    bgDesk: SpriteFrame | null;
    boardPlate: SpriteFrame | null;
    homeHero: SpriteFrame | null;
    bouquet: SpriteFrame | null;
    pots: Record<string, SpriteFrame | null>;
    shelves: (SpriteFrame | null)[];
}

function hexToColor(hex: string, alpha = 255): Color {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 0;
    const g = parseInt(clean.substring(2, 4), 16) || 0;
    const b = parseInt(clean.substring(4, 6), 16) || 0;
    return new Color(r, g, b, alpha);
}

function darkenColor(hex: string, factor = 0.82): Color {
    const c = hexToColor(hex);
    return new Color(
        Math.round(c.r * factor),
        Math.round(c.g * factor),
        Math.round(c.b * factor),
        255,
    );
}

@ccclass('GameApp')
export class GameApp extends Component {
    private rootTransform!: UITransform;
    private rootW = DESIGN_W;
    private rootH = DESIGN_H;
    private grid = new GridModel();
    private save!: ClayBloomSave;

    private screen: ScreenMode = 'home';
    private status: PlayStatus = 'playing';
    private level = 1;
    private highestLevel = 1;
    private lastLevel = 1;
    private bouquets = 0;
    private targetBouquets = 3;
    private petals = 0;
    private shelfUnlocked = 0;
    private tray: (string | null)[] = [null, null, null];

    // Drag & combo state
    private draggingSlot = -1;
    private dragColor: string | null = null;
    private hoverCell: CellCoord | null = null;
    private lastHoverKey = '';
    private isReturningDrag = false;
    private adPending = false;
    private comboCount = 0;
    private lastMergeTime = 0;
    private levelSelectPage = 0;

    // Harmonious clay typography (ZCOOLKuaiLe rounded clay TTF for zh/en/numbers + rounded system fallback for ja/ko)
    private clayFont: TTFFont | null = null;
    private managedLabels: { label: Label; forceClayFont: boolean }[] = [];

    // GPU-safe procedural SpriteFrames
    private solidSpriteFrame: SpriteFrame | null = null;
    private roundedCardSpriteFrame: SpriteFrame | null = null;

    // Art registry
    private art: ArtRegistry = {
        bgDesk: null,
        boardPlate: null,
        homeHero: null,
        bouquet: null,
        pots: {},
        shelves: Array(SHELF_COUNT).fill(null),
    };

    // Shared background nodes
    private bgLayer!: Node;
    private bgDeskNode!: Node;
    private bgDeskSprite!: Sprite;

    // Play & Home UI nodes
    private playRoot!: Node;
    private hudPillNode!: Node;
    private hudLabel!: Label;
    private hudPauseBtn!: Node;

    private homeRoot!: Node;
    private homeTitleNode!: Node;
    private homeHeroNode!: Node;
    private homeHeroSprite!: Sprite;
    private homeEmblemNode!: Node;
    private homeProgressLabel!: Label;
    private homeMetaLabel!: Label;
    private homeStartLabel!: Label;
    private shelfSlotSprites: Sprite[] = [];
    private shelfSlotLockedNodes: Node[] = [];

    private boardPlateFallbackNode!: Node;
    private boardPlateNode!: Node;
    private boardPlateSprite!: Sprite;
    private boardBgGfx!: Graphics;
    private boardPotGfx!: Graphics;
    private boardPotSpriteLayer!: Node;
    private boardPotSprites: Sprite[] = [];
    private hoverGfx!: Graphics;
    private fxLayer!: Node;

    private traySlotPotNodes: Node[] = [];
    private traySlotPotGfxs: Graphics[] = [];
    private traySlotPotSprites: Sprite[] = [];
    private dragPotNode!: Node;
    private dragShadowNode!: Node;
    private dragPotGfx!: Graphics;
    private dragPotSprite!: Sprite;

    // Modals & Overlays
    private modalRoot!: Node;
    private modalCardNode!: Node;
    private modalTitleLabel!: Label;
    private modalSubLabel!: Label;
    private modalWinBtn!: Node;
    private modalWinLabel!: Label;
    private modalFailAdBtn!: Node;
    private modalFailAdLabel!: Label;
    private modalFailRestartBtn!: Node;
    private modalFailRestartLabel!: Label;

    private pauseLayer!: Node;
    private pauseCardNode!: Node;
    private pauseTitleLabel!: Label;
    private pauseResumeLabel!: Label;
    private pauseRestartLabel!: Label;
    private pauseSoundIconSprite!: Sprite;

    private settingsLayer!: Node;
    private settingsCardNode!: Node;
    private settingsTitleLabel!: Label;
    private settingsSoundLabel!: Label;
    private settingsSoundIconSprite!: Sprite;
    private settingsHapticsLabel!: Label;
    private settingsLangLabel!: Label;
    private settingsPrivacyLabel!: Label;

    private privacyLayer!: Node;
    private privacyCardNode!: Node;
    private privacyTitleLabel!: Label;
    private privacyBodyLabel!: Label;
    private privacyGotItLabel!: Label;

    private levelSelectLayer!: Node;
    private levelSelectCardNode!: Node;
    private levelSelectTitleLabel!: Label;
    private levelPageLabel!: Label;
    private levelGridContainer!: Node;

    private onResizeBound = () => this.applyViewportLayout();
    private unsubscribeLifecycle: (() => void) | null = null;

    // ─── Typography & GPU-Safe Procedural Sprite Helpers ──────────────────

    private shouldUseClayFont(forceClayFont: boolean): boolean {
        if (!this.clayFont) return false;
        if (forceClayFont) return true;
        const loc = getLocale();
        return loc === 'zh-Hans' || loc === 'en';
    }

    private applyFontToLabel(label: Label, forceClayFont: boolean): void {
        if (!label || !label.isValid) return;
        if (this.shouldUseClayFont(forceClayFont)) {
            label.useSystemFont = false;
            label.font = this.clayFont;
        } else {
            label.font = null;
            label.useSystemFont = true;
            label.fontFamily = SYSTEM_ROUNDED_FONT;
        }
        label.updateRenderData(true);
    }

    private registerLabel(label: Label, forceClayFont = false): void {
        this.managedLabels.push({ label, forceClayFont });
        this.applyFontToLabel(label, forceClayFont);
    }

    private refreshAllLabelFonts(): void {
        this.managedLabels = this.managedLabels.filter((entry) => entry.label && entry.label.isValid);
        for (const entry of this.managedLabels) {
            this.applyFontToLabel(entry.label, entry.forceClayFont);
        }
    }

    private addWarmLabelShadow(node: Node, color = new Color(74, 52, 34, 88), offsetY = -2): void {
        const shadow = node.addComponent(LabelShadow);
        shadow.color = color;
        shadow.offset = new Vec2(0, offsetY);
        shadow.blur = 2;
    }

    /** 2x2 opaque white SpriteFrame — immune to Cocos 3.8 Native Graphics active=false / Android EGL pause bugs. */
    private getSolidSpriteFrame(): SpriteFrame {
        if (this.solidSpriteFrame) return this.solidSpriteFrame;
        const size = 2;
        const data = new Uint8Array(size * size * 4);
        data.fill(255);
        const img = new ImageAsset();
        img.reset({ _data: data, width: size, height: size, format: Texture2D.PixelFormat.RGBA8888, _compressed: false });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        this.solidSpriteFrame = sf;
        return sf;
    }

    /** 64x64 anti-aliased rounded white 9-slice SpriteFrame for rock-solid modal cards & pills on Android & iOS native. */
    private getRoundedCardSpriteFrame(): SpriteFrame {
        if (this.roundedCardSpriteFrame) return this.roundedCardSpriteFrame;
        const size = 64;
        const r = 20;
        const data = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = Math.max(0, r - (x + 0.5), x + 0.5 - (size - r));
                const dy = Math.max(0, r - (y + 0.5), y + 0.5 - (size - r));
                const dist = Math.sqrt(dx * dx + dy * dy);
                const alpha =
                    dist <= r - 0.8 ? 255 : dist >= r + 0.8 ? 0 : Math.round(((r + 0.8 - dist) / 1.6) * 255);
                const idx = (y * size + x) * 4;
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = alpha;
            }
        }
        const img = new ImageAsset();
        img.reset({ _data: data, width: size, height: size, format: Texture2D.PixelFormat.RGBA8888, _compressed: false });
        const tex = new Texture2D();
        tex.image = img;
        const sf = new SpriteFrame();
        sf.texture = tex;
        sf.insetTop = 22;
        sf.insetBottom = 22;
        sf.insetLeft = 22;
        sf.insetRight = 22;
        this.roundedCardSpriteFrame = sf;
        return sf;
    }

    private addSolidBg(node: Node, color: Color): Sprite {
        const tf = node.getComponent(UITransform)!;
        const w = tf.width;
        const h = tf.height;
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.type = Sprite.Type.SIMPLE;
        sp.spriteFrame = this.getSolidSpriteFrame();
        sp.color = color;
        tf.setContentSize(w, h);
        return sp;
    }

    private addRoundedCardBg(node: Node, color: Color): Sprite {
        const tf = node.getComponent(UITransform)!;
        const w = tf.width;
        const h = tf.height;
        const sp = node.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.type = Sprite.Type.SLICED;
        sp.spriteFrame = this.getRoundedCardSpriteFrame();
        sp.color = color;
        tf.setContentSize(w, h);
        return sp;
    }

    // ─── Lifecycle ────────────────────────────────────────────────────────

    private applyResponsiveResolution(): void {
        const frame = screen.windowSize;
        const aspect = frame.height > 0 ? frame.width / frame.height : DESIGN_W / DESIGN_H;
        const designAspect = DESIGN_W / DESIGN_H;
        const policy = aspect > designAspect ? ResolutionPolicy.FIXED_HEIGHT : ResolutionPolicy.FIXED_WIDTH;
        view.setDesignResolutionSize(DESIGN_W, DESIGN_H, policy);
    }

    start(): void {
        GameData.start();
        dynamicAtlasManager.enabled = false;
        profiler.hideStats();
        initLocale();
        AdService.init();
        AudioKit.init({ storagePrefix: 'claybloom_audio', defaultBgmVolume: 0.42, defaultSfxVolume: 0.9 });
        HapticsKit.init({
            storagePrefix: 'claybloom_haptics',
            iosBridgeClass: 'HapticsBridge',
            androidBridgeClass: 'com/claybloom/bridge/HapticsBridge',
        });

        this.applyResponsiveResolution();
        this.applyPageBackground();

        const scene = director.getScene();
        const camera = scene?.getComponentInChildren(Camera);
        if (camera) {
            camera.clearColor = BG_COLOR;
        }

        this.node.layer = Layers.Enum.UI_2D;
        this.rootTransform = this.node.getComponent(UITransform) || this.node.addComponent(UITransform);

        this.save = StorageKit.load(SAVE_SCHEMA);
        this.highestLevel = Math.max(1, Math.min(TOTAL_LEVELS, this.save.highestLevel || 1));
        this.lastLevel = Math.max(1, Math.min(TOTAL_LEVELS, this.save.lastLevel || this.highestLevel));
        this.level = this.lastLevel;
        this.petals = Math.max(0, Math.floor(Number(this.save.petals ?? 0) || 0));
        const savedUnlocked = Math.max(
            0,
            Math.min(SHELF_COUNT, Math.floor(Number(this.save.shelfUnlocked ?? 0) || 0)),
        );
        this.shelfUnlocked = Math.max(savedUnlocked, calcShelfUnlocked(this.petals));
        this.bouquets = Math.max(0, Math.floor(Number(this.save.levelBouquets ?? 0) || 0));

        this.buildBackgroundLayer();
        this.buildPlayLayer();
        this.buildHomeLayer();
        this.buildModalLayer();
        this.buildPauseOverlay();
        this.buildSettingsOverlay();
        this.buildPrivacyOverlay();
        this.buildLevelSelectOverlay();
        this.applyViewportLayout();
        this.bindDragEvents();

        this.unsubscribeLifecycle = LifecycleGuard.subscribe({
            onPause: () => {
                if (
                    !RewardedAdService.isShowing &&
                    this.screen === 'play' &&
                    this.status === 'playing' &&
                    !this.modalRoot.active &&
                    !this.pauseLayer.active
                ) {
                    this.openPauseOverlay();
                }
            },
        });

        view.on('canvas-resize', this.onResizeBound, this);

        this.startLevel(this.level, this.bouquets);
        this.setScreen('home');
        this.loadArtAssets();
        this.exposeDebugHook();
    }

    onDestroy(): void {
        view.off('canvas-resize', this.onResizeBound, this);
        this.unsubscribeLifecycle?.();
        this.node.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    }

    private applyPageBackground(): void {
        if (!sys.isBrowser || typeof document === 'undefined') return;
        try {
            if (document.documentElement?.style) {
                document.documentElement.style.backgroundColor = '#F6F0E8';
            }
            if (document.body?.style) {
                document.body.style.backgroundColor = '#F6F0E8';
            }
        } catch {
            // Ignore DOM styling failures on non-browser runtimes
        }
    }

    private getHudTopY(): number {
        const safeInsets = SafeAreaAdapter.getInsets();
        return Math.min(this.rootH / 2 - Math.max(96, safeInsets.top + 62), 636);
    }

    private applyViewportLayout(): void {
        this.applyResponsiveResolution();
        const vis = view.getVisibleSize();
        const w = Math.max(DESIGN_W, Math.ceil(vis.width));
        const h = Math.max(DESIGN_H, Math.ceil(vis.height));
        this.rootW = w;
        this.rootH = h;

        this.rootTransform.setContentSize(w, h);

        const resizeNode = (node?: Node) => {
            const ui = node?.getComponent(UITransform);
            if (ui) ui.setContentSize(w, h);
        };

        resizeNode(this.bgLayer);
        resizeNode(this.playRoot);
        resizeNode(this.homeRoot);
        resizeNode(this.modalRoot);
        resizeNode(this.pauseLayer);
        resizeNode(this.settingsLayer);
        resizeNode(this.privacyLayer);
        resizeNode(this.levelSelectLayer);

        if (this.bgDeskNode) {
            const scale = Math.max(w / BG_ART_W, h / BG_ART_H);
            const ui = this.bgDeskNode.getComponent(UITransform)!;
            ui.setContentSize(Math.ceil(BG_ART_W * scale), Math.ceil(BG_ART_H * scale));
        }

        const topY = this.getHudTopY();
        if (this.hudPillNode) {
            this.hudPillNode.setPosition(-44, topY, 0);
        }
        if (this.hudPauseBtn) {
            this.hudPauseBtn.setPosition(296, topY, 0);
        }
        if (this.homeTitleNode) {
            const titleY = Math.min(topY - 22, HOME_HERO_Y + 322);
            this.homeTitleNode.setPosition(0, titleY, 0);
        }
    }

    // ─── Art & Font Loading ───────────────────────────────────────────────

    private loadArtAssets(): void {
        resources.load('fonts/clay_round', TTFFont, (err, font) => {
            if (!this.isValid) return;
            if (!err && font) {
                this.clayFont = font;
                this.refreshAllLabelFonts();
            }
        });

        this.loadSpriteFrame('art/bg-desk', 0, (sf) => {
            this.art.bgDesk = sf;
            this.applyBackgroundArt();
        });

        this.loadSpriteFrame('art/board-plate', 0, (sf) => {
            this.art.boardPlate = sf;
            this.applyBoardPlateArt();
        });

        this.loadSpriteFrame('art/home-hero', 0, (sf) => {
            this.art.homeHero = sf;
            this.applyHomeHeroArt();
        });

        this.loadSpriteFrame('art/bouquet', 0, (sf) => {
            this.art.bouquet = sf;
        });

        const seenNames = new Set<string>();
        for (const hex of POT_COLORS) {
            const name = getPotColorName(hex);
            if (seenNames.has(name)) continue;
            seenNames.add(name);
            this.loadSpriteFrame(`art/pot-${name}`, 0, (sf) => {
                this.art.pots[name] = sf;
                this.drawBoardPots();
                this.refreshTrayVisuals();
                if (this.dragColor && this.dragPotNode.active) {
                    this.renderPotVisual(this.dragPotGfx, this.dragPotSprite, this.dragColor, 36, DRAG_POT_SPRITE_SIZE);
                }
            });
        }

        for (let i = 0; i < SHELF_COUNT; i++) {
            const idx = i;
            this.loadSpriteFrame(`art/shelf-${idx + 1}`, 0, (sf) => {
                this.art.shelves[idx] = sf;
                this.refreshShelfVisuals();
            });
        }
    }

    private loadSpriteFrame(path: string, sliceInset: number, onLoaded: (sf: SpriteFrame) => void): void {
        resources.load(`${path}/spriteFrame`, SpriteFrame, (err, sf) => {
            if (!this.isValid) return;
            if (!err && sf) {
                if (sliceInset > 0) {
                    sf.insetTop = sliceInset;
                    sf.insetBottom = sliceInset;
                    sf.insetLeft = sliceInset;
                    sf.insetRight = sliceInset;
                }
                onLoaded(sf);
                return;
            }
            resources.load(path, ImageAsset, (imgErr, imgAsset) => {
                if (!this.isValid) return;
                if (!imgErr && imgAsset) {
                    const created = SpriteFrame.createWithImage(imgAsset);
                    if (sliceInset > 0) {
                        created.insetTop = sliceInset;
                        created.insetBottom = sliceInset;
                        created.insetLeft = sliceInset;
                        created.insetRight = sliceInset;
                    }
                    onLoaded(created);
                }
            });
        });
    }

    private getPotSpriteFrame(hexColor: string): SpriteFrame | null {
        const name = getPotColorName(hexColor);
        return this.art.pots[name] ?? null;
    }

    private applyBackgroundArt(): void {
        if (!this.art.bgDesk || !this.bgDeskSprite) return;
        this.bgDeskSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.bgDeskSprite.spriteFrame = this.art.bgDesk;
        this.bgDeskNode.active = true;
        this.applyViewportLayout();
    }

    private applyBoardPlateArt(): void {
        if (!this.art.boardPlate || !this.boardPlateSprite) return;
        this.boardPlateSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.boardPlateSprite.spriteFrame = this.art.boardPlate;
        this.boardPlateNode.active = true;
        if (this.boardPlateFallbackNode) {
            this.boardPlateFallbackNode.active = false;
        }
    }

    private applyHomeHeroArt(): void {
        if (!this.art.homeHero || !this.homeHeroSprite) return;
        this.homeHeroSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.homeHeroSprite.spriteFrame = this.art.homeHero;
        this.homeHeroNode.active = true;
        if (this.homeEmblemNode) {
            this.homeEmblemNode.active = false;
        }
    }

    // ─── Level & State Management ─────────────────────────────────────────

    private startLevel(levelNum: number, initialBouquets = 0): void {
        GameData.event('level_start', {level: levelNum});
        const cfg = getLevelConfig(levelNum);
        this.level = cfg.level;
        this.lastLevel = cfg.level;
        this.highestLevel = Math.max(this.highestLevel, cfg.level);
        this.targetBouquets = cfg.targetBouquets;
        this.bouquets = Math.min(initialBouquets, Math.max(0, this.targetBouquets - 1));
        this.status = 'playing';
        this.comboCount = 0;
        this.lastMergeTime = 0;
        this.cancelActiveDrag();
        this.isReturningDrag = false;
        this.adPending = false;
        this.modalRoot.active = false;
        this.pauseLayer.active = false;

        this.grid.reset();
        this.refillTray();
        this.persistSave();
        this.refreshAllVisuals();
    }

    private cancelActiveDrag(): void {
        this.draggingSlot = -1;
        this.dragColor = null;
        this.hoverCell = null;
        this.lastHoverKey = '';
        if (this.dragPotNode) {
            this.dragPotNode.active = false;
        }
        if (this.hoverGfx) {
            this.drawHoverHighlight();
        }
    }

    private refillTray(): void {
        this.tray = [
            randomPotColor(this.level),
            randomPotColor(this.level),
            randomPotColor(this.level),
        ];
    }

    private persistSave(overrideBouquets?: number): void {
        this.shelfUnlocked = Math.max(this.shelfUnlocked, calcShelfUnlocked(this.petals));
        this.save = {
            highestLevel: this.highestLevel,
            lastLevel: this.lastLevel,
            levelBouquets: overrideBouquets !== undefined ? overrideBouquets : this.bouquets,
            petals: this.petals,
            shelfUnlocked: this.shelfUnlocked,
        };
        StorageKit.save(SAVE_SCHEMA, this.save);
    }

    private setScreen(mode: ScreenMode): void {
        this.screen = mode;
        this.playRoot.active = mode === 'play';
        this.homeRoot.active = mode === 'home';
        this.pauseLayer.active = false;
        this.settingsLayer.active = false;
        this.privacyLayer.active = false;
        this.levelSelectLayer.active = false;
        if (mode === 'home') {
            this.cancelActiveDrag();
            this.modalRoot.active = false;
            this.updateHomeUI();
        } else {
            this.refreshAllVisuals();
        }
    }

    private refreshAllVisuals(): void {
        this.updateHud();
        this.drawBoardGrid();
        this.drawBoardPots();
        this.drawHoverHighlight();
        this.refreshTrayVisuals();
        this.updateHomeUI();
    }

    private refreshAllLocalizedText(): void {
        this.refreshAllLabelFonts();
        this.updateHud();
        this.updateHomeUI();
        this.refreshPauseLabels();
        this.refreshSettingsLabels();
        this.refreshPrivacyLabels();
        if (this.levelSelectTitleLabel) {
            this.levelSelectTitleLabel.string = t('levelsTitle');
        }
        if (this.levelSelectLayer.active) {
            this.renderLevelSelectGrid();
        }
    }

    private updateHud(): void {
        this.hudLabel.string = t('hud', {
            level: this.level,
            bouquets: this.bouquets,
            target: this.targetBouquets,
            petals: this.petals,
        });
    }

    private updateHomeUI(): void {
        const hasProgress =
            this.highestLevel > 1 || this.lastLevel > 1 || this.bouquets > 0 || this.petals > 0;
        this.homeStartLabel.string = hasProgress ? t('continue', { level: this.lastLevel }) : t('start');
        const highestCfg = getLevelConfig(this.highestLevel);
        this.homeProgressLabel.string = t('homeProgress', {
            level: this.highestLevel,
            theme: t(highestCfg.themeKey),
        });
        if (this.homeMetaLabel) {
            this.homeMetaLabel.string = t('homeMeta', {
                petals: this.petals,
                unlocked: this.shelfUnlocked,
                total: SHELF_COUNT,
            });
        }
        this.refreshShelfVisuals();
    }

    private refreshShelfVisuals(): void {
        for (let i = 0; i < SHELF_COUNT; i++) {
            const sp = this.shelfSlotSprites[i];
            const lockedNode = this.shelfSlotLockedNodes[i];
            if (!sp || !lockedNode) continue;
            const unlocked = i < this.shelfUnlocked;
            const sf = this.art.shelves[i];
            if (sf) {
                sp.sizeMode = Sprite.SizeMode.CUSTOM;
                sp.spriteFrame = sf;
                sp.color = unlocked ? WHITE : SHELF_SILHOUETTE_COLOR;
                sp.node.active = true;
                lockedNode.active = false;
            } else {
                sp.node.active = false;
                lockedNode.active = true;
            }
        }
    }

    // ─── Gameplay Placement & Rules ───────────────────────────────────────

    private animateCellPlacementBounce(col: number, row: number): void {
        const idx = row * this.grid.cols + col;
        const sp = this.boardPotSprites[idx];
        if (!sp || !sp.node.active) return;
        sp.node.setScale(1.12, 0.9, 1);
        tween(sp.node)
            .to(0.085, { scale: new Vec3(0.95, 1.06, 1) }, { easing: 'quadOut' })
            .to(0.075, { scale: new Vec3(1.0, 1.0, 1) }, { easing: 'backOut' })
            .start();
    }

    private punchHudPill(): void {
        if (!this.hudPillNode) return;
        tween(this.hudPillNode)
            .to(0.08, { scale: new Vec3(1.06, 1.06, 1) }, { easing: 'quadOut' })
            .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .start();
    }

    private playWinCelebrationWave(): void {
        const activeSprites = this.boardPotSprites
            .filter((sp) => sp && sp.node.active)
            .sort((a, b) => a.node.position.x - b.node.position.x);
        activeSprites.forEach((sp, i) => {
            tween(sp.node)
                .delay(i * 0.03)
                .to(0.09, { scale: new Vec3(1.14, 0.9, 1) }, { easing: 'quadOut' })
                .to(0.11, { scale: new Vec3(0.96, 1.06, 1) }, { easing: 'quadInOut' })
                .to(0.09, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                .start();
        });
    }

    private tryPlaceFromTray(slotIndex: number, col: number, row: number): boolean {
        if (!this.isBoardInteractive()) return false;
        if (slotIndex < 0 || slotIndex >= this.tray.length) return false;
        const color = this.tray[slotIndex];
        if (!color) return false;

        const res = this.grid.placePot(col, row, color);
        if (!res.placed) return false;

        this.tray[slotIndex] = null;
        AudioKit.ensureBgmStarted();
        AudioKit.playSynthSfx('place');
        HapticsKit.impact('light');

        if (res.merged && res.mergedCells.length >= 3) {
            const now = Date.now();
            this.comboCount = now - this.lastMergeTime <= COMBO_WINDOW_MS ? this.comboCount + 1 : 1;
            this.lastMergeTime = now;

            this.bouquets += 1;
            AudioKit.playSynthSfx('merge');
            if (this.comboCount >= 2) {
                AudioKit.playSynthSfx('combo', Math.min(0.85, 0.45 + this.comboCount * 0.08));
            }
            HapticsKit.impact('medium');
            this.spawnBouquetFx(res.mergedCells, color, this.comboCount);
            this.punchHudPill();
        }

        if (this.tray.every((c) => c === null)) {
            this.refillTray();
        }

        this.persistSave();
        this.refreshAllVisuals();
        if (!res.merged) {
            this.animateCellPlacementBounce(col, row);
        }

        if (this.bouquets >= this.targetBouquets) {
            this.status = 'won';
            this.cancelActiveDrag();
            AudioKit.playSynthSfx('win');
            HapticsKit.impact('success');
            this.playWinCelebrationWave();

            const prevShelfUnlocked = this.shelfUnlocked;
            const earnedPetals = this.bouquets * 3;
            this.petals += earnedPetals;
            this.shelfUnlocked = Math.max(this.shelfUnlocked, calcShelfUnlocked(this.petals));
            const nextLevel = Math.min(TOTAL_LEVELS, this.level + 1);
            this.highestLevel = Math.max(this.highestLevel, nextLevel);
            this.lastLevel = nextLevel;
            this.persistSave(0);
            this.updateHud();
            this.updateHomeUI();
            if (this.shelfUnlocked > prevShelfUnlocked) {
                Toast.show(t('shelfUnlockedToast'), 2.0);
            }
            this.showWinModal(earnedPetals);
            return true;
        }

        if (this.grid.isDeadlocked(this.tray)) {
            this.status = 'failed';
            this.cancelActiveDrag();
            AudioKit.playSynthSfx('reject');
            HapticsKit.impact('warning');
            this.showFailModal();
        }

        return true;
    }

    // ─── Touch / Drag Handling (Lift Offset + Magnetic Pull) ──────────────

    private bindDragEvents(): void {
        this.node.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    }

    private isOverlayOpen(): boolean {
        return (
            (this.modalRoot && this.modalRoot.active) ||
            (this.pauseLayer && this.pauseLayer.active) ||
            (this.settingsLayer && this.settingsLayer.active) ||
            (this.privacyLayer && this.privacyLayer.active) ||
            (this.levelSelectLayer && this.levelSelectLayer.active)
        );
    }

    private isBoardInteractive(): boolean {
        return this.screen === 'play' && this.status === 'playing' && !this.isOverlayOpen();
    }

    private getLocalTouchPos(event: EventTouch): { x: number; y: number } {
        const uiLoc = event.getUILocation();
        const local = this.rootTransform.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
        return { x: local.x, y: local.y };
    }

    private positionDraggedPot(rawX: number, rawY: number): void {
        const liftedY = rawY + DRAG_LIFT_OFFSET_Y;
        const hit = this.grid.hitTest(rawX, liftedY);
        if (hit) {
            const cell = this.grid.getCell(hit.col, hit.row);
            if (cell && cell.state === 'empty') {
                const center = this.grid.cellCenter(hit.col, hit.row);
                const dist = Math.hypot(rawX - center.x, liftedY - center.y);
                const maxR = HEX_WIDTH * 0.72;
                const closeness = Math.max(0, Math.min(1, 1 - dist / maxR));
                const pull = 0.28 + 0.36 * closeness;
                this.dragPotNode.setPosition(
                    rawX + (center.x - rawX) * pull,
                    liftedY + (center.y - liftedY) * pull,
                    0,
                );
                this.setHoverCell(hit);
                return;
            }
        }
        this.dragPotNode.setPosition(rawX, liftedY, 0);
        this.setHoverCell(null);
    }

    private setHoverCell(hit: CellCoord | null): void {
        const nextKey = hit ? `${hit.col},${hit.row}` : '';
        if (nextKey === this.lastHoverKey) return;
        this.lastHoverKey = nextKey;
        this.hoverCell = hit;
        this.drawHoverHighlight();
        if (hit) {
            AudioKit.playSynthSfx('hover', 0.48);
            HapticsKit.impact('light');
        }
    }

    private onTouchStart(event: EventTouch): void {
        if (!this.isBoardInteractive() || this.isReturningDrag) return;
        const pos = this.getLocalTouchPos(event);

        let bestSlot = -1;
        let bestDistSq = TRAY_HIT_RADIUS * TRAY_HIT_RADIUS;
        for (let i = 0; i < TRAY_SLOT_XS.length; i++) {
            const color = this.tray[i];
            if (!color) continue;
            const dx = pos.x - TRAY_SLOT_XS[i];
            const dy = pos.y - TRAY_Y;
            const distSq = dx * dx + dy * dy;
            if (distSq <= bestDistSq) {
                bestDistSq = distSq;
                bestSlot = i;
            }
        }

        if (bestSlot < 0) return;
        const color = this.tray[bestSlot]!;
        AudioKit.ensureBgmStarted();
        AudioKit.playSynthSfx('pickup');
        HapticsKit.impact('light');

        this.draggingSlot = bestSlot;
        this.dragColor = color;
        this.lastHoverKey = '';
        this.traySlotPotNodes[bestSlot].active = false;
        this.renderPotVisual(this.dragPotGfx, this.dragPotSprite, color, 36, DRAG_POT_SPRITE_SIZE);
        this.dragPotNode.active = true;
        this.dragPotNode.setScale(1.0, 1.0, 1);
        tween(this.dragPotNode).to(0.08, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'quadOut' }).start();
        this.positionDraggedPot(pos.x, pos.y);
    }

    private onTouchMove(event: EventTouch): void {
        if (!this.isBoardInteractive()) {
            if (this.draggingSlot >= 0) {
                this.cancelActiveDrag();
                this.refreshTrayVisuals();
            }
            return;
        }
        if (this.draggingSlot < 0 || !this.dragColor) return;
        const pos = this.getLocalTouchPos(event);
        this.positionDraggedPot(pos.x, pos.y);
    }

    private onTouchEnd(event: EventTouch): void {
        if (!this.isBoardInteractive()) {
            if (this.draggingSlot >= 0) {
                this.cancelActiveDrag();
                this.refreshTrayVisuals();
            }
            return;
        }
        if (this.draggingSlot < 0 || !this.dragColor) return;
        const pos = this.getLocalTouchPos(event);
        const slot = this.draggingSlot;
        const hit = this.hoverCell || this.grid.hitTest(pos.x, pos.y + DRAG_LIFT_OFFSET_Y);

        this.draggingSlot = -1;
        this.dragColor = null;
        this.hoverCell = null;
        this.lastHoverKey = '';
        this.drawHoverHighlight();

        if (hit) {
            const cell = this.grid.getCell(hit.col, hit.row);
            if (cell && cell.state === 'empty') {
                this.dragPotNode.active = false;
                this.tryPlaceFromTray(slot, hit.col, hit.row);
                return;
            }
        }

        AudioKit.playSynthSfx('reject', 0.6);
        HapticsKit.impact('warning');
        this.returnDragToTray(slot);
    }

    private onTouchCancel(): void {
        if (this.draggingSlot < 0) return;
        const slot = this.draggingSlot;
        this.draggingSlot = -1;
        this.dragColor = null;
        this.hoverCell = null;
        this.lastHoverKey = '';
        this.drawHoverHighlight();
        if (!this.isBoardInteractive()) {
            this.dragPotNode.active = false;
            this.refreshTrayVisuals();
            return;
        }
        this.returnDragToTray(slot);
    }

    private returnDragToTray(slotIndex: number): void {
        this.isReturningDrag = true;
        const targetPos = new Vec3(TRAY_SLOT_XS[slotIndex], TRAY_Y, 0);
        tween(this.dragPotNode)
            .to(0.16, { position: targetPos, scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => {
                this.dragPotNode.active = false;
                this.isReturningDrag = false;
                this.refreshTrayVisuals();
            })
            .start();
    }

    // ─── Modals & Overlays ────────────────────────────────────────────────

    private popInCard(card: Node): void {
        card.setScale(0.92, 0.92, 1);
        tween(card).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    }

    private showWinModal(earnedPetals = 0): void {
        this.cancelActiveDrag();
        this.modalRoot.active = true;
        this.modalTitleLabel.string = t('winResult', { level: this.level });
        this.modalSubLabel.string = t('winSub', {
            bouquets: this.bouquets,
            target: this.targetBouquets,
            petals: earnedPetals || this.bouquets * 3,
        });
        this.modalSubLabel.node.active = true;
        this.modalWinLabel.string = t('nextLevel');
        this.modalWinBtn.active = true;
        this.modalFailAdBtn.active = false;
        this.modalFailRestartBtn.active = false;
        this.popInCard(this.modalCardNode);
    }

    private showFailModal(): void {
        this.cancelActiveDrag();
        this.modalRoot.active = true;
        this.modalTitleLabel.string = t('failResult', {
            bouquets: this.bouquets,
            target: this.targetBouquets,
        });
        this.modalSubLabel.node.active = false;
        this.modalWinBtn.active = false;
        this.modalFailAdLabel.string = t('watchAdClear');
        this.modalFailRestartLabel.string = t('restart');
        this.modalFailAdBtn.active = true;
        this.modalFailRestartBtn.active = true;
        this.popInCard(this.modalCardNode);
    }

    private onWinNextClick(): void {
        if (this.status !== 'won' || this.adPending) return;
        const nextLevel = Math.min(TOTAL_LEVELS, this.level + 1);
        this.startLevel(nextLevel, 0);
    }

    private async onFailAdClick(): Promise<void> {
        if (this.status !== 'failed' || this.adPending) return;
        this.adPending = true;
        this.modalFailAdLabel.string = t('adLoading');
        const rewarded = await AdService.showRewarded('clear_cells');
        this.adPending = false;
        if (rewarded && this.status === 'failed') {
            this.grid.clearRandomOccupied(3);
            this.status = 'playing';
            this.modalRoot.active = false;
            AudioKit.playSynthSfx('merge');
            HapticsKit.impact('success');
            this.refreshAllVisuals();
        } else if (this.status === 'failed') {
            this.modalFailAdLabel.string = t('watchAdClear');
            Toast.show(t('adLoading'));
        }
    }

    private onModalSecondaryClick(): void {
        if (this.adPending) return;
        this.startLevel(this.level, 0);
    }

    private openPauseOverlay(): void {
        if (this.screen !== 'play' || this.modalRoot.active) return;
        this.cancelActiveDrag();
        this.refreshPauseLabels();
        this.pauseLayer.active = true;
        this.popInCard(this.pauseCardNode);
    }

    private refreshSoundIcons(): void {
        const iconPath = AudioKit.isMuted ? 'textures/ui/icon_sound_off' : 'textures/ui/icon_sound_on';
        this.loadSpriteFrame(iconPath, 0, (sf) => {
            if (this.pauseSoundIconSprite?.isValid) {
                this.pauseSoundIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
                this.pauseSoundIconSprite.spriteFrame = sf;
            }
            if (this.settingsSoundIconSprite?.isValid) {
                this.settingsSoundIconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
                this.settingsSoundIconSprite.spriteFrame = sf;
            }
        });
    }

    private refreshPauseLabels(): void {
        if (!this.pauseTitleLabel) return;
        this.pauseTitleLabel.string = t('pauseTitle');
        this.pauseResumeLabel.string = t('resume');
        this.pauseRestartLabel.string = t('restart');
        this.refreshSoundIcons();
    }

    private openSettingsOverlay(): void {
        this.privacyLayer.active = false;
        this.refreshSettingsLabels();
        this.settingsLayer.active = true;
        this.popInCard(this.settingsCardNode);
    }

    private refreshSettingsLabels(): void {
        if (!this.settingsTitleLabel) return;
        this.settingsTitleLabel.string = t('settingsTitle');
        this.settingsSoundLabel.string = AudioKit.isMuted ? t('soundOff') : t('soundOn');
        this.settingsHapticsLabel.string = HapticsKit.enabled ? t('hapticsOn') : t('hapticsOff');
        this.settingsLangLabel.string = t('langName');
        this.settingsPrivacyLabel.string = t('privacyTitle');
        this.refreshSoundIcons();
    }

    private openPrivacyOverlay(): void {
        this.refreshPrivacyLabels();
        this.privacyLayer.active = true;
        this.popInCard(this.privacyCardNode);
    }

    private refreshPrivacyLabels(): void {
        if (!this.privacyTitleLabel) return;
        this.privacyTitleLabel.string = t('privacyTitle');
        this.privacyBodyLabel.string = t('privacyBody');
        this.privacyGotItLabel.string = t(GameData.available ? 'dataOptions' : 'gotIt');
    }

    private openLevelSelect(): void {
        this.levelSelectPage = Math.floor((this.lastLevel - 1) / 15);
        this.levelSelectTitleLabel.string = t('levelsTitle');
        this.renderLevelSelectGrid();
        this.levelSelectLayer.active = true;
        this.popInCard(this.levelSelectCardNode);
    }

    private renderLevelSelectGrid(): void {
        this.levelGridContainer.removeAllChildren();
        const perPage = 15;
        const totalPages = Math.ceil(TOTAL_LEVELS / perPage);
        this.levelSelectPage = Math.max(0, Math.min(totalPages - 1, this.levelSelectPage));
        this.levelPageLabel.string = t('pageInfo', { page: this.levelSelectPage + 1, total: totalPages });

        const startLv = this.levelSelectPage * perPage + 1;
        const endLv = Math.min(TOTAL_LEVELS, startLv + perPage - 1);
        const cols = 3;
        const cellW = 166;
        const cellH = 92;

        for (let lv = startLv; lv <= endLv; lv++) {
            const localIdx = lv - startLv;
            const c = localIdx % cols;
            const r = Math.floor(localIdx / cols);
            const bx = (c - 1) * cellW;
            const by = 180 - r * cellH;

            const isLocked = lv > this.highestLevel;
            const isCur = lv === this.lastLevel;
            const isCleared = lv < this.highestLevel;
            const bgPath = isLocked
                ? 'textures/ui/btn_cream'
                : isCur
                  ? 'textures/ui/btn_coral'
                  : isCleared
                    ? 'textures/ui/btn_mint'
                    : 'textures/ui/btn_cream';

            const btn = this.createClayButton(
                this.levelGridContainer,
                `LvBtn_${lv}`,
                bx,
                by,
                148,
                76,
                bgPath,
                `${lv}`,
                isLocked ? 'textures/ui/icon_lock' : '',
                () => {
                    if (isLocked) {
                        AudioKit.playSynthSfx('reject');
                        HapticsKit.impact('warning');
                        tween(btn)
                            .to(0.04, { position: new Vec3(bx - 6, by, 0) })
                            .to(0.05, { position: new Vec3(bx + 6, by, 0) })
                            .to(0.04, { position: new Vec3(bx, by, 0) })
                            .start();
                        Toast.show(t('levelLocked'));
                        return;
                    }
                    this.levelSelectLayer.active = false;
                    AudioKit.ensureBgmStarted();
                    this.startLevel(lv, 0);
                    this.setScreen('play');
                },
                true,
            );
            if (isLocked) {
                const op = btn.addComponent(UIOpacity);
                op.opacity = 165;
            }
        }
    }

    // ─── UI Construction ──────────────────────────────────────────────────

    private buildBackgroundLayer(): void {
        this.bgLayer = this.createUINode('BgLayer', 3000, 3000);
        this.addSolidBg(this.bgLayer, BG_COLOR);
        this.node.addChild(this.bgLayer);

        this.bgDeskNode = this.createUINode('BgDeskSprite', BG_ART_W, BG_ART_H);
        this.bgDeskSprite = this.bgDeskNode.addComponent(Sprite);
        this.bgDeskSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.bgDeskNode.active = false;
        this.bgLayer.addChild(this.bgDeskNode);
    }

    private buildPlayLayer(): void {
        this.playRoot = this.createUINode('PlayRoot', DESIGN_W, DESIGN_H);
        this.node.addChild(this.playRoot);

        const topY = this.getHudTopY();

        // Compact clay pill for Level / Bouquets / Petals
        this.hudPillNode = this.createUINode('HudPill', 516, 68);
        this.hudPillNode.setPosition(-44, topY, 0);
        this.addRoundedCardBg(this.hudPillNode, HUD_PILL_BG);
        const hudNode = this.createLabelNode('HudLabel', '', 25, 34, INK_DARK, true, 492);
        this.hudLabel = hudNode.getComponent(Label)!;
        this.hudPillNode.addChild(hudNode);
        this.playRoot.addChild(this.hudPillNode);

        // Sculpted 3D polymer clay circular Pause button (matching ClayPack!)
        this.hudPauseBtn = this.createClayIconButton(
            this.playRoot,
            'PauseBtn',
            296,
            topY,
            HUD_BTN_SIZE,
            'textures/ui/icon_pause',
            () => {
                if (this.modalRoot.active) return;
                this.openPauseOverlay();
            },
        );

        // Clay board plate
        this.boardPlateFallbackNode = this.createUINode('BoardPlateFallback', BOARD_PLATE_W, BOARD_PLATE_H);
        this.boardPlateFallbackNode.setPosition(0, BOARD_CENTER_Y, 0);
        const plateShadow = this.createUINode('PlateShadow', BOARD_PLATE_W, BOARD_PLATE_H);
        plateShadow.setPosition(4, -8, 0);
        this.addRoundedCardBg(plateShadow, PLATE_FALLBACK_SHADOW);
        this.boardPlateFallbackNode.addChild(plateShadow);
        const plateBody = this.createUINode('PlateBody', BOARD_PLATE_W, BOARD_PLATE_H);
        this.addRoundedCardBg(plateBody, PLATE_FALLBACK_FILL);
        this.boardPlateFallbackNode.addChild(plateBody);
        this.playRoot.addChild(this.boardPlateFallbackNode);

        this.boardPlateNode = this.createUINode('BoardPlate', BOARD_PLATE_W, BOARD_PLATE_H);
        this.boardPlateNode.setPosition(0, BOARD_CENTER_Y, 0);
        this.boardPlateSprite = this.boardPlateNode.addComponent(Sprite);
        this.boardPlateSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.boardPlateNode.active = false;
        this.playRoot.addChild(this.boardPlateNode);

        // Hex board graphics layers
        const boardBgNode = this.createUINode('BoardBg', DESIGN_W, DESIGN_H);
        this.boardBgGfx = boardBgNode.addComponent(Graphics);
        this.playRoot.addChild(boardBgNode);
        this.drawBoardGrid();

        const hoverNode = this.createUINode('HoverLayer', DESIGN_W, DESIGN_H);
        this.hoverGfx = hoverNode.addComponent(Graphics);
        this.playRoot.addChild(hoverNode);

        const boardPotNode = this.createUINode('BoardPots', DESIGN_W, DESIGN_H);
        this.boardPotGfx = boardPotNode.addComponent(Graphics);
        this.playRoot.addChild(boardPotNode);

        // Board pot sprites layer
        this.boardPotSpriteLayer = this.createUINode('BoardPotSprites', DESIGN_W, DESIGN_H);
        this.playRoot.addChild(this.boardPotSpriteLayer);
        this.boardPotSprites = [];
        for (const cell of this.grid.getAllCells()) {
            const { x, y } = this.grid.cellCenter(cell.col, cell.row);
            const potSpriteNode = this.createUINode(
                `CellPot_${cell.col}_${cell.row}`,
                BOARD_POT_SPRITE_SIZE,
                BOARD_POT_SPRITE_SIZE,
            );
            potSpriteNode.setPosition(x, y, 0);
            const sp = potSpriteNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            potSpriteNode.active = false;
            this.boardPotSpriteLayer.addChild(potSpriteNode);
            this.boardPotSprites.push(sp);
        }

        // GPU-safe clay tray bar with soft drop shadow
        const trayShadowNode = this.createUINode('TrayShadow', 548, 144);
        trayShadowNode.setPosition(0, TRAY_Y - 6, 0);
        this.addRoundedCardBg(trayShadowNode, TRAY_SHADOW);
        this.playRoot.addChild(trayShadowNode);

        const trayBgNode = this.createUINode('TrayBg', 544, 140);
        trayBgNode.setPosition(0, TRAY_Y, 0);
        this.addRoundedCardBg(trayBgNode, TRAY_FILL);
        this.playRoot.addChild(trayBgNode);

        // Tray pot nodes
        this.traySlotPotNodes = [];
        this.traySlotPotGfxs = [];
        this.traySlotPotSprites = [];
        for (let i = 0; i < 3; i++) {
            const potNode = this.createUINode(`TrayPot_${i}`, 96, 96);
            potNode.setPosition(TRAY_SLOT_XS[i], TRAY_Y, 0);

            const gfxNode = this.createUINode(`TrayPotGfx_${i}`, 96, 96);
            const gfx = gfxNode.addComponent(Graphics);
            potNode.addChild(gfxNode);

            const spNode = this.createUINode(`TrayPotSp_${i}`, TRAY_POT_SPRITE_SIZE, TRAY_POT_SPRITE_SIZE);
            const sp = spNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            spNode.active = false;
            potNode.addChild(spNode);

            this.playRoot.addChild(potNode);
            this.traySlotPotNodes.push(potNode);
            this.traySlotPotGfxs.push(gfx);
            this.traySlotPotSprites.push(sp);
        }

        // FX layer
        this.fxLayer = this.createUINode('FxLayer', DESIGN_W, DESIGN_H);
        this.playRoot.addChild(this.fxLayer);

        // Dragged pot with soft drop shadow
        this.dragPotNode = this.createUINode('DragPot', 108, 108);
        this.dragShadowNode = this.createUINode('DragShadow', 78, 78);
        this.dragShadowNode.setPosition(6, -16, 0);
        this.addRoundedCardBg(this.dragShadowNode, new Color(60, 44, 30, 58));
        this.dragPotNode.addChild(this.dragShadowNode);

        const dragGfxNode = this.createUINode('DragPotGfx', 104, 104);
        this.dragPotGfx = dragGfxNode.addComponent(Graphics);
        this.dragPotNode.addChild(dragGfxNode);

        const dragSpNode = this.createUINode('DragPotSp', DRAG_POT_SPRITE_SIZE, DRAG_POT_SPRITE_SIZE);
        this.dragPotSprite = dragSpNode.addComponent(Sprite);
        this.dragPotSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        dragSpNode.active = false;
        this.dragPotNode.addChild(dragSpNode);

        this.dragPotNode.active = false;
        this.playRoot.addChild(this.dragPotNode);
    }

    private buildHomeLayer(): void {
        this.homeRoot = this.createUINode('HomeRoot', DESIGN_W, DESIGN_H);

        // Warm clay rounded brand title ABOVE the framed hero card
        this.homeTitleNode = this.createLabelNode('HomeTitle', t('title'), 72, 88, INK_DARK, true, 620, true);
        this.homeTitleNode.setPosition(0, HOME_HERO_Y + 322, 0);
        this.addWarmLabelShadow(this.homeTitleNode, new Color(165, 136, 108, 120), -3);
        this.homeRoot.addChild(this.homeTitleNode);

        // Soft gallery mat + shadow behind hero artwork
        const heroShadow = this.createUINode('HeroShadow', HOME_HERO_SIZE + 36, HOME_HERO_SIZE + 36);
        heroShadow.setPosition(0, HOME_HERO_Y - 12, 0);
        this.addRoundedCardBg(heroShadow, HERO_SHADOW_BG);
        this.homeRoot.addChild(heroShadow);

        const heroMat = this.createUINode('HeroMat', HOME_HERO_SIZE + 28, HOME_HERO_SIZE + 28);
        heroMat.setPosition(0, HOME_HERO_Y, 0);
        this.addRoundedCardBg(heroMat, HERO_MAT_BG);
        this.homeRoot.addChild(heroMat);

        this.homeHeroNode = this.createUINode('HomeHero', HOME_HERO_SIZE, HOME_HERO_SIZE);
        this.homeHeroNode.setPosition(0, HOME_HERO_Y, 0);
        this.homeHeroSprite = this.homeHeroNode.addComponent(Sprite);
        this.homeHeroSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.homeHeroNode.active = false;
        this.homeRoot.addChild(this.homeHeroNode);

        this.homeEmblemNode = this.createUINode('HomeEmblemFallback', 220, 220);
        this.homeEmblemNode.setPosition(0, HOME_HERO_Y, 0);
        const emblemGfx = this.homeEmblemNode.addComponent(Graphics);
        this.drawBlossomEmblem(emblemGfx, 0, 0, 56);
        this.homeRoot.addChild(this.homeEmblemNode);

        // 6 greenhouse shelf ornament slots in one row below hero
        const shelfRowNode = this.createUINode('HomeShelfRow', DESIGN_W, SHELF_SLOT_SIZE);
        shelfRowNode.setPosition(0, SHELF_ROW_Y, 0);
        this.homeRoot.addChild(shelfRowNode);

        this.shelfSlotSprites = [];
        this.shelfSlotLockedNodes = [];
        for (let i = 0; i < SHELF_COUNT; i++) {
            const sx = (i - (SHELF_COUNT - 1) / 2) * SHELF_SLOT_SPACING;
            const slotNode = this.createUINode(`ShelfSlot_${i + 1}`, SHELF_SLOT_SIZE, SHELF_SLOT_SIZE);
            slotNode.setPosition(sx, 0, 0);

            const lockedNode = this.createUINode(`ShelfLocked_${i + 1}`, 72, 72);
            this.addRoundedCardBg(lockedNode, SHELF_LOCKED_FILL);
            slotNode.addChild(lockedNode);

            const spNode = this.createUINode(`ShelfSprite_${i + 1}`, SHELF_SPRITE_SIZE, SHELF_SPRITE_SIZE);
            const sp = spNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            spNode.active = false;
            slotNode.addChild(spNode);

            shelfRowNode.addChild(slotNode);
            this.shelfSlotLockedNodes.push(lockedNode);
            this.shelfSlotSprites.push(sp);
        }

        // Sculpted 3D Mint Polymer Clay CTA Button (matching ClayPack!)
        const startBtn = this.createClayButton(
            this.homeRoot,
            'HomeStartBtn',
            0,
            -262,
            372,
            106,
            'textures/ui/btn_mint',
            t('start'),
            'textures/ui/icon_play',
            () => {
                AudioKit.ensureBgmStarted();
                if (this.status !== 'playing') {
                    this.startLevel(this.lastLevel, 0);
                }
                this.setScreen('play');
            },
        );
        this.homeStartLabel = startBtn.getComponentInChildren(Label)!;

        // Clean circular clay icon row: Levels Grid + Settings (matching ClayPack!)
        this.createClayIconButton(this.homeRoot, 'HomeLevelsBtn', -74, -384, 92, 'textures/ui/icon_grid', () => {
            AudioKit.ensureBgmStarted();
            this.openLevelSelect();
        });
        this.createClayIconButton(this.homeRoot, 'HomeSettingsBtn', 74, -384, 92, 'textures/ui/icon_settings', () => {
            AudioKit.ensureBgmStarted();
            this.openSettingsOverlay();
        });

        // Level progress & greenhouse meta
        const progressNode = this.createLabelNode('HomeProgress', '', 25, 34, INK_MUTED, false, 600);
        progressNode.setPosition(0, -464, 0);
        this.homeProgressLabel = progressNode.getComponent(Label)!;
        this.homeRoot.addChild(progressNode);

        const metaNode = this.createLabelNode('HomeMeta', '', 23, 32, INK_MUTED, false, 600);
        metaNode.setPosition(0, -502, 0);
        this.homeMetaLabel = metaNode.getComponent(Label)!;
        this.homeRoot.addChild(metaNode);

        this.homeRoot.active = false;
        this.node.addChild(this.homeRoot);
    }

    private createOverlayBackdrop(parent: Node, name: string): Node {
        const dim = this.createUINode(name, 3000, 3000);
        dim.addComponent(BlockInputEvents);
        this.addSolidBg(dim, BACKDROP_COLOR);
        const swallow = (e: EventTouch) => {
            e.propagationStopped = true;
        };
        dim.on(Node.EventType.TOUCH_START, swallow);
        dim.on(Node.EventType.TOUCH_MOVE, swallow);
        dim.on(Node.EventType.TOUCH_END, swallow);
        dim.on(Node.EventType.TOUCH_CANCEL, swallow);
        parent.addChild(dim);
        return dim;
    }

    private buildModalLayer(): void {
        this.modalRoot = this.createUINode('ModalRoot', DESIGN_W, DESIGN_H);
        this.createOverlayBackdrop(this.modalRoot, 'ModalBackdrop');

        this.modalCardNode = this.createUINode('ModalCard', MODAL_CARD_W, MODAL_CARD_H);
        this.addRoundedCardBg(this.modalCardNode, CARD_BG);
        this.modalRoot.addChild(this.modalCardNode);

        const titleNode = this.createLabelNode('ModalTitle', '', 38, 50, INK_DARK, true, 520);
        titleNode.setPosition(0, 82, 0);
        this.modalTitleLabel = titleNode.getComponent(Label)!;
        this.modalCardNode.addChild(titleNode);

        const subNode = this.createLabelNode('ModalSub', '', 25, 34, INK_MUTED, false, 520);
        subNode.setPosition(0, 22, 0);
        this.modalSubLabel = subNode.getComponent(Label)!;
        this.modalCardNode.addChild(subNode);

        // Win CTA: sculpted mint clay button + play icon
        this.modalWinBtn = this.createClayButton(
            this.modalCardNode,
            'ModalWinBtn',
            0,
            -80,
            306,
            92,
            'textures/ui/btn_mint',
            t('nextLevel'),
            'textures/ui/icon_play',
            () => this.onWinNextClick(),
        );
        this.modalWinLabel = this.modalWinBtn.getComponentInChildren(Label)!;

        // Fail CTAs: sculpted coral rewarded-ad button + cream restart button
        this.modalFailAdBtn = this.createClayButton(
            this.modalCardNode,
            'ModalFailAdBtn',
            -98,
            -80,
            316,
            88,
            'textures/ui/btn_coral',
            t('watchAdClear'),
            'textures/ui/icon_video',
            () => {
                void this.onFailAdClick();
            },
        );
        this.modalFailAdLabel = this.modalFailAdBtn.getComponentInChildren(Label)!;

        this.modalFailRestartBtn = this.createClayButton(
            this.modalCardNode,
            'ModalFailRestartBtn',
            168,
            -80,
            174,
            88,
            'textures/ui/btn_cream',
            t('restart'),
            '',
            () => this.onModalSecondaryClick(),
        );
        this.modalFailRestartLabel = this.modalFailRestartBtn.getComponentInChildren(Label)!;

        this.modalRoot.active = false;
        this.node.addChild(this.modalRoot);
    }

    private buildPauseOverlay(): void {
        this.pauseLayer = this.createUINode('PauseLayer', DESIGN_W, DESIGN_H);
        this.createOverlayBackdrop(this.pauseLayer, 'PauseDim');

        this.pauseCardNode = this.createUINode('PauseCard', 500, 470);
        this.addRoundedCardBg(this.pauseCardNode, CARD_BG);
        this.pauseLayer.addChild(this.pauseCardNode);

        const titleNode = this.createLabelNode('PauseTitle', t('pauseTitle'), 42, 54, INK_DARK, true, 420);
        titleNode.setPosition(0, 156, 0);
        this.pauseTitleLabel = titleNode.getComponent(Label)!;
        this.pauseCardNode.addChild(titleNode);

        const resumeBtn = this.createClayButton(
            this.pauseCardNode,
            'PauseResumeBtn',
            0,
            52,
            296,
            96,
            'textures/ui/btn_mint',
            t('resume'),
            'textures/ui/icon_play',
            () => {
                this.pauseLayer.active = false;
            },
        );
        this.pauseResumeLabel = resumeBtn.getComponentInChildren(Label)!;

        const restartBtn = this.createClayButton(
            this.pauseCardNode,
            'PauseRestartBtn',
            0,
            -56,
            296,
            92,
            'textures/ui/btn_coral',
            t('restart'),
            'textures/ui/icon_reset',
            () => {
                this.pauseLayer.active = false;
                this.startLevel(this.level, 0);
            },
        );
        this.pauseRestartLabel = restartBtn.getComponentInChildren(Label)!;

        const soundBtn = this.createClayIconButton(
            this.pauseCardNode,
            'PauseSoundBtn',
            -68,
            -164,
            84,
            'textures/ui/icon_sound_on',
            () => {
                AudioKit.toggleAll();
                this.refreshPauseLabels();
                this.refreshSettingsLabels();
            },
        );
        this.pauseSoundIconSprite = soundBtn.getChildByName('Icon')!.getComponent(Sprite)!;

        this.createClayIconButton(
            this.pauseCardNode,
            'PauseHomeBtn',
            68,
            -164,
            84,
            'textures/ui/icon_home',
            () => {
                this.setScreen('home');
            },
        );

        this.pauseLayer.active = false;
        this.node.addChild(this.pauseLayer);
    }

    private buildSettingsOverlay(): void {
        this.settingsLayer = this.createUINode('SettingsLayer', DESIGN_W, DESIGN_H);
        this.createOverlayBackdrop(this.settingsLayer, 'SettingsDim');

        this.settingsCardNode = this.createUINode('SettingsCard', 530, 580);
        this.addRoundedCardBg(this.settingsCardNode, CARD_BG);
        this.settingsLayer.addChild(this.settingsCardNode);

        const titleNode = this.createLabelNode('SettingsTitle', t('settingsTitle'), 40, 52, INK_DARK, true, 360);
        titleNode.setPosition(0, 218, 0);
        this.settingsTitleLabel = titleNode.getComponent(Label)!;
        this.settingsCardNode.addChild(titleNode);

        this.createClayIconButton(
            this.settingsCardNode,
            'SettingsCloseBtn',
            204,
            218,
            66,
            'textures/ui/icon_close',
            () => {
                this.settingsLayer.active = false;
            },
        );

        const soundBtn = this.createClayButton(
            this.settingsCardNode,
            'SetSoundBtn',
            0,
            106,
            372,
            88,
            'textures/ui/btn_cream',
            t('soundOn'),
            'textures/ui/icon_sound_on',
            () => {
                AudioKit.toggleAll();
                this.refreshSettingsLabels();
                this.refreshPauseLabels();
            },
        );
        this.settingsSoundLabel = soundBtn.getComponentInChildren(Label)!;
        this.settingsSoundIconSprite = soundBtn.getChildByName('Icon')!.getComponent(Sprite)!;

        const hapticsBtn = this.createClayButton(
            this.settingsCardNode,
            'SetHapticsBtn',
            0,
            4,
            372,
            88,
            'textures/ui/btn_cream',
            t('hapticsOn'),
            '',
            () => {
                const on = HapticsKit.toggle();
                if (on) HapticsKit.impact('light');
                this.refreshSettingsLabels();
            },
        );
        this.settingsHapticsLabel = hapticsBtn.getComponentInChildren(Label)!;

        const langBtn = this.createClayButton(
            this.settingsCardNode,
            'SetLangBtn',
            0,
            -98,
            372,
            88,
            'textures/ui/btn_cream',
            t('langName'),
            '',
            () => {
                cycleLocale();
                this.refreshAllLocalizedText();
            },
        );
        this.settingsLangLabel = langBtn.getComponentInChildren(Label)!;

        const privBtn = this.createClayButton(
            this.settingsCardNode,
            'SetPrivacyBtn',
            0,
            -200,
            372,
            88,
            'textures/ui/btn_cream',
            t('privacyTitle'),
            'textures/ui/icon_privacy',
            () => {
                this.openPrivacyOverlay();
            },
        );
        this.settingsPrivacyLabel = privBtn.getComponentInChildren(Label)!;

        this.settingsLayer.active = false;
        this.node.addChild(this.settingsLayer);
    }

    private buildPrivacyOverlay(): void {
        this.privacyLayer = this.createUINode('PrivacyLayer', DESIGN_W, DESIGN_H);
        this.createOverlayBackdrop(this.privacyLayer, 'PrivacyDim');

        this.privacyCardNode = this.createUINode('PrivacyCard', 610, 820);
        this.addRoundedCardBg(this.privacyCardNode, CARD_BG);
        this.privacyLayer.addChild(this.privacyCardNode);

        const shieldNode = this.createUINode('Shield', 46, 46);
        shieldNode.setPosition(-120, 336, 0);
        const shieldSp = shieldNode.addComponent(Sprite);
        shieldSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSpriteFrame('textures/ui/icon_privacy', 0, (sf) => {
            if (shieldSp.isValid) shieldSp.spriteFrame = sf;
        });
        this.privacyCardNode.addChild(shieldNode);

        const titleNode = this.createLabelNode('PrivacyTitle', t('privacyTitle'), 36, 48, INK_DARK, true, 340);
        titleNode.setPosition(18, 336, 0);
        this.privacyTitleLabel = titleNode.getComponent(Label)!;
        this.privacyCardNode.addChild(titleNode);

        this.createClayIconButton(
            this.privacyCardNode,
            'PrivacyCloseBtn',
            244,
            336,
            62,
            'textures/ui/icon_close',
            () => {
                this.privacyLayer.active = false;
            },
        );

        const readingPanel = this.createUINode('PrivacyPanel', 536, 510);
        readingPanel.setPosition(0, 18, 0);
        this.addRoundedCardBg(readingPanel, CARD_INNER_BG);
        this.privacyCardNode.addChild(readingPanel);

        const bodyNode = this.createUINode('PrivacyBody', 480, 464);
        const bodyLbl = bodyNode.addComponent(Label);
        bodyLbl.string = t('privacyBody');
        bodyLbl.fontSize = 23;
        bodyLbl.lineHeight = 34;
        bodyLbl.color = INK_DARK;
        bodyLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        bodyLbl.verticalAlign = Label.VerticalAlign.TOP;
        bodyLbl.enableWrapText = true;
        bodyLbl.overflow = Label.Overflow.SHRINK;
        this.privacyBodyLabel = bodyLbl;
        this.registerLabel(bodyLbl, false);
        readingPanel.addChild(bodyNode);

        const okBtn = this.createClayButton(
            this.privacyCardNode,
            'PrivacyOkBtn',
            0,
            -318,
            286,
            90,
            'textures/ui/btn_mint',
            t(GameData.available ? 'dataOptions' : 'gotIt'),
            '',
            () => {
                if (!GameData.manage()) this.privacyLayer.active = false;
            },
        );
        this.privacyGotItLabel = okBtn.getComponentInChildren(Label)!;

        this.privacyLayer.active = false;
        this.node.addChild(this.privacyLayer);
    }

    private buildLevelSelectOverlay(): void {
        this.levelSelectLayer = this.createUINode('LevelSelectLayer', DESIGN_W, DESIGN_H);
        this.createOverlayBackdrop(this.levelSelectLayer, 'LevelSelectDim');

        this.levelSelectCardNode = this.createUINode('LevelSelectCard', 590, 750);
        this.addRoundedCardBg(this.levelSelectCardNode, CARD_BG);
        this.levelSelectLayer.addChild(this.levelSelectCardNode);

        const titleNode = this.createLabelNode('LevelsTitle', t('levelsTitle'), 38, 50, INK_DARK, true, 400);
        titleNode.setPosition(0, 304, 0);
        this.levelSelectTitleLabel = titleNode.getComponent(Label)!;
        this.levelSelectCardNode.addChild(titleNode);

        this.createClayIconButton(
            this.levelSelectCardNode,
            'LevelsCloseBtn',
            234,
            304,
            62,
            'textures/ui/icon_close',
            () => {
                this.levelSelectLayer.active = false;
            },
        );

        this.levelGridContainer = this.createUINode('LevelGrid', 540, 500);
        this.levelGridContainer.setPosition(0, 12, 0);
        this.levelSelectCardNode.addChild(this.levelGridContainer);

        this.createClayButton(
            this.levelSelectCardNode,
            'LvPrevBtn',
            -132,
            -306,
            96,
            66,
            'textures/ui/btn_cream',
            '‹',
            '',
            () => {
                if (this.levelSelectPage > 0) {
                    this.levelSelectPage -= 1;
                    this.renderLevelSelectGrid();
                }
            },
            true,
        );

        const pageNode = this.createLabelNode('LvPageLabel', '1 / 2', 26, 36, INK_MUTED, true, 140, true);
        pageNode.setPosition(0, -306, 0);
        this.levelPageLabel = pageNode.getComponent(Label)!;
        this.levelSelectCardNode.addChild(pageNode);

        this.createClayButton(
            this.levelSelectCardNode,
            'LvNextBtn',
            132,
            -306,
            96,
            66,
            'textures/ui/btn_cream',
            '›',
            '',
            () => {
                const totalPages = Math.ceil(TOTAL_LEVELS / 15);
                if (this.levelSelectPage < totalPages - 1) {
                    this.levelSelectPage += 1;
                    this.renderLevelSelectGrid();
                }
            },
            true,
        );

        this.levelSelectLayer.active = false;
        this.node.addChild(this.levelSelectLayer);
    }

    // ─── Procedural Drawing & Pot Rendering ───────────────────────────────

    private drawHexPath(gfx: Graphics, cx: number, cy: number, radius: number): void {
        for (let i = 0; i < 6; i++) {
            const angle = ((60 * i + 30) * Math.PI) / 180;
            const vx = cx + radius * Math.cos(angle);
            const vy = cy + radius * Math.sin(angle);
            if (i === 0) {
                gfx.moveTo(vx, vy);
            } else {
                gfx.lineTo(vx, vy);
            }
        }
        gfx.close();
    }

    private drawBoardGrid(): void {
        const gfx = this.boardBgGfx;
        gfx.clear();
        const drawR = HEX_RADIUS - 3;
        const innerR = drawR - 1.5;

        for (const cell of this.grid.getAllCells()) {
            if (cell.state !== 'empty') continue;
            const { x, y } = this.grid.cellCenter(cell.col, cell.row);
            gfx.fillColor = HEX_RECESS_FILL;
            this.drawHexPath(gfx, x, y, drawR);
            gfx.fill();

            gfx.strokeColor = HEX_RECESS_INNER_STROKE;
            gfx.lineWidth = 1;
            this.drawHexPath(gfx, x, y, innerR);
            gfx.stroke();
        }
    }

    private drawBoardPots(): void {
        const gfx = this.boardPotGfx;
        gfx.clear();

        const cells = this.grid.getAllCells();
        for (let i = 0; i < cells.length; i++) {
            const cell = cells[i];
            const sp = this.boardPotSprites[i];
            if (cell.state !== 'pot' || !cell.color) {
                if (sp) sp.node.active = false;
                continue;
            }
            const sf = this.getPotSpriteFrame(cell.color);
            if (sf && sp) {
                sp.sizeMode = Sprite.SizeMode.CUSTOM;
                sp.spriteFrame = sf;
                sp.node.active = true;
            } else {
                if (sp) sp.node.active = false;
                const { x, y } = this.grid.cellCenter(cell.col, cell.row);
                this.drawPotAt(gfx, x, y, cell.color, 32);
            }
        }
    }

    private drawHoverHighlight(): void {
        const gfx = this.hoverGfx;
        gfx.clear();
        if (!this.hoverCell || !this.dragColor) return;

        const { x, y } = this.grid.cellCenter(this.hoverCell.col, this.hoverCell.row);
        const drawR = HEX_RADIUS - 2;
        gfx.fillColor = hexToColor(this.dragColor, 78);
        gfx.strokeColor = WHITE;
        gfx.lineWidth = 4;
        this.drawHexPath(gfx, x, y, drawR);
        gfx.fill();
        gfx.stroke();
    }

    private renderPotVisual(
        gfx: Graphics,
        sprite: Sprite,
        hexColor: string,
        fallbackRadius: number,
        spriteSize: number,
    ): void {
        const sf = this.getPotSpriteFrame(hexColor);
        if (sf) {
            gfx.clear();
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            sprite.spriteFrame = sf;
            const ui = sprite.node.getComponent(UITransform);
            if (ui) ui.setContentSize(spriteSize, spriteSize);
            sprite.node.active = true;
        } else {
            sprite.node.active = false;
            this.drawPotGraphics(gfx, hexColor, fallbackRadius);
        }
    }

    private refreshTrayVisuals(): void {
        for (let i = 0; i < 3; i++) {
            const color = this.tray[i];
            const node = this.traySlotPotNodes[i];
            const gfx = this.traySlotPotGfxs[i];
            const sp = this.traySlotPotSprites[i];
            if (!color || i === this.draggingSlot) {
                node.active = false;
                gfx.clear();
                sp.node.active = false;
            } else {
                node.active = true;
                this.renderPotVisual(gfx, sp, color, 34, TRAY_POT_SPRITE_SIZE);
            }
        }
    }

    private drawPotGraphics(gfx: Graphics, hexColor: string, radius: number): void {
        gfx.clear();
        this.drawPotAt(gfx, 0, 0, hexColor, radius);
    }

    private drawPotAt(gfx: Graphics, cx: number, cy: number, hexColor: string, radius: number): void {
        gfx.fillColor = darkenColor(hexColor, 0.78);
        gfx.circle(cx, cy - 3, radius);
        gfx.fill();

        gfx.fillColor = hexToColor(hexColor, 255);
        gfx.circle(cx, cy, radius);
        gfx.fill();

        gfx.fillColor = new Color(255, 255, 255, 72);
        gfx.circle(cx - radius * 0.28, cy + radius * 0.28, radius * 0.26);
        gfx.fill();
    }

    private drawBlossomEmblem(gfx: Graphics, cx: number, cy: number, petalR: number): void {
        const colors = ['#E4707A', '#F2A65A', '#F4D06F', '#6FBF8B', '#6FA8DC', '#B39DDB'];
        for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 3;
            const px = cx + Math.cos(angle) * petalR * 0.72;
            const py = cy + Math.sin(angle) * petalR * 0.72;
            gfx.fillColor = hexToColor(colors[i], 235);
            gfx.circle(px, py, petalR * 0.45);
            gfx.fill();
        }
        gfx.fillColor = CARD_BG;
        gfx.circle(cx, cy, petalR * 0.34);
        gfx.fill();
    }

    private spawnBouquetFx(cells: CellCoord[], hexColor: string, combo = 1): void {
        let sumX = 0;
        let sumY = 0;
        for (const c of cells) {
            const center = this.grid.cellCenter(c.col, c.row);
            sumX += center.x;
            sumY += center.y;
        }
        const cx = sumX / cells.length;
        const cy = sumY / cells.length;

        const petalColor = hexToColor(hexColor, 255);
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.35;
            const dist = 54 + Math.random() * 44;
            const dot = this.createUINode(`PetalSpark_${i}`, 14, 14);
            dot.setPosition(cx, cy, 0);
            this.addRoundedCardBg(dot, i % 2 === 0 ? petalColor : WHITE);
            const dotOp = dot.addComponent(UIOpacity);
            this.fxLayer.addChild(dot);
            tween(dot)
                .to(
                    0.34,
                    {
                        position: new Vec3(cx + Math.cos(angle) * dist, cy + Math.sin(angle) * dist, 0),
                        scale: new Vec3(0.3, 0.3, 1),
                    },
                    { easing: 'quadOut' },
                )
                .call(() => dot.destroy())
                .start();
            tween(dotOp).delay(0.14).to(0.2, { opacity: 0 }).start();
        }

        const fxNode = this.createUINode('BouquetFx', BOUQUET_SPRITE_SIZE, BOUQUET_SPRITE_SIZE);
        fxNode.setPosition(cx, cy, 0);
        const opacity = fxNode.addComponent(UIOpacity);
        opacity.opacity = 255;

        if (this.art.bouquet) {
            const sp = fxNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = this.art.bouquet;
        } else {
            const gfx = fxNode.addComponent(Graphics);
            gfx.fillColor = hexToColor('#6FBF8B', 255);
            gfx.circle(-18, -14, 14);
            gfx.circle(18, -14, 14);
            gfx.fill();
            gfx.fillColor = petalColor;
            for (let i = 0; i < 5; i++) {
                const a = (i * Math.PI * 2) / 5 + Math.PI / 2;
                gfx.circle(Math.cos(a) * 18, Math.sin(a) * 18 + 4, 15);
            }
            gfx.fill();
            gfx.fillColor = CARD_BG;
            gfx.circle(0, 4, 10);
            gfx.fill();
        }

        this.fxLayer.addChild(fxNode);
        fxNode.setScale(0.55, 0.55, 1);

        tween(fxNode)
            .to(0.14, { scale: new Vec3(1.25, 1.25, 1) }, { easing: 'backOut' })
            .to(0.38, { position: new Vec3(cx, cy + 155, 0), scale: new Vec3(0.92, 0.92, 1) }, { easing: 'quadIn' })
            .call(() => fxNode.destroy())
            .start();

        tween(opacity).delay(0.24).to(0.28, { opacity: 0 }).start();

        if (combo >= 2) {
            const comboNode = this.createLabelNode('ComboFx', t('combo', { n: combo }), 32, 40, BTN_PRIMARY_BG, true, 260);
            this.addWarmLabelShadow(comboNode, new Color(255, 252, 245, 220), -1);
            comboNode.setPosition(cx, cy + 56, 0);
            const cOp = comboNode.addComponent(UIOpacity);
            this.fxLayer.addChild(comboNode);
            comboNode.setScale(0.7, 0.7, 1);
            tween(comboNode)
                .to(0.14, { scale: new Vec3(1.12, 1.12, 1), position: new Vec3(cx, cy + 92, 0) }, { easing: 'backOut' })
                .to(0.45, { position: new Vec3(cx, cy + 148, 0), scale: new Vec3(1.0, 1.0, 1) }, { easing: 'quadOut' })
                .call(() => comboNode.destroy())
                .start();
            tween(cOp).delay(0.32).to(0.27, { opacity: 0 }).start();
        }
    }

    // ─── Polymer Clay 3D UI Component Builders (Matching ClayPack) ────────

    private createUINode(name: string, width: number, height: number): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        const ui = node.addComponent(UITransform);
        ui.setContentSize(width, height);
        return node;
    }

    private createLabelNode(
        name: string,
        text: string,
        fontSize: number,
        lineHeight: number,
        color: Color,
        isBold: boolean,
        width: number,
        forceClayFont = false,
    ): Node {
        const node = this.createUINode(name, width, lineHeight + 16);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = fontSize;
        label.lineHeight = lineHeight;
        label.color = color;
        label.isBold = isBold;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        this.registerLabel(label, forceClayFont);
        return node;
    }

    /**
     * Aspect-preserving 3-slice sculpted polymer clay pill button (btn_mint / btn_coral / btn_cream)
     * with optional sculpted 3D polymer clay icon.
     */
    private createClayButton(
        parent: Node,
        name: string,
        x: number,
        y: number,
        w: number,
        h: number,
        bgSpritePath: string,
        text: string,
        iconPath: string,
        onClick: () => void,
        forceClayFont = false,
    ): Node {
        const btn = this.createUINode(name, w, h);
        btn.setPosition(x, y, 0);
        parent.addChild(btn);

        const bgNode = this.createUINode('Bg', w, h);
        const bgSp = bgNode.addComponent(Sprite);
        bgSp.type = Sprite.Type.SLICED;
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        btn.addChild(bgNode);

        this.loadSpriteFrame(bgSpritePath, 0, (sf) => {
            if (!bgSp.isValid) return;
            const origH = sf.originalSize.height || 238;
            const origW = sf.originalSize.width || 422;
            const s = h / origH;
            const cap = Math.round(origH * 0.48);
            sf.insetLeft = Math.min(cap, Math.floor(origW * 0.42));
            sf.insetRight = sf.insetLeft;
            sf.insetTop = 0;
            sf.insetBottom = 0;
            bgNode.setScale(s, s, 1);
            bgNode.getComponent(UITransform)!.setContentSize(Math.max(origW, w / s), origH);
            bgSp.spriteFrame = sf;
        });

        if (iconPath) {
            const iconSize = Math.min(38, Math.round(h * 0.42));
            const iconNode = this.createUINode('Icon', iconSize, iconSize);
            iconNode.setPosition(-w * 0.3, 2, 0);
            const iconSp = iconNode.addComponent(Sprite);
            iconSp.sizeMode = Sprite.SizeMode.CUSTOM;
            this.loadSpriteFrame(iconPath, 0, (sf) => {
                if (iconSp.isValid) iconSp.spriteFrame = sf;
            });
            btn.addChild(iconNode);
        }

        const isCream = bgSpritePath.includes('btn_cream');
        const lblW = w - (iconPath ? 82 : 34);
        const fontSize = h >= 100 ? 30 : h >= 84 ? 26 : 24;
        const lblNode = this.createLabelNode(
            'Label',
            text,
            fontSize,
            fontSize + 10,
            isCream ? INK_DARK : WHITE,
            true,
            lblW,
            forceClayFont,
        );
        lblNode.setPosition(iconPath ? 18 : 0, 2, 0);
        if (!isCream) {
            this.addWarmLabelShadow(lblNode, new Color(78, 56, 38, 92), -2);
        }
        btn.addChild(lblNode);

        btn.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.06, { scale: new Vec3(0.94, 0.94, 1) }).start();
        });
        btn.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
        });
        btn.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            HapticsKit.impact('light');
            onClick();
        });
        return btn;
    }

    /**
     * Circular sculpted 3D polymer clay icon button (btn_circle + sculpted 3D icon).
     */
    private createClayIconButton(
        parent: Node,
        name: string,
        x: number,
        y: number,
        size: number,
        iconPath: string,
        onClick: () => void,
    ): Node {
        const btn = this.createUINode(name, size, size);
        btn.setPosition(x, y, 0);
        parent.addChild(btn);

        const bgSp = btn.addComponent(Sprite);
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSpriteFrame('textures/ui/btn_circle', 0, (sf) => {
            if (bgSp.isValid) bgSp.spriteFrame = sf;
        });

        const iconNode = this.createUINode('Icon', size * 0.56, size * 0.56);
        const iconSp = iconNode.addComponent(Sprite);
        iconSp.sizeMode = Sprite.SizeMode.CUSTOM;
        this.loadSpriteFrame(iconPath, 0, (sf) => {
            if (iconSp.isValid) iconSp.spriteFrame = sf;
        });
        btn.addChild(iconNode);

        btn.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.06, { scale: new Vec3(0.92, 0.92, 1) }).start();
        });
        btn.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
        });
        btn.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            e.propagationStopped = true;
            tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            HapticsKit.impact('light');
            onClick();
        });
        return btn;
    }

    // ─── Debug Hook for Automated Verification ────────────────────────────

    private exposeDebugHook(): void {
        const g = globalThis as Record<string, any>;
        g.__cb = {
            state: () => ({
                screen: this.screen,
                level: this.level,
                highestLevel: this.highestLevel,
                lastLevel: this.lastLevel,
                bouquets: this.bouquets,
                targetBouquets: this.targetBouquets,
                petals: this.petals,
                shelfUnlocked: this.shelfUnlocked,
                screens: ['home', 'play'] as ScreenMode[],
                audioEvents: AudioKit.getRecentSfxEvents(),
                status: this.status,
                locale: getLocale(),
                clayFontLoaded: Boolean(this.clayFont),
                levelConfig: getLevelConfig(this.level),
                modalActive: this.modalRoot.active,
                pauseActive: this.pauseLayer.active,
                settingsActive: this.settingsLayer.active,
                levelsActive: this.levelSelectLayer.active,
                privacyActive: this.privacyLayer.active,
                emptyCount: this.grid.getEmptyCount(),
                tray: [...this.tray],
                cells: this.grid.getAllCells().map((c) => ({
                    col: c.col,
                    row: c.row,
                    q: c.q,
                    r: c.r,
                    state: c.state,
                    color: c.color,
                })),
            }),
            artStatus: () => ({
                bgDesk: Boolean(this.art.bgDesk),
                boardPlate: Boolean(this.art.boardPlate),
                homeHero: Boolean(this.art.homeHero),
                bouquet: Boolean(this.art.bouquet),
                clayFont: Boolean(this.clayFont),
                pots: Object.keys(this.art.pots).filter((k) => Boolean(this.art.pots[k])),
                shelves: this.art.shelves.map(Boolean),
            }),
            levels: () => LEVELS,
            getLevelConfig: (n: number) => getLevelConfig(n),
            adTimestamps: () => AdService.getDebugTimestamps(),
            layoutInfo: () => {
                const vis = view.getVisibleSize();
                const bottomCell = this.grid.cellCenter(0, this.grid.rows - 1);
                const boardBottomY = bottomCell.y - HEX_RADIUS;
                const trayTopY = TRAY_Y + 70;
                return {
                    visibleSize: { width: vis.width, height: vis.height },
                    hexRadius: HEX_RADIUS,
                    boardBottomY,
                    trayTopY,
                    trayCenterY: TRAY_Y,
                    gapBoardToTrayTop: boardBottomY - trayTopY,
                    gapBoardToTrayCenter: boardBottomY - TRAY_Y,
                    hudBtnSize: HUD_BTN_SIZE,
                };
            },
            setScreen: (mode: ScreenMode) => this.setScreen(mode),
            openPause: () => this.openPauseOverlay(),
            openSettings: () => this.openSettingsOverlay(),
            openLevels: () => this.openLevelSelect(),
            openPrivacy: () => this.openPrivacyOverlay(),
            setLocale: (loc: Locale) => {
                setLocale(loc);
                this.refreshAllLocalizedText();
            },
            cellCenter: (col: number, row: number) => this.grid.cellCenter(col, row),
            trayColors: () => this.tray.map((c) => c ?? ''),
            trayCenter: (slotIndex: number) => ({
                x: TRAY_SLOT_XS[slotIndex] ?? 0,
                y: TRAY_Y,
            }),
            placeFromTray: (slotIndex: number, col: number, row: number) =>
                this.tryPlaceFromTray(slotIndex, col, row),
        };
    }
}
