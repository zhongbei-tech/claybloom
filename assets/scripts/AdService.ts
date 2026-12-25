import { sys } from 'cc';
import { RewardedAdService } from './shared/RewardedAdService';

/**
 * Rewarded-video-only AdService (per workspace monetization policy:
 * no IAP, no subscriptions, no interstitials — rewarded video only).
 */
export class AdService {
    private static _busy = false;
    private static _lastRewardedAt = 0;

    public static init(): void {
        RewardedAdService.init({
            iosAdUnitId: '',
            androidAdUnitId: '',
            androidBridgeClass: 'com/claybloom/bridge/AdMobBridge',
            wxAdUnitId: '',
            ttAdUnitId: '',
            webMockGrantReward: true,
        });
    }

    public static async showRewarded(placement = 'clear_cells'): Promise<boolean> {
        if (AdService._busy) {
            console.log('[AD] rewarded:skip', { placement, reason: 'busy' });
            return false;
        }
        AdService._busy = true;
        console.log('[AD] rewarded:show', { placement });

        try {
            const g = globalThis as Record<string, any>;
            const isMiniGame =
                (typeof g.tt !== 'undefined' && typeof g.tt.createRewardedVideoAd === 'function') ||
                (typeof g.wx !== 'undefined' && typeof g.wx.createRewardedVideoAd === 'function');

            if (isMiniGame || sys.isNative) {
                const res = await RewardedAdService.show(placement);
                if (res.rewarded) {
                    AdService._lastRewardedAt = Date.now();
                }
                console.log('[AD] rewarded:complete', { placement, rewarded: res.rewarded });
                return res.rewarded;
            }

            // Web stub: resolve immediately with console [AD] event
            AdService._lastRewardedAt = Date.now();
            console.log('[AD] rewarded:complete', { placement, rewarded: true, stub: true });
            return true;
        } finally {
            AdService._busy = false;
        }
    }

    public static getDebugTimestamps(): {
        lastRewardedAt: number;
    } {
        return {
            lastRewardedAt: AdService._lastRewardedAt,
        };
    }
}
