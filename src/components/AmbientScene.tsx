import type { CSSProperties } from 'react'
import type { Emotion } from '@/lib/emotion'
import type { BackdropKind, ScenePalette, SceneSpec } from '@/lib/ambientScene'

interface AmbientSceneProps {
  spec: SceneSpec
  palette: ScenePalette
  emotion: Emotion
  /** 未开篇页面：轻微降低雾量与重粒子，不改变色调与氛围。 */
  quiet?: boolean
}

interface EmotionParams {
  fog: number
  rain: number
  glow: number
  tint: string
  tintOpacity: number
}

const EMOTION_PARAMS: Record<Emotion, EmotionParams> = {
  calm: { fog: 0.36, rain: 0.08, glow: 0.6, tint: '#f6ead4', tintOpacity: 0.05 },
  tense: { fog: 0.3, rain: 0.62, glow: 0.64, tint: '#bcd0e4', tintOpacity: 0.07 },
  sad: { fog: 0.66, rain: 0.34, glow: 0.4, tint: '#c5d1dc', tintOpacity: 0.1 },
  warm: { fog: 0.24, rain: 0.06, glow: 1, tint: '#f2c797', tintOpacity: 0.09 },
  mysterious: { fog: 0.82, rain: 0.22, glow: 0.46, tint: '#b7cbc5', tintOpacity: 0.09 },
  intense: { fog: 0.2, rain: 0.92, glow: 0.86, tint: '#a9bed4', tintOpacity: 0.1 },
}

const SLOW = '2400ms ease'

function seeded(seed: number) {
  let state = seed >>> 0 || 1
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

function Backdrop({ kind, palette }: { kind: BackdropKind; palette: ScenePalette }) {
  const gradients: Record<BackdropKind, string> = {
    deep: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 40%, ${palette.water} 72%, ${palette.deep} 100%)`,
    water: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 58%, ${palette.water} 80%, ${palette.deep} 100%)`,
    land: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 52%, ${palette.water} 79%, ${palette.deep} 100%)`,
    space: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 46%, ${palette.water} 76%, ${palette.deep} 100%)`,
    indoor: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 62%, ${palette.water} 84%, ${palette.deep} 100%)`,
    dusk: `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyBottom} 56%, ${palette.water} 80%, ${palette.deep} 100%)`,
  }

  return (
    <>
      <div style={{ position: 'absolute', inset: 0, background: gradients[kind] }} />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse at 50% 42%, transparent 0%, ${palette.deep} 100%)`,
          opacity: kind === 'deep' ? 0.34 : 0.18,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: '24%',
          background: `linear-gradient(180deg, ${palette.mist} 0%, transparent 100%)`,
          opacity: 0.16,
        }}
      />
    </>
  )
}

/** 水彩纸墨晕染：几团大范围柔光，不形成可辨认物体。 */
function PaperStain({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 13)
  const stains = Array.from({ length: 3 }).map((_, index) => ({
    key: index,
    left: random() * 70 - 10,
    top: random() * 54 - 6,
    size: 340 + random() * 360,
    color: index % 2 === 0 ? palette.mist : palette.glowSoft,
    opacity: 0.18 + random() * 0.14,
  }))

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {stains.map((stain) => (
        <div
          key={stain.key}
          style={{
            position: 'absolute',
            left: `${stain.left}%`,
            top: `${stain.top}%`,
            width: `${stain.size}px`,
            height: `${stain.size * 0.72}px`,
            borderRadius: '9999px',
            background: `radial-gradient(ellipse at center, ${stain.color} 0%, transparent 68%)`,
            opacity: stain.opacity,
            filter: 'blur(40px)',
            mixBlendMode: 'soft-light',
          }}
        />
      ))}
    </div>
  )
}

