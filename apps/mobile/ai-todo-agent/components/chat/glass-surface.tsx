import {
  isLiquidGlassSupported,
  LiquidGlassView,
  type LiquidGlassViewProps,
} from '@callstack/liquid-glass';
import type { PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';

type GlassSurfaceProps = PropsWithChildren<LiquidGlassViewProps>;

export function GlassSurface({ children, style, ...props }: GlassSurfaceProps) {
  return (
    <LiquidGlassView
      colorScheme="dark"
      effect="regular"
      style={[styles.surface, !isLiquidGlassSupported && styles.fallback, style]}
      {...props}>
      {children}
    </LiquidGlassView>
  );
}

const styles = StyleSheet.create({
  surface: {
    overflow: 'hidden',
  },
  fallback: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(35,37,43,0.96)',
  },
});
