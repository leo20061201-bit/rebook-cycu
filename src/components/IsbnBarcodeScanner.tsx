"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Keyboard,
  Loader2,
  RefreshCw,
  SwitchCamera,
} from "lucide-react";
import { normalizeIsbn } from "@/lib/isbn";

interface IsbnBarcodeScannerProps {
  onDetected: (isbn13: string) => void;
  onFallbackToManual: () => void;
  onSkipToForm: () => void;
}

type ScannerState = "starting" | "scanning" | "success" | "error";

interface CameraDeviceInfo {
  id: string;
  label: string;
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = src;
  });
}

async function buildBarcodeVariants(dataUrl: string): Promise<string[]> {
  const variants = [dataUrl];
  try {
    const img = await loadImg(dataUrl);
    const regions: Array<{ sy: number; sh: number; contrast: boolean }> = [
      { sy: 0, sh: 1, contrast: true },
      { sy: 0.45, sh: 0.55, contrast: true },
      { sy: 0.2, sh: 0.6, contrast: true },
      { sy: 0, sh: 0.5, contrast: true },
    ];
    for (const r of regions) {
      const canvas = document.createElement("canvas");
      const maxW = 1400;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * r.sh * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      if (r.contrast) {
        ctx.filter = "grayscale(100%) contrast(170%) brightness(105%)";
      }
      ctx.drawImage(
        img,
        0,
        Math.round(img.height * r.sy),
        img.width,
        Math.round(img.height * r.sh),
        0,
        0,
        canvas.width,
        canvas.height
      );
      variants.push(canvas.toDataURL("image/jpeg", 0.92));
    }
  } catch {
    // ignore canvas errors
  }
  return variants;
}

function dataUrlToJpegFile(dataUrl: string, name: string): File {
  const [meta, b64] = dataUrl.split(",");
  const mime = meta.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new File([arr], name, { type: mime });
}

/**
 * 安全停止並清除掃描器。
 * html5-qrcode 的 stop() 在掃描器已停止時會「同步」throw，
 * 若在 React effect cleanup 中未捕捉會導致整頁崩潰（This page couldn't load）。
 */
