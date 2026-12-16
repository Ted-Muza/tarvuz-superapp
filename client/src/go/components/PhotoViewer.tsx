import { useState } from 'react';
import { Dimensions, FlatList, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { assetUrl } from '@/go/lib/api';
import { CloseIcon } from '@/go/ui/icons';
import { w } from '@/go/ui/theme';

/** components/PhotoViewer.tsx — photos over the whole screen, shown whole; swipe to page, × to close. */
export default function PhotoViewer({ images, startIndex = 0, onClose }: { images: string[]; startIndex?: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = Dimensions.get('window');
  const [index, setIndex] = useState(startIndex);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)' }}>
        <FlatList
          data={images}
          horizontal
          pagingEnabled
          initialScrollIndex={startIndex}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, i) => `${i}-${u}`}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <ScrollView
              style={{ width, height }}
              contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }}
              maximumZoomScale={5}
              minimumZoomScale={1}
              centerContent
              showsVerticalScrollIndicator={false}
            >
              <Pressable onPress={onClose} style={{ width, height }}>
                <Image source={{ uri: assetUrl(item) }} style={{ width, height }} contentFit="contain" cachePolicy="memory-disk" />
              </Pressable>
            </ScrollView>
          )}
        />
        <Pressable
          onPress={onClose}
          hitSlop={10}
          style={{ position: 'absolute', top: insets.top + 12, right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}
        >
          <CloseIcon color="#fff" />
        </Pressable>
        {images.length > 1 && (
          <Text style={[{ position: 'absolute', bottom: insets.bottom + 18, alignSelf: 'center', color: '#fff', fontSize: 13 }, w(700)]}>
            {index + 1} / {images.length}
          </Text>
        )}
      </View>
    </Modal>
  );
}
