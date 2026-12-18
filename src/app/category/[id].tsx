import { useLocalSearchParams } from 'expo-router';
import { Catalog } from '@/components/Catalog';

export default function CategoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Catalog key={id} categoryId={Number(id)} />;
}