async function safeStopScanner(
  s: { stop: () => Promise<void>; clear: () => void; getState?: () => number } | null
): Promise<void> {
  if (!s) return;
  try {
    // Html5QrcodeScannerState: 2 = SCANNING, 3 = PAUSED
    const state = s.getState?.();
    if (state === undefined || state === 2 || state === 3) {
      await s.stop();
    }
  } catch {
    // 已停止或尚未啟動，忽略
  }
  try {
    s.clear();
  } catch {
    // ignore
  }
}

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
  const [cameras, setCameras] = useState<CameraDeviceInfo[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [scanningPhoto, setScanningPhoto] = useState(false);

  const onDetectedRef = useRef(onDetected);
  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const lockedRef = useRef(false);
  const scannerRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
    getState?: () => number;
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
          "目前為非 HTTPS 連線環境，瀏覽器基於安全限制無法開啟相機。請改用「拍照／上傳條碼照」或手動輸入 ISBN。"
        );
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("error");
        setErrorMessage(
          "此瀏覽器不支援即時相機預覽，請使用下方「拍照／上傳條碼照」或手動輸入 ISBN。"
        );
        return;
      }

      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (cancelled) return;

        // ISBN 條碼一律為 EAN-13，只解 EAN-13 可大幅減少 ZXing 每幀運算量（iPhone 無原生 BarcodeDetector 時差異最明顯）
        const scanner = new Html5Qrcode(containerId, {
          formatsToSupport: [Html5QrcodeSupportedFormats.EAN_13],
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
          verbose: false,
        });
        scannerRef.current = scanner as unknown as typeof scannerRef.current;

        // 注意：不可傳 videoConstraints，否則 html5-qrcode 會忽略 facingMode 而可能開到前鏡頭
        const scanConfig = {
          fps: 20,
          disableFlip: true, // 書背條碼不會鏡像，省去每幀翻轉重試
          qrbox: (viewWidth: number, viewHeight: number) => {
            // 細長掃描框：只解碼中間條碼區域，運算量更小、速度更快
            const width = Math.min(Math.round(viewWidth * 0.86), 380);
            const height = Math.min(Math.round(viewHeight * 0.34), 130);
            return { width: Math.max(200, width), height: Math.max(80, height) };
          },
          aspectRatio: 1.5,
        };

        const handleDecode = (decodedText: string) => {
          if (lockedRef.current || cancelled) return;
          const norm = normalizeIsbn(decodedText);
          if (!norm.valid || !norm.isbn13) return;

          lockedRef.current = true;
          const isbn13 = norm.isbn13;
          setDetectedCode(isbn13);
          setStatus("success");

          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            try {
              navigator.vibrate(120);
            } catch {
              // ignore vibration error
            }
          }

          void safeStopScanner(scannerRef.current).finally(() => {
            scannerRef.current = null; // 已停止，避免 cleanup 再次 stop 造成同步例外
            if (!cancelled) {
              setTimeout(() => onDetectedRef.current(isbn13), 250);
            }
          });
        };

        // 啟動指定鏡頭或優先後置鏡頭
        if (selectedCameraId) {
          await scanner.start(selectedCameraId, scanConfig, handleDecode, () => {});
        } else {
          try {
            await scanner.start(
              { facingMode: { exact: "environment" } },
              scanConfig,
              handleDecode,
              () => {}
            );
          } catch {
            try {
              await scanner.start(
                { facingMode: "environment" },
                scanConfig,
                handleDecode,
                () => {}
              );
            } catch {
              const list = await Html5Qrcode.getCameras();
              if (!list.length) {
                throw new Error("NO_CAMERA");
              }
              const rear =
                list.find((c) => /back|rear|environment/i.test(c.label)) ??
                list[list.length - 1];
              await scanner.start(rear.id, scanConfig, handleDecode, () => {});
            }
          }
        }

        if (cancelled) {
          await safeStopScanner(scanner as unknown as typeof scannerRef.current);
          return;
        }

        setStatus("scanning");

        // 取得可用鏡頭清單（支援多鏡頭切換）
        Html5Qrcode.getCameras()
          .then((list) => {
            if (!cancelled && list.length > 0) {
              setCameras(
                list.map((c, i) => ({
                  id: c.id,
                  label: c.label || `鏡頭 ${i + 1}`,
                }))
              );
            }
          })
          .catch(() => {});

        // 檢查手電筒與連續對焦能力
        try {
          const caps = scanner.getRunningTrackCapabilities?.() as
            | (MediaTrackCapabilities & {
                torch?: boolean;
                focusMode?: string[];
              })
            | undefined;
          if (caps?.torch) {
            setTorchSupported(true);
          }
          if (
            caps?.focusMode?.includes("continuous") &&
            scanner.applyVideoConstraints
          ) {
            void scanner
              .applyVideoConstraints({
                advanced: [
                  { focusMode: "continuous" } as unknown as MediaTrackConstraintSet,
                ],
              })
              .catch(() => {});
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
            "您尚未授權相機權限。可點下方「拍照／上傳條碼照」直接解析照片，或改用「手動輸入 ISBN」。"
          );
        } else if (msg === "NO_CAMERA" || /NotFound/i.test(msg)) {
          setErrorMessage(
            "偵測不到可用的即時相機裝置，可直接「拍照／上傳條碼照」或改用「手動輸入 ISBN」。"
          );
        } else {
          setErrorMessage(
            "無法啟動即時相機預覽，建議改用「拍照／上傳條碼照」或「手動輸入 ISBN」。"
          );
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      observer?.disconnect();
      const s = scannerRef.current;
      scannerRef.current = null;
      void safeStopScanner(s);
    };
  }, [containerId, retryKey, selectedCameraId]);

  const toggleTorch = async () => {
    const s = scannerRef.current;
    if (!s?.applyVideoConstraints) return;
    try {
      const next = !torchOn;
      await s.applyVideoConstraints({
        advanced: [{ torch: next } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length < 2) return;
    const currentIdx = cameras.findIndex((c) => c.id === selectedCameraId);
    const nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % cameras.length;
    setSelectedCameraId(cameras[nextIdx].id);
  };

  const handleBarcodePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setScanningPhoto(true);
    setErrorMessage("");

    let reader: {
      scanFile: (f: File, showImage?: boolean) => Promise<string>;
      clear: () => void;
    } | null = null;

    try {
      const dataUrl = await fileToDataUrl(file);
      const variants = await buildBarcodeVariants(dataUrl);

      // 1. 優先嘗試原生 BarcodeDetector（速度快、抗斜拍能力強）
      if (typeof window !== "undefined" && "BarcodeDetector" in window) {
        try {
          const DetectorCtor = (
            window as unknown as {
              BarcodeDetector: new (opts: { formats: string[] }) => {
                detect: (src: HTMLImageElement) => Promise<Array<{ rawValue?: string }>>;
              };
            }
          ).BarcodeDetector;
          const detector = new DetectorCtor({
            formats: ["ean_13", "ean_8", "upc_a", "code_128"],
          });
          for (const variant of variants) {
            const img = await loadImg(variant);
            const hits = await detector.detect(img);
            for (const h of hits) {
              if (!h.rawValue) continue;
              const norm = normalizeIsbn(h.rawValue);
              if (norm.valid && norm.isbn13) {
                setDetectedCode(norm.isbn13);
                setStatus("success");
                if ("vibrate" in navigator) {
                  try {
                    navigator.vibrate(120);
                  } catch {
                    // ignore
                  }
                }
                setTimeout(() => onDetectedRef.current(norm.isbn13!), 280);
                return;
              }
            }
          }
        } catch {
          // fallback to html5-qrcode
        }
      }

      // 2. 多區域 + 高對比灰階嘗試 html5-qrcode scanFile
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        "html5-qrcode"
      );
      reader = new Html5Qrcode(photoHostId, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.CODE_128,
        ],
        verbose: false,
      });

      for (const variant of variants) {
        try {
          const f = dataUrlToJpegFile(variant, "barcode.jpg");
          const decoded = await reader.scanFile(f, false);
          const norm = normalizeIsbn(decoded);
          if (norm.valid && norm.isbn13) {
            setDetectedCode(norm.isbn13);
            setStatus("success");
            if ("vibrate" in navigator) {
              try {
                navigator.vibrate(120);
              } catch {
                // ignore
              }
            }
            setTimeout(() => onDetectedRef.current(norm.isbn13!), 280);
            return;
          }
        } catch {
          // try next crop/contrast variant
        }
      }

      setStatus("error");
      setErrorMessage(
        "未能從照片中辨識出有效 ISBN 條碼，請靠近書背條碼保持清晰對焦再拍一次，或改用手動輸入。"
      );
    } catch {
      setStatus("error");
      setErrorMessage(
        "無法解析此條碼照片，請重新拍攝清晰的書背條碼或改用手動輸入。"
      );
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
              正在啟動鏡頭...
            </p>
          </div>
        )}

        {/* 解析照片中遮罩 */}
        {scanningPhoto && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 p-4 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#f2c14e]" />
            <p className="text-xs font-semibold text-white">
              正在多區域增強掃描條碼照片...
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
        {status === "error" && !scanningPhoto && (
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
                <ImagePlus className="h-3.5 w-3.5" />
                拍照／上傳條碼照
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

        {/* 右上角控制列（切換鏡頭 + 補光燈） */}
        {status === "scanning" && (
          <div className="absolute right-3 top-3 flex items-center gap-2">
            {cameras.length > 1 && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-slate-800"
              >
                <SwitchCamera className="h-3.5 w-3.5 text-sky-300" />
                切換鏡頭
              </button>
            )}
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-slate-800"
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
        )}
      </div>

      {/* 底部快速切換列（隨時可用拍照／上傳條碼照，解決電腦無自動對焦或反光問題） */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-slate-500">
          <Camera className="h-3.5 w-3.5" />
          支援 EAN-13 / ISBN-13 / ISBN-10 書背條碼
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={scanningPhoto}
            onClick={() => photoInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#E8F5F8] px-2.5 py-1 font-bold text-[#2B7FA3] hover:bg-[#d7edf2] disabled:opacity-60"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            {scanningPhoto ? "解析條碼中..." : "拍照／上傳條碼照"}
          </button>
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