/** 暖/冷光晕：抽象月晕、灯光或海面微光。 */
function GlowHalo({
  palette,
  params,
  seed,
  quiet,
}: {
  palette: ScenePalette
  params: EmotionParams
  seed: number
  quiet: boolean
}) {
  const random = seeded(seed + 31)
  const left = 70 + random() * 17
  const top = 9 + random() * 5
  const size = 320 + random() * 200
  const intensity = params.glow * (quiet ? 0.8 : 1)

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: `${left}%`,
        top: `${top}%`,
        width: `${size}px`,
        height: `${size}px`,
        transform: 'translateX(-50%)',
        borderRadius: '9999px',
        background: `radial-gradient(circle, ${palette.glowSoft} 0%, ${palette.glow} 34%, transparent 70%)`,
        opacity: 0.26 + intensity * 0.3,
        filter: 'blur(18px)',
        transition: `opacity ${SLOW}`,
      }}
    />
  )
}

function StarDots({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 47)
  const stars = Array.from({ length: 30 }).map((_, index) => ({
    key: index,
    left: random() * 96,
    top: random() * 44,
    size: 0.8 + random() * 1.5,
    opacity: 0.18 + random() * 0.34,
  }))

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      {stars.map((star) => (
        <span
          key={star.key}
          style={{
            position: 'absolute',
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            borderRadius: '9999px',
            backgroundColor: palette.mist,
            opacity: star.opacity,
          }}
        />
      ))}
    </div>
  )
}

function CloudBands({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 59)
  const cloud: CSSProperties = {
    position: 'absolute',
    background: `radial-gradient(ellipse at center, ${palette.mist} 0%, transparent 72%)`,
    filter: 'blur(38px)',
  }
  const bands = [
    { left: -14 + random() * 8, top: 10 + random() * 5, width: 62, opacity: 0.3 },
    { left: 26 + random() * 12, top: 24 + random() * 5, width: 56, opacity: 0.22 },
    { left: 4 + random() * 10, top: 38 + random() * 5, width: 50, opacity: 0.16 },
  ]

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {bands.map((band, index) => (
        <div
          key={index}
          style={{ ...cloud, left: `${band.left}%`, top: `${band.top}%`, width: `${band.width}%`, height: '15%', opacity: band.opacity }}
        />
      ))}
    </div>
  )
}

/** 极简远山：只留下柔和轮廓，不描边、不高对比。 */
function SoftMountains({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const shift = ((seed % 13) - 6) * 18

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <svg
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          left: '-5%',
          bottom: 0,
          width: '110%',
          height: '42%',
          transform: `translateX(${shift}px)`,
          filter: 'blur(7px)',
        }}
      >
        <path
          d="M0 290 L180 218 L340 278 L520 200 L700 286 L880 224 L1060 288 L1240 212 L1440 280 L1440 360 L0 360 Z"
          fill={palette.silhouette}
          opacity="0.16"
        />
      </svg>
      <svg
        viewBox="0 0 1440 300"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          left: '-3%',
          bottom: 0,
          width: '106%',
          height: '30%',
          transform: `translateX(${-shift * 0.6}px)`,
          filter: 'blur(5px)',
        }}
      >
        <path
          d="M0 258 L200 222 L360 260 L540 214 L720 264 L920 220 L1100 266 L1280 226 L1440 260 L1440 300 L0 300 Z"
          fill={palette.water}
          opacity="0.2"
        />
      </svg>
    </div>
  )
}

/** 地平线只做柔光带，不画硬线。 */
function HorizonGlow({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const left = 20 + (seed % 17) * 3

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: '58%',
          height: '16%',
          background: `linear-gradient(180deg, transparent 0%, ${palette.water} 46%, transparent 100%)`,
          opacity: 0.18,
          filter: 'blur(22px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${left}%`,
          top: '56%',
          width: '46%',
          height: '14%',
          transform: 'translateX(-50%)',
          background: `radial-gradient(ellipse at center, ${palette.glowSoft} 0%, transparent 70%)`,
          opacity: 0.2,
          filter: 'blur(26px)',
        }}
      />
    </div>
  )
}

