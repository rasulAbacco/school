// Photos wait in the app's private folder until the server has them
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";

const MAX_SIDE = 1600;
const at = (file) => ({ path: file, directory: Directory.Data });

/** Camera or gallery picture → small JPEG on the phone. Returns the file name. */
export async function keepPhoto(picked, id) {
  const image = await createImageBitmap(picked, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const data = canvas.toDataURL("image/jpeg", 0.72).split(",")[1];
  const file = `photo-${id}.jpg`;
  await Filesystem.writeFile({ ...at(file), data });
  return file;
}
const bytesOf = async (file) => {
  const { data } = await Filesystem.readFile(at(file));
  return typeof data === "string" ? data : btoa(String.fromCharCode(...new Uint8Array(await data.arrayBuffer())));
};
export async function photoUrl(file) {
  if (!Capacitor.isNativePlatform()) return `data:image/jpeg;base64,${await bytesOf(file)}`;
  const { uri } = await Filesystem.getUri(at(file));
  return Capacitor.convertFileSrc(uri);
}
/** null = the file is gone (the phone's storage was cleaned) */
export const photoBytes = async (file) => {
  try {
    return Uint8Array.from(atob(await bytesOf(file)), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
};
export const dropPhoto = (file) => Filesystem.deleteFile(at(file)).catch(() => {});
