// Small values that must survive an app restart (Android private storage)
import { Preferences } from "@capacitor/preferences";

export const load = async (key) => {
  const { value } = await Preferences.get({ key });
  try {
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
};
export const save = (key, value) =>
  value === null || value === undefined
    ? Preferences.remove({ key })
    : Preferences.set({ key, value: JSON.stringify(value) });
