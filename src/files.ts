// Saving a file the person can keep or send on: on Android it opens the share sheet (Drive, WhatsApp, email…);
// on the desktop app and in a browser it downloads.
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export async function saveFile(name: string, text: string, type = "text/csv"): Promise<void> {
  if (Capacitor.getPlatform() === "android") {
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri], dialogTitle: "Save or send the report" });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
