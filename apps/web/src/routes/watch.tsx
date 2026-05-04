import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router";
import Hls from "hls.js";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import {
  fetchMediaDetail,
  mediaHlsMasterUrl,
  mediaStreamUrl,
} from "@/lib/media-api";

export default function Watch() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!session && !sessionPending) {
      navigate("/login");
    }
  }, [session, sessionPending, navigate]);

  const detailQuery = useQuery({
    queryKey: ["media", "detail", id],
    queryFn: () => fetchMediaDetail(id!),
    enabled: !!session && !!id,
    refetchInterval: (q) => {
      const s = q.state.data?.transcodeStatus;
      return s === "PENDING" || s === "PROCESSING" ? 2500 : false;
    },
  });

  useEffect(() => {
    const data = detailQuery.data;
    const el = videoRef.current;
    if (!data || !el || !id) {
      return;
    }

    if (data.transcodeStatus !== "READY") {
      el.removeAttribute("src");
      return;
    }

    if (data.deliveryMode === "HLS_H264" && data.playback?.type === "hls") {
      const src = mediaHlsMasterUrl(id);
      el.crossOrigin = "use-credentials";

      if (Hls.isSupported()) {
        const hls = new Hls({
          xhrSetup(xhr) {
            xhr.withCredentials = true;
          },
        });
        hls.loadSource(src);
        hls.attachMedia(el);
        return () => {
          hls.destroy();
        };
      }

      el.src = src;
      return () => {
        el.removeAttribute("src");
        el.load();
      };
    }

    if (
      data.deliveryMode === "AV1_PROGRESSIVE" &&
      data.playback?.type === "av1"
    ) {
      el.src = mediaStreamUrl(id);
      el.crossOrigin = "use-credentials";
      return () => {
        el.removeAttribute("src");
        el.load();
      };
    }

    return undefined;
  }, [detailQuery.data, id]);

  if (sessionPending || !session) {
    return (
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <p className="text-muted-foreground">Laden…</p>
      </main>
    );
  }

  if (!id) {
    return (
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <p className="text-destructive">Ungültige ID.</p>
      </main>
    );
  }

  const d = detailQuery.data;

  return (
    <main className="container mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-4">
        <Link
          to="/library"
          className={buttonVariants({ variant: "outline" })}
        >
          Zur Mediathek
        </Link>
      </div>

      {detailQuery.isLoading ? (
        <p className="text-muted-foreground text-sm">Metadaten laden…</p>
      ) : detailQuery.isError ? (
        <p className="text-destructive text-sm">
          {(detailQuery.error as Error).message}
        </p>
      ) : d ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{d.title}</CardTitle>
              {d.description ? (
                <CardDescription>{d.description}</CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2 text-muted-foreground text-xs">
              <p>Status: {d.transcodeStatus}</p>
              {d.deliveryMode ? <p>Modus: {d.deliveryMode}</p> : null}
              <p>{d.mimeType}</p>
              <p>{d.originalFilename}</p>
              {d.transcodeError ? (
                <p className="text-destructive">{d.transcodeError}</p>
              ) : null}
            </CardContent>
          </Card>

          {d.transcodeStatus === "PENDING" || d.transcodeStatus === "PROCESSING" ? (
            <p className="text-muted-foreground text-sm">
              Transcoding läuft — diese Seite aktualisiert sich automatisch.
            </p>
          ) : null}

          {d.transcodeStatus === "FAILED" ? (
            <p className="text-destructive text-sm">
              Wiedergabe nicht möglich. Siehe Fehlermeldung oben.
            </p>
          ) : null}

          {d.transcodeStatus === "READY" ? (
            <div className="bg-muted ring-border aspect-video w-full max-w-4xl ring-1">
              <video
                ref={videoRef}
                controls
                playsInline
                className="size-full"
              />
            </div>
          ) : null}
        </>
      ) : null}
    </main>
  );
}
