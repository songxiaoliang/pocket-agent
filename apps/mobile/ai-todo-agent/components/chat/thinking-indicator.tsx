import {
  Canvas,
  LinearGradient,
  matchFont,
  Text as SkiaText,
  useClock,
  vec,
} from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useDerivedValue } from 'react-native-reanimated';

const LABEL = 'Thinking';
const FONT_SIZE = 14;
const BAND_WIDTH = 32;
const PERIOD_MS = 1_350;
const CANVAS_WIDTH = 72;

export function ThinkingIndicator() {
  const font = useMemo(
    () =>
      matchFont({
        fontSize: FONT_SIZE,
        fontWeight: '600',
      }),
    []
  );
  const travel = CANVAS_WIDTH + BAND_WIDTH * 2;
  const clock = useClock();
  const startX = useDerivedValue(
    () => -BAND_WIDTH + ((clock.value % PERIOD_MS) / PERIOD_MS) * travel
  );
  const gradientStart = useDerivedValue(() => vec(startX.value, 0));
  const gradientEnd = useDerivedValue(() => vec(startX.value + BAND_WIDTH, 0));

  return (
    <View accessibilityLabel="助手正在组织回复" style={styles.container}>
      <Canvas style={styles.canvas}>
        <SkiaText font={font} text={LABEL} x={0} y={FONT_SIZE}>
          <LinearGradient
            colors={['#696B75', '#F4F4F7', '#696B75']}
            end={gradientEnd}
            positions={[0, 0.5, 1]}
            start={gradientStart}
          />
        </SkiaText>
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 28,
  },
  canvas: {
    width: CANVAS_WIDTH,
    height: 20,
  },
});
