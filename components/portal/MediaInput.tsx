"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadFile, errorMessage } from "@/lib/client/api";
import { adminLabel } from "@/content/copy";
import type { Locale } from "@/content/levels";

export function MediaInput({
  locale,
  purpose,
  onSaved,
  disabled = false,
  fileId,
}: {
  locale: Locale;
  purpose: "speaking" | "resource" | "listening";
  onSaved: (id: string) => void;
  disabled?: boolean;
  fileId?: string;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<File | null>(null);
  const t = (key: string) => adminLabel(locale, key);
  const release = useCallback(
    () =>
      recorder.current?.stream.getTracks().forEach((track) => {
        track.stop();
      }),
    [],
  );
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      release();
    };
  }, [release]);
  async function send(file: File) {
    setError("");
    setBusy(true);
    try {
      const result = await uploadFile(file, purpose, file.name);
      if (mounted.current) {
        onSaved(result.id);
        setFailed(null);
      }
    } catch (e) {
      setFailed(file);
      setError(errorMessage(e, locale));
    } finally {
      setBusy(false);
    }
  }
  async function start() {
    setBusy(true);
    setError("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        return;
      }
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const chunks: Blob[] = [];
      mic.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      mic.onstop = () => {
        release();
        setRecording(false);
        const type = mic.mimeType.split(";")[0];
        if (mounted.current) void send(new File(chunks, "response." + (type.split("/")[1] || "webm"), { type }));
      };
      mic.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => {
        track.stop();
      });
      setError(t("micError"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      {purpose === "speaking" && (
        <button
          type="button"
          className="btn btn-outline"
          disabled={busy || disabled}
          onClick={() => (recording ? recorder.current?.stop() : void start())}
        >
          {t(recording ? "stopRecording" : "record")}
        </button>
      )}
      <label className="block text-sm">
        {t(purpose === "resource" ? "upload" : "audio")}
        <input
          className="input mt-1"
          type="file"
          accept={purpose === "resource" ? ".pdf,.txt,.docx,.png,.jpg,.jpeg,.webp,audio/*,video/*" : "audio/*"}
          disabled={disabled || recording || busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void send(file);
          }}
        />
      </label>
      {busy && <progress aria-label={t("loading")} />}
      {error && (
        <p role="alert">
          {error}{" "}
          {failed && (
            <button type="button" className="link" disabled={busy} onClick={() => void send(failed)}>
              {t("retry")}
            </button>
          )}
        </p>
      )}
      {fileId &&
        (purpose === "resource" ? (
          <p role="status">{t("saved")}</p>
        ) : (
          /* biome-ignore lint/a11y/useMediaCaption: recorded audio preview has no caption source */
          <audio controls className="max-w-full" src={"/api/files/" + encodeURIComponent(fileId)} />
        ))}
    </div>
  );
}
