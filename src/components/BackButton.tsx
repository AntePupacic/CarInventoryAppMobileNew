import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';

/**
 * Strelica za povratak u pregledniku. Zadana zna ostati nevidljiva (SVG filter za boju), a nakon osvježavanja
 * stranice je nema jer nema ni prethodnog ekrana – tada vodi na početni. Mobitel koristi svoju, sistemsku.
 */
export function BackButton() {
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Natrag"
      style={{ marginLeft: 12, marginRight: 4 }}
    >
      <Ionicons name="arrow-back" size={24} color="#fff" />
    </Pressable>
  );
}
