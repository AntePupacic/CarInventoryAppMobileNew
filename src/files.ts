import { File, Paths } from 'expo-file-system';
import { uploadImage } from './api';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { isoDate } from './logic/text';

/** Fotografira dio kamerom ili ga odabire iz galerije, šalje ga na poslužitelj i vraća naziv slike. */
export async function pickImage(source: 'camera' | 'library'): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera' && Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Aplikacija nema dopuštenje za kameru.');
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  let ext = (asset.fileName?.split('.').pop() || asset.uri.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) ext = 'jpg';
  const mime = asset.mimeType || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  return uploadImage(asset.uri, `dio-${Date.now()}.${ext}`, mime);
}

/**
 * Zapisuje datoteku u cache mapu i otvara izbornik za dijeljenje (spremanje na mobitel,
 * WhatsApp, e-mail, Google Drive…). Iz cache mape expo-sharing smije čitati i u Expo Go-u.
 */
export async function shareFile(fileName: string, bytes: Uint8Array, mimeType: string, uti?: string) {
  if (Platform.OS === 'web') {
    // u pregledniku: obično preuzimanje datoteke (mapa Downloads)
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }
  if (!(await isAvailableAsync())) throw new Error('Na ovom uređaju nije moguće podijeliti datoteku.');
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.writeSync(bytes);
  await shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: fileName });
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const XLSX_UTI = 'org.openxmlformats.spreadsheetml.sheet';

export const stampedName = (prefix: string, ext: string) => `${prefix}-${isoDate(new Date())}.${ext}`;