/** 抽象水波：柔和的水平曲线，不构成船只或码头。 */
function WaveBands({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 71)
  const lines = Array.from({ length: 3 }).map((_, index) => {
    const y = 196 + index * 24
    return {
      key: index,
      d: `M0 ${y} C180 ${y - 12 + random() * 8} 320 ${y + 14 - random() * 8} 500 ${y} C680 ${y - 14 + random() * 8} 820 ${y + 12 - random() * 8} 1000 ${y} C1180 ${y - 12 + random() * 8} 1320 ${y + 14 - random() * 8} 1440 ${y}`,
      opacity: 0.14 - index * 0.025,
    }
  })

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 280"
      preserveAspectRatio="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, width: '100%', height: '24%', filter: 'blur(1.4px)' }}
    >
      {lines.map((line) => (
        <path key={line.key} d={line.d} fill="none" stroke={palette.mist} strokeWidth="2" strokeOpacity={line.opacity} />
      ))}
    </svg>
  )
}

function PetalMotes({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 89)
  const petals = Array.from({ length: 14 }).map((_, index) => ({
    key: index,
    left: random() * 92,
    top: 8 + random() * 66,
    size: 3 + random() * 4,
    rotate: Math.round(random() * 360),
    delay: Math.round(random() * 8),
  }))

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      {petals.map((petal) => (
        <span
          key={petal.key}
          className="ambient-petal"
          style={{
            position: 'absolute',
            left: `${petal.left}%`,
            top: `${petal.top}%`,
            width: `${petal.size}px`,
            height: `${petal.size * 0.6}px`,
            borderRadius: '62% 38% 58% 42%',
            backgroundColor: palette.glowSoft,
            opacity: 0.3,
            transform: `rotate(${petal.rotate}deg)`,
            animationDelay: `-${petal.delay}s`,
          }}
        />
      ))}
    </div>
  )
}

