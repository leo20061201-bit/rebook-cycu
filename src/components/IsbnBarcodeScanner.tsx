"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  Keyboard,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { normalizeIsbn } from "@/lib/isbn";

interface IsbnBarcodeScannerProps {
  onDetected: (isbn13: string) => void;
  onFallbackToManual: () => void;
  onSkipToForm: () => void;
}

type ScannerState = "starting" | "scanning" | "success" | "error";

export function IsbnBarcodeScanner({
  onDetected,
  onFallbackToManual,
  onSkipToForm,
}: IsbnBarcodeScannerProps) {
  const rawId = useId().replace(/:/g, "");
  const containerId = `isbn-scanner-${rawId}`;
  const photoHostId = `isbn-photo-${rawId}`;

  const [status, setStatus] = useState<ScannerState>("starting");
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [detectedCode, setDetectedCode] = useState<string>("");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [scanningPhoto, setScanningPhoto] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const lockedRef = useRef(false);
  const scannerRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
    getRunningTrackCapabilities?: () => MediaTrackCapabilities;
    applyVideoConstraints?: (constraints: MediaTrackConstraints) => Promise<void>;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    lockedRef.current = false;

    // 確保 iOS Safari <video> 具備 playsInline, muted, autoPlay
    const containerEl = document.getElementById(containerId);
    const observer = containerEl
      ? new MutationObserver(() => {
          const videos = containerEl.querySelectorAll("video");
          videos.forEach((v) => {
            v.setAttribute("playsinline", "true");
            v.setAttribute("muted", "true");
            v.setAttribute("autoplay", "true");
            v.playsInline = true;
            v.muted = true;
          });
        })
      : null;

    if (containerEl && observer) {
      observer.observe(containerEl, { childList: true, subtree: true });
    }

    async function startCamera() {
      await Promise.resolve();
      if (cancelled) return;
      setStatus("starting");
      setErrorMessage("");
      setTorchSupported(false);
      setTorchOn(false);

      if (
        typeof window !== "undefined" &&
        !window.isSecureContext &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1"
      ) {
        setStatus("error");
        setErrorMessage(
          "目前為非 HTTPS 連線環境，瀏覽器基於安全限制無法開啟相機。請改用 HTTPS 網址，或直接切換為手動輸入 ISBN。"
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("error");
        setErrorMessage(
          "此瀏覽器不支援相機存取功能，請改用手動輸入 ISBN 或直接填寫書目。"
        );
        return;
      }

      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (cancelled) return;

        const scanner = new Html5Qrcode(containerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.CODE_128,
          ],
          verbose: false,
        });
        scannerRef.current = scanner as unknown as typeof scannerRef.current;

        const scanConfig = {
          fps: 12,
          qrbox: (viewWidth: number, viewHeight: number) => {
            const width = Math.min(Math.round(viewWidth * 0.82), 340);
            const height = Math.min(Math.round(viewHeight * 0.42), 140);
            return { width: Math.max(200, width), height: Math.max(96, height) };
          },
          aspectRatio: 1.5,
        };

        const handleDecode = (decodedText: string) => {
          if (lockedRef.current || cancelled) return;
          const norm = normalizeIsbn(decodedText);
          if (!norm.valid || !norm.isbn13) return;

          lockedRef.current = true;
          setDetectedCode(norm.isbn13);
          setStatus("success");

          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            try {
              navigator.vibrate(120);
            } catch {
              // ignore vibration error
            }
          }

          void scanner
            .stop()
            .then(() => scanner.clear())
            .catch(() => {})
            .finally(() => {
              if (!cancelled) {
                setTimeout(() => onDetected(norm.isbn13!), 320);
              }
            });
        };

        // 1. 優先強制請求後置鏡頭
        try {
          await scanner.start(
            { facingMode: { exact: "environment" } },
            scanConfig,
            handleDecode,
            () => {}
          );
        } catch {
          // 2. 降級為一般 environment 或預設相機
          try {
            await scanner.start(
              { facingMode: "environment" },
              scanConfig,
              handleDecode,
              () => {}
            );
          } catch {
            const cameras = await Html5Qrcode.getCameras();
            if (!cameras.length) {
              throw new Error("NO_CAMERA");
            }
            const rear =
              cameras.find((c) => /back|rear|environment/i.test(c.label)) ??
              cameras[cameras.length - 1];
            await scanner.start(rear.id, scanConfig, handleDecode, () => {});
          }
        }

        if (cancelled) {
          await scanner.stop().catch(() => {});
          return;
        }

        setStatus("scanning");

        // 檢查裝置是否支援手電筒 (Torch)
        try {
          const caps = scanner.getRunningTrackCapabilities?.() as
            | (MediaTrackCapabilities & { torch?: boolean })
            | undefined;
          if (caps?.torch) {
            setTorchSupported(true);
          }
        } catch {
          // ignore
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        setStatus("error");
        if (/Permission|NotAllowed|denied/i.test(msg)) {
          setErrorMessage(
            "您尚未授權相機權限。請至瀏覽器設定允許相機存取，或直接使用下方「手動輸入 ISBN」功能。"
          );
        } else if (msg === "NO_CAMERA" || /NotFound/i.test(msg)) {
          setErrorMessage(
            "偵測不到可用的相機裝置，請改用「手動輸入 ISBN」查詢或直接手動填寫。"
          );
        } else {
          setErrorMessage(
            "無法啟動相機掃描條碼，建議改用「手動輸入 ISBN」或「直接手動填寫」。"
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      observer?.disconnect();
      const s = scannerRef.current;
      if (s) {
        void s
          .stop()
          .then(() => s.clear())
          .catch(() => {});
      }
    };
  }, [containerId, onDetected, retryKey]);

  const toggleTorch = async () => {
    const s = scannerRef.current;
    if (!s?.applyVideoConstraints) return;
    try {
      const next = !torchOn;
      await s.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleBarcodePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setScanningPhoto(true);
    let reader: { scanFile: (f: File, showImage?: boolean) => Promise<string>; clear: () => void } | null = null;
    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      reader = new Html5Qrcode(photoHostId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      });
      const decoded = await reader.scanFile(file, false);
      const norm = normalizeIsbn(decoded);
      if (norm.valid && norm.isbn13) {
        setDetectedCode(norm.isbn13);
        setStatus("success");
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(120);
          } catch {
            // ignore
          }
        }
        setTimeout(() => onDetected(norm.isbn13!), 300);
      } else {
        setStatus("error");
        setErrorMessage("照片中的條碼不是有效的 ISBN，請重新對焦拍攝書背條碼或改用手動輸入。");
      }
    } catch {
      setStatus("error");
      setErrorMessage("未能從照片中辨識出條碼，請靠近條碼保持清晰再拍一次，或改用手動輸入。");
    } finally {
      setScanningPhoto(false);
      try {
        reader?.clear();
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="space-y-3">
      <div id={photoHostId} className="hidden" />
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handleBarcodePhoto(e)}
      />
      <div className="relative overflow-hidden rounded-2xl bg-slate-950 text-white">
        <div
          id={containerId}
          className="min-h-[240px] w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
        />

        {/* 掃描框視覺引導 */}
        {status === "scanning" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="relative h-28 w-64 rounded-xl border-2 border-[#f2c14e] shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]">
              <div className="absolute left-2 right-2 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-[#f2c14e]/85" />
            </div>
            <p className="mt-3 rounded-full bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white">
              請將書本背面 ISBN 條碼對準黃色框線內
            </p>
          </div>
        )}

        {/* 啟動中 */}
        {status === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 p-4 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#7ABDE8]" />
            <p className="text-xs font-semibold text-slate-200">
              正在啟動後置鏡頭...
            </p>
          </div>
        )}

        {/* 掃描成功回饋 */}
        {status === "success" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-emerald-900/90 p-4 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-300" />
            <p className="text-sm font-bold text-white">條碼掃描成功！</p>
            <p className="font-mono text-xs text-emerald-200">{detectedCode}</p>
          </div>
        )}

        {/* 錯誤／權限不足降級畫面 */}
        {status === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900 p-5 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400" />
            <p className="max-w-sm text-xs leading-relaxed text-slate-200">
              {errorMessage}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={scanningPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#2B7FA3] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1e5bb8] disabled:opacity-60"
              >
                <Camera className="h-3.5 w-3.5" />
                {scanningPhoto ? "解析條碼中..." : "拍照掃描條碼（支援 HTTP）"}
              </button>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重試開啟相機
              </button>
              <button
                type="button"
                onClick={onFallbackToManual}
                className="inline-flex items-center gap-1 rounded-xl bg-[#f2c14e] px-3 py-2 text-xs font-bold text-[#3a2c00]"
              >
                <Keyboard className="h-3.5 w-3.5" />
                改用手動輸入 ISBN
              </button>
            </div>
          </div>
        )}

        {/* 右上角手電筒控制 */}
        {status === "scanning" && torchSupported && (
          <button
            type="button"
            onClick={toggleTorch}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-slate-800"
          >
            {torchOn ? (
              <>
                <FlashlightOff className="h-3.5 w-3.5 text-amber-300" />
                關閉補光燈
              </>
            ) : (
              <>
                <Flashlight className="h-3.5 w-3.5 text-amber-300" />
                開啟補光燈
              </>
            )}
          </button>
        )}
      </div>

      {/* 底部快速切換列 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-slate-500">
          <Camera className="h-3.5 w-3.5" />
          支援 EAN-13 / ISBN-13 / ISBN-10 書背條碼
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onFallbackToManual}
            className="font-bold text-[#2B7FA3] hover:underline"
          >
            手動輸入 ISBN
          </button>
          <button
            type="button"
            onClick={onSkipToForm}
            className="font-semibold text-slate-500 hover:text-slate-700 hover:underline"
          >
            直接手動填寫 →
          </button>
        </div>
      </div>
    </div>
  );
}
