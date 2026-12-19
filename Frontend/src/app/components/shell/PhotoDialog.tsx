import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { Avatar } from "../ui/avatar";
import { notify } from "../ui/notify";
import { getCurrentUser } from "../../utils/auth";
import { setMyPhoto } from "../../services/authApi";

/** Shrinks a chosen picture to a centred 256px square JPEG, so the stored photo stays small and loads fast everywhere. */
async function squareJpeg(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Lets a person set their own profile photo. It shows next to their name across the product. */
export default function PhotoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user = getCurrentUser();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = preview ?? user?.photo ?? null;

  const save = async (photo: string | null) => {
    setBusy(true);
    try {
      await setMyPhoto(photo);
      const raw = localStorage.getItem("user");
      if (raw) localStorage.setItem("user", JSON.stringify({ ...JSON.parse(raw), photo }));
      notify.success(photo ? "Photo saved." : "Photo removed.");
      window.location.reload(); // every avatar reads it from the stored user
    } catch (e) {
      notify.error(e instanceof Error ? e.message : "We couldn't save the photo just now. Please try again.");
      setBusy(false);
    }
  };

  const pick = async (f?: File) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return notify.error("Choose a picture.");
    try { setPreview(await squareJpeg(f)); } catch { notify.error("We couldn't read that picture just now. Please try again."); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Your photo</DialogTitle></DialogHeader>
        <div className="flex flex-col items-center gap-4">
          <Avatar name={user?.name ?? "You"} photo={shown} size={112} />
          <p className="text-center text-caption text-muted-foreground">Colleagues see this next to your name across the product.</p>
          <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => input.current?.click()}><Camera className="h-4 w-4" /> Choose photo</Button>
            {preview && <Button disabled={busy} onClick={() => void save(preview)}>Save</Button>}
            {!preview && user?.photo && <Button variant="outline" disabled={busy} onClick={() => void save(null)}>Remove</Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
