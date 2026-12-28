import type { PropsWithChildren } from 'react';
import {
  StyleSheet,
  View,
  type ColorValue,
  type ViewProps,
} from 'react-native';

type GlassSurfaceProps = PropsWithChildren<
  ViewProps & {
    tintColor?: ColorValue;
  }
>;

export function GlassSurface({
  children,
  style,
  tintColor,
  ...props
}: GlassSurfaceProps) {
  return (
    <View
      style={[
        styles.surface,
        styles.background,
        tintColor ? { backgroundColor: tintColor } : null,
        style,
      ]}
      {...props}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
  },
  background: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(35,37,43,0.96)',
  },
});
