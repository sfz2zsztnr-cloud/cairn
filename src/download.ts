/**
 * Enregistre un fichier texte. Sur iPhone, ouvre la feuille de partage
 * (« Enregistrer dans Fichiers », Mail, AirDrop…) ; ailleurs, téléchargement classique.
 */
export async function saveTextFile(name: string, content: string, type = "text/csv;charset=utf-8"): Promise<void> {
  const file = new File([content], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const touch = window.matchMedia?.("(pointer: coarse)").matches;
  if (touch && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as DOMException).name === "AbortError") return; // partage annulé
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
