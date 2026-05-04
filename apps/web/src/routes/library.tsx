import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { deleteMedia, fetchMediaList, uploadMedia } from "@/lib/media-api";
import { toast } from "sonner";

export default function Library() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = authClient.useSession();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);

  useEffect(() => {
    if (!session && !sessionPending) {
      navigate("/login");
    }
  }, [session, sessionPending, navigate]);

  const listQuery = useQuery({
    queryKey: ["media", "list"],
    queryFn: fetchMediaList,
    enabled: !!session,
  });

  const uploadMutation = useMutation({
    mutationFn: uploadMedia,
    onSuccess: () => {
      toast.success("Upload fertig — Transcoding gestartet.");
      setTitle("");
      setDescription("");
      setFile(null);
      setFileInputKey((k) => k + 1);
      void queryClient.invalidateQueries({ queryKey: ["media", "list"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMedia,
    onSuccess: () => {
      toast.success("Eintrag gelöscht");
      void queryClient.invalidateQueries({ queryKey: ["media", "list"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
    },
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !title.trim()) {
      toast.error("Titel und Videodatei sind erforderlich.");
      return;
    }
    const form = new FormData();
    form.append("title", title.trim());
    if (description.trim()) {
      form.append("description", description.trim());
    }
    form.append("file", file);
    uploadMutation.mutate(form);
  };

  if (sessionPending || !session) {
    return (
      <main className="container mx-auto max-w-4xl px-4 py-8">
        <p className="text-muted-foreground">Laden…</p>
      </main>
    );
  }

  return (
    <main className="container mx-auto max-w-4xl space-y-10 px-4 py-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Mediathek</h1>
        <p className="text-muted-foreground text-sm">
          Videos am Server speichern und streamen.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload</CardTitle>
          <CardDescription>
            Unterstützt gängige Container (z. B. MP4, WebM, MOV).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmit}>
            <div className="space-y-2">
              <Label htmlFor="media-title">Titel</Label>
              <Input
                id="media-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Filmname"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="media-desc">Beschreibung (optional)</Label>
              <Input
                id="media-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Kurzbeschreibung"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="media-file">Datei</Label>
              <Input
                id="media-file"
                key={fileInputKey}
                type="file"
                accept="video/*,.mp4,.webm,.mkv,.mov,.m4v"
                required
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <Button type="submit" disabled={uploadMutation.isPending}>
              {uploadMutation.isPending ? "Wird hochgeladen…" : "Hochladen"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <section className="space-y-4">
        <h2 className="text-lg font-medium">Deine Videos</h2>
        {listQuery.isLoading ? (
          <p className="text-muted-foreground text-sm">Laden…</p>
        ) : listQuery.isError ? (
          <p className="text-destructive text-sm">
            {(listQuery.error as Error).message}
          </p>
        ) : listQuery.data?.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">Noch keine Einträge.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {listQuery.data?.items.map((item) => (
              <li key={item.id}>
                <Card size="sm">
                  <CardHeader>
                    <CardTitle className="line-clamp-2">{item.title}</CardTitle>
                    {item.description ? (
                      <CardDescription className="line-clamp-2">
                        {item.description}
                      </CardDescription>
                    ) : null}
                  </CardHeader>
                  <CardContent className="text-muted-foreground text-xs">
                    <p>Status: {item.transcodeStatus}</p>
                    <p>{item.mimeType}</p>
                    <p>
                      {(Number(item.sizeBytes) / (1024 * 1024)).toFixed(1)} MiB
                    </p>
                  </CardContent>
                  <CardFooter className="flex flex-wrap gap-2 border-t border-border pt-3">
                    <Link
                      to={`/watch/${item.id}`}
                      className={buttonVariants({
                        variant: item.transcodeStatus === "READY" ? "default" : "outline",
                      })}
                    >
                      {item.transcodeStatus === "READY"
                        ? "Abspielen"
                        : "Details / Status"}
                    </Link>
                    <Button
                      variant="outline"
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (
                          globalThis.confirm(
                            "Dieses Video wirklich löschen?",
                          )
                        ) {
                          deleteMutation.mutate(item.id);
                        }
                      }}
                    >
                      Löschen
                    </Button>
                  </CardFooter>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