/** 气泡/微光点：只作为情绪粒子，不画鲸鱼或海底生物。 */
function BubbleLights({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 101)
  const bubbles = Array.from({ length: 18 }).map((_, index) => ({
    key: index,
    left: random() * 94,
    bottom: 3 + random() * 48,
    size: 2 + random() * 6,
    delay: Math.round(random() * 12),
    duration: 10 + Math.round(random() * 8),
    opacity: 0.2 + random() * 0.3,
  }))

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      {bubbles.map((bubble) => (
        <span
          key={bubble.key}
          className="ambient-bubble"
          style={{
            position: 'absolute',
            left: `${bubble.left}%`,
            bottom: `${bubble.bottom}%`,
            width: `${bubble.size}px`,
            height: `${bubble.size}px`,
            borderRadius: '9999px',
            border: `1px solid ${palette.mist}`,
            boxShadow: `0 0 6px ${palette.glow}`,
            opacity: bubble.opacity,
            animationDelay: `-${bubble.delay}s`,
            animationDuration: `${bubble.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

function FogLayer({ palette, opacity }: { palette: ScenePalette; opacity: number }) {
  const base: CSSProperties = {
    position: 'absolute',
    background: `radial-gradient(ellipse at center, ${palette.mist} 0%, transparent 72%)`,
    filter: 'blur(34px)',
    transition: `opacity ${SLOW}`,
    opacity: Math.min(0.5, opacity),
  }

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div style={{ ...base, left: '-14%', top: '16%', width: '82%', height: '24%' }} />
      <div style={{ ...base, right: '-16%', top: '40%', width: '80%', height: '26%' }} />
      <div style={{ ...base, left: '-10%', top: '62%', width: '72%', height: '22%' }} />
      <div style={{ ...base, right: '-8%', bottom: '1%', width: '60%', height: '18%' }} />
    </div>
  )
}

function RainLayer({ color, opacity }: { color: string; opacity: number }) {
  return (
    <svg
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity, transition: `opacity ${SLOW}` }}
    >
      <defs>
        <pattern id="ambient-rain" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(14)">
          <line x1="0" y1="0" x2="0" y2="13" stroke={color} strokeWidth="1" strokeOpacity="0.55" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#ambient-rain)" />
    </svg>
  )
}

function SnowLayer({ palette, seed }: { palette: ScenePalette; seed: number }) {
  const random = seeded(seed + 113)
  const flakes = Array.from({ length: 26 }).map((_, index) => ({
    key: index,
    left: random() * 98,
    top: random() * 84,
    size: 1.4 + random() * 2.4,
    delay: Math.round(random() * 10),
    opacity: 0.22 + random() * 0.34,
  }))

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
      {flakes.map((flake) => (
        <span
          key={flake.key}
          className="ambient-snow"
          style={{
            position: 'absolute',
            left: `${flake.left}%`,
            top: `${flake.top}%`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            borderRadius: '9999px',
            backgroundColor: palette.mist,
            opacity: flake.opacity,
            animationDelay: `-${flake.delay}s`,
          }}
        />
      ))}
    </div>
  )
}

/**
 * 抽象情绪氛围：低饱和水彩渐变 + 边缘柔光底景 + 温和天气粒子。
 * 不再绘制任何可辨认的地标、建筑、船只、书架或生物剪影。
 */
export default function AmbientScene({ spec, palette, emotion, quiet = false }: AmbientSceneProps) {
  const params = EMOTION_PARAMS[emotion]
  const { tone, backdrop, motifs, seed } = spec
  const hasMotif = (name: string) => motifs.includes(name)

  const particleScale = quiet ? 0.82 : 1
  const rainScale = backdrop === 'indoor' ? 0.2 : backdrop === 'space' ? 0.4 : backdrop === 'land' ? 0.8 : 1
  const rainOpacity = Math.min(0.38, ((hasMotif('rain') ? 0.12 : 0) + params.rain * 0.4) * rainScale)
  const fogOpacity = Math.min(0.5, params.fog * 0.52 * (spec.chill ? 1.15 : 1) * particleScale)
  const snowOpacity = hasMotif('snow') ? 0.9 : 0

  return (
    <div
      data-ambient-scene={tone}
      data-ambient-backdrop={backdrop}
      data-ambient-motifs={motifs.join(',')}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}
    >
      <Backdrop kind={backdrop} palette={palette} />
      <PaperStain palette={palette} seed={seed} />

      {/* 情绪色调：极低透明度，只做冷暖偏移 */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: params.tint,
          opacity: params.tintOpacity,
          mixBlendMode: 'soft-light',
          transition: `background-color ${SLOW}, opacity ${SLOW}`,
        }}
      />

      <GlowHalo palette={palette} params={params} seed={seed} quiet={quiet} />

      {hasMotif('stars') && <StarDots palette={palette} seed={seed} />}
      {hasMotif('cloud') && <CloudBands palette={palette} seed={seed} />}
      {hasMotif('mountains') && <SoftMountains palette={palette} seed={seed} />}
      {hasMotif('horizon') && <HorizonGlow palette={palette} seed={seed} />}
      {hasMotif('waves') && <WaveBands palette={palette} seed={seed} />}
      {hasMotif('petals') && <PetalMotes palette={palette} seed={seed} />}

      <FogLayer palette={palette} opacity={fogOpacity} />

      {hasMotif('bubbles') && <BubbleLights palette={palette} seed={seed} />}
      {hasMotif('rain') && <RainLayer color={palette.mist} opacity={rainOpacity} />}
      {snowOpacity > 0 && (
        <div style={{ position: 'absolute', inset: 0, opacity: snowOpacity }}>
          <SnowLayer palette={palette} seed={seed} />
        </div>
      )}
    </div>
  )
}
