import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

/**
 * Expanding sonar radar shield hero for the Scan screen
 */
export function GuardUiAnimatedShield({
  verdict,
  scanning,
}: {
  verdict?: 'SAFE' | 'CAUTION' | 'DANGER' | null
  scanning?: boolean
}) {
  const pulse1 = useSharedValue(0)
  const pulse2 = useSharedValue(0)
  const breathe = useSharedValue(1)

  const color =
    verdict === 'DANGER'
      ? '#EF4444'
      : verdict === 'CAUTION'
        ? '#F59E0B'
        : '#10B981'

  useEffect(() => {
    if (!scanning) {
      pulse1.value = withTiming(0.25, { duration: 400 })
      pulse2.value = withTiming(0.55, { duration: 400 })
      breathe.value = withTiming(1, { duration: 400 })
      return
    }

    const duration = 1400
    pulse1.value = 0
    pulse1.value = withRepeat(
      withTiming(1, { duration, easing: Easing.out(Easing.ease) }),
      -1,
      false
    )
    pulse2.value = 0
    const timer = setTimeout(() => {
      pulse2.value = withRepeat(
        withTiming(1, { duration, easing: Easing.out(Easing.ease) }),
        -1,
        false
      )
    }, duration / 2)

    breathe.value = withRepeat(
      withSequence(
        withTiming(1.06, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.97, { duration: 700, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    )

    return () => clearTimeout(timer)
  }, [scanning, pulse1, pulse2, breathe])

  const ring1Style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.72 + pulse1.value * 0.65 }],
    opacity: scanning ? (1 - pulse1.value) * 0.55 : 0.25,
  }))

  const ring2Style = useAnimatedStyle(() => ({
    transform: [{ scale: 0.72 + pulse2.value * 0.65 }],
    opacity: scanning ? (1 - pulse2.value) * 0.45 : 0.14,
  }))

  const coreStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breathe.value }],
  }))

  const iconName =
    verdict === 'DANGER'
      ? 'skull'
      : verdict === 'CAUTION'
        ? 'warning'
        : scanning
          ? 'scan'
          : 'shield-checkmark'

  return (
    <View className="items-center justify-center py-2">
      <View
        pointerEvents="none"
        style={{
          width: 128,
          height: 128,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 82,
              height: 82,
              borderRadius: 41,
              borderWidth: 2,
              borderColor: color,
            },
            ring1Style,
          ]}
        />
        <Animated.View
          style={[
            {
              position: 'absolute',
              width: 82,
              height: 82,
              borderRadius: 41,
              borderWidth: 2,
              borderColor: color,
            },
            ring2Style,
          ]}
        />
        <Animated.View
          style={[
            {
              width: 66,
              height: 66,
              borderRadius: 33,
              backgroundColor: `${color}22`,
              borderWidth: 2,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            },
            coreStyle,
          ]}
        >
          <Ionicons color={color} name={iconName} size={30} />
        </Animated.View>
      </View>
    </View>
  )
}

/**
 * Animated sweeping laser scanline overlay for the QR Camera viewfinder
 */
export function GuardUiLaserOverlay() {
  const y = useSharedValue(16)

  useEffect(() => {
    y.value = withRepeat(
      withSequence(
        withTiming(216, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
        withTiming(16, { duration: 1500, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    )
  }, [y])

  const laserStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }))

  return (
    <View className="pointer-events-none absolute inset-0">
      {/* Corner reticles */}
      <View className="absolute left-4 top-4 h-7 w-7 border-l-4 border-t-4 border-emerald-400 rounded-tl-md" />
      <View className="absolute right-4 top-4 h-7 w-7 border-r-4 border-t-4 border-emerald-400 rounded-tr-md" />
      <View className="absolute bottom-4 left-4 h-7 w-7 border-b-4 border-l-4 border-emerald-400 rounded-bl-md" />
      <View className="absolute bottom-4 right-4 h-7 w-7 border-b-4 border-r-4 border-emerald-400 rounded-br-md" />

      {/* Sweeping neon laser */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 18,
            right: 18,
            height: 3,
            borderRadius: 2,
            backgroundColor: '#10B981',
            shadowColor: '#10B981',
            shadowOpacity: 0.9,
            shadowRadius: 8,
            elevation: 6,
          },
          laserStyle,
        ]}
      />
    </View>
  )
}

/**
 * Animated SVG circular risk score gauge (0-100)
 */
export function GuardUiRiskGauge({
  score,
  verdict,
}: {
  score: number
  verdict: 'SAFE' | 'CAUTION' | 'DANGER'
}) {
  const size = 86
  const strokeWidth = 8
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const progress = useSharedValue(0)

  const color =
    verdict === 'DANGER'
      ? '#EF4444'
      : verdict === 'CAUTION'
        ? '#F59E0B'
        : '#10B981'

  useEffect(() => {
    progress.value = 0
    progress.value = withTiming(Math.max(4, score) / 100, {
      duration: 900,
      easing: Easing.out(Easing.cubic),
    })
  }, [score, progress])

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }))

  return (
    <View className="items-center justify-center" style={{ width: size, height: size }}>
      <Svg height={size} width={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          fill="none"
          r={radius}
          stroke="rgba(148,163,184,0.22)"
          strokeWidth={strokeWidth}
        />
        <AnimatedCircle
          animatedProps={animatedProps}
          cx={size / 2}
          cy={size / 2}
          fill="none"
          r={radius}
          stroke={color}
          strokeDasharray={circumference}
          strokeLinecap="round"
          strokeWidth={strokeWidth}
        />
      </Svg>
      <View className="absolute items-center justify-center">
        <Text className="text-xl font-extrabold" style={{ color }}>
          {score}
        </Text>
        <Text className="text-[9px] font-bold tracking-wider" style={{ color }}>
          {verdict}
        </Text>
      </View>
    </View>
  )
}
