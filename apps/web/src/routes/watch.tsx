import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { authClient } from "@/lib/auth-client";
import { fetchMediaDetail, mediaStreamUrl } from "@/lib/media-api";

export default function Watch() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: session, isPending: sessionPending } = authClient.useSession();

  useEffect(() => {
    if (!session && !sessionPending) {
      navigate("/login");
    }
  }, [session, sessionPending, navigate]);

  const detailQuery = useQuery({
    queryKey: ["media", "detail", id],
    queryFn: () => fetchMediaDetail(id!),
    enabled: !!session && !!id,
  });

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
      ) : detailQuery.data ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{detailQuery.data.title}</CardTitle>
              {detailQuery.data.description ? (
                <CardDescription>{detailQuery.data.description}</CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2 text-muted-foreground text-xs">
              <p>{detailQuery.data.mimeType}</p>
              <p>{detailQuery.data.originalFilename}</p>
            </CardContent>
          </Card>

          <div className="bg-muted ring-border aspect-video w-full max-w-4xl ring-1">
            <video
              key={id}
              src={mediaStreamUrl(id)}
              controls
              playsInline
              className="size-full"
              crossOrigin="use-credentials"
            />
          </div>
        </>
      ) : null}
    </main>
  );
}
