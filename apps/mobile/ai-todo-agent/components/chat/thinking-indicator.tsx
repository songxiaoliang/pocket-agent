import { Canvas, Circle, LinearGradient, vec } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export function ThinkingIndicator() {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 850 }), -1, true);
  }, [opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View accessibilityLabel="助手正在组织回复" style={styles.container}>
      <Animated.View style={[styles.canvasWrap, animatedStyle]}>
        <Canvas style={styles.canvas}>
          {[7, 21, 35].map((cx) => (
            <Circle key={cx} cx={cx} cy={7} r={5}>
              <LinearGradient
                start={vec(cx - 5, 2)}
                end={vec(cx + 5, 12)}
                colors={['#8B7CFF', '#61D6C7']}
              />
            </Circle>
          ))}
        </Canvas>
      </Animated.View>
      <Text style={styles.label}>正在思考</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 28,
  },
  canvasWrap: {
    width: 42,
    height: 14,
  },
  canvas: {
    width: 42,
    height: 14,
  },
  label: {
    color: '#9C9EA8',
    fontSize: 14,
  },
});
