/**
 * 「加入主畫面」後以獨立視窗開啟時的補強。
 * iOS 的主畫面 App 沒有重新整理鈕，切回來時會沿用記憶體裡的舊畫面；
 * 所以離開畫面超過 STALE_RELOAD_MS 再回來，就整頁重新載入（拿到最新資料與新版程式）。
 * 一般瀏覽器分頁不受影響（有重新整理鈕，不替使用者決定）。
 */
export const STALE_RELOAD_MS = 30 * 60_000;

/** 離開畫面多久算過期：hiddenAt 為 null（沒離開過）一律不重載 */
export function shouldReloadOnReturn(hiddenAtMs: number | null, nowMs: number, limitMs = STALE_RELOAD_MS): boolean {
  return hiddenAtMs !== null && nowMs - hiddenAtMs >= limitMs;
}

export function isStandalone(win: Window = window): boolean {
  const iosStandalone = (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || win.matchMedia('(display-mode: standalone)').matches;
}

/** 只在獨立視窗模式掛上；回傳解除函式 */
export function installStaleReload(win: Window = window, reload: () => void = () => win.location.reload()): () => void {
  if (!isStandalone(win)) return () => {};
  let hiddenAt: number | null = null;
  const onChange = () => {
    if (win.document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    if (shouldReloadOnReturn(hiddenAt, Date.now())) reload();
    hiddenAt = null;
  };
  win.document.addEventListener('visibilitychange', onChange);
  return () => win.document.removeEventListener('visibilitychange', onChange);
}
